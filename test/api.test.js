import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

Object.assign(process.env, {
  DB_FILE: ':memory:', MEDIA_DIR: mkdtempSync(join(tmpdir(), 'media-')), JWT_SECRET: 'x'.repeat(32),
  RAZORPAY_KEY_ID: 'key', RAZORPAY_KEY_SECRET: 'secret', RAZORPAY_WEBHOOK_SECRET: 'hook',
});
const mails = [];
console.log = (text) => mails.push(String(text)); // without SMTP, emails are printed
const { app } = await import('../src/Backend.js');
const { run } = await import('../src/db.js');
await import('../scripts/seed.js');

let base, server, fake, sentAmount, n = 0;
const listen = (s) => new Promise((r) => s.listen(0, () => r(`http://localhost:${s.address().port}`)));
const sign = (text, key) => createHmac('sha256', key).update(text).digest('hex');

before(async () => {
  server = createServer(app);
  base = await listen(server);
  // Stands in for Razorpay so tests need no keys.
  fake = createServer(async (req, res) => {
    let body = ''; for await (const c of req) body += c;
    sentAmount = JSON.parse(body).amount;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ id: `order_${++n}` }));
  });
  process.env.RAZORPAY_API = await listen(fake);
});
after(() => { server.close(); fake.close(); });

function client() {
  let cookie = '';
  return async (method, path, body, headers = {}) => {
    const res = await fetch(base + '/api' + path, {
      method, headers: { 'Content-Type': 'application/json', cookie, ...headers },
      body: typeof body === 'string' ? body : body && JSON.stringify(body),
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    const text = await res.text();
    let data; try { data = JSON.parse(text); } catch { data = text; }
    return { status: res.status, data };
  };
}
async function student(email) {
  const api = client();
  assert.equal((await api('POST', '/auth/signup', { name: 'A', email, password: 'password1', role: 'admin' })).status, 201);
  return api;
}
const person = { name: 'A', phone: '9876543210' };

test('signup, login, logout', async () => {
  const api = await student('A@x.com');
  const me = await api('GET', '/auth/me');
  assert.equal(me.data.email, 'a@x.com');
  assert.equal(me.data.role, 'student'); // can't sign up as admin
  assert.equal(me.data.password_hash, undefined);
  assert.equal((await client()('POST', '/auth/signup', { name: 'B', email: 'a@x.com', password: 'password1' })).status, 409);
  assert.equal((await client()('POST', '/auth/login', { email: 'a@x.com', password: 'nope' })).status, 401);
  assert.equal((await client()('POST', '/auth/login', { email: 'a@x.com', password: 'password1' })).status, 200);
  await api('POST', '/auth/logout');
  assert.equal((await api('GET', '/auth/me')).status, 401);
});

test('buying a course unlocks its lessons', async () => {
  const api = await student('buyer@x.com');
  const { data: [course] } = await api('GET', '/courses');
  assert.equal((await api('GET', `/courses/${course.slug}/lessons`)).status, 403);
  const { data: order } = await api('POST', '/orders', { courseId: course.id, amount: 1 });
  assert.equal(sentAmount, 149900); // the browser can't choose the price

  const pay = { razorpay_order_id: order.orderId, razorpay_payment_id: 'pay_1' };
  assert.equal((await api('POST', '/orders/verify', { ...pay, razorpay_signature: 'fake' })).status, 400);
  assert.equal((await api('GET', `/courses/${course.slug}/lessons`)).status, 403);
  const signature = sign(`${order.orderId}|pay_1`, 'secret');
  const other = await student('other@x.com');
  assert.equal((await other('POST', '/orders/verify', { ...pay, razorpay_signature: signature })).status, 404);
  for (let i = 0; i < 2; i++) assert.equal((await api('POST', '/orders/verify', { ...pay, razorpay_signature: signature })).status, 200);
  assert.equal((await api('GET', `/courses/${course.slug}/lessons`)).status, 200);
  assert.equal((await api('GET', '/my/purchases')).data.length, 1);
  assert.equal(mails.filter((m) => m.includes('pay_1')).length, 1); // one receipt, not two
  assert.equal((await api('POST', '/orders', { courseId: course.id })).status, 409);
});

test('webhook enrolls a student who closed the tab', async () => {
  const api = await student('hook@x.com');
  const { data: order } = await api('POST', '/orders', { courseId: 1 });
  const body = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_2', order_id: order.orderId } } } });
  assert.equal((await client()('POST', '/webhooks/razorpay', body, { 'x-razorpay-signature': 'bad' })).status, 400);
  assert.equal((await client()('POST', '/webhooks/razorpay', body, { 'x-razorpay-signature': sign(body, 'hook') })).status, 200);
  assert.equal((await api('GET', '/my/purchases')).data.length, 1);
});

test('free course enrolls without payment', async () => {
  const api = await student('free@x.com');
  assert.deepEqual((await api('POST', '/orders', { courseId: 3 })).data, { enrolled: true });
});

test('slots cannot be overbooked', async () => {
  const api = client();
  const { data: [slot] } = await api('GET', '/slots');
  const results = await Promise.all([1, 2, 3, 4].map((i) =>
    api('POST', '/bookings', { ...person, email: `s${i}@x.com`, slotId: slot.id })));
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 201, 409, 409]);
  assert.equal((await api('GET', '/slots')).data.length, 0);
});

test('contact form, readiness check and admin access', async () => {
  const api = await student('boss@x.com');
  assert.equal((await api('POST', '/contact', { ...person, email: 'bad', message: 'hi' })).status, 400);
  assert.equal((await api('POST', '/contact', { ...person, email: 'c@x.com', message: 'hi' })).status, 201);
  assert.match(mails.at(-1), /New message from A/);
  assert.equal((await api('POST', '/readiness', { answers: [5, 5, 5, 5, 5] })).data.percent, 100);
  assert.equal((await api('GET', '/admin/contacts')).status, 403);
  run(`UPDATE users SET role = 'admin' WHERE email = 'boss@x.com'`);
  assert.equal((await api('GET', '/admin/contacts')).data.length, 1);
  assert.equal((await api('POST', '/admin/slots', { starts_at: '2099-01-01T10:00:00+05:30' })).data.starts_at, '2099-01-01T04:30:00.000Z');
  assert.equal((await api('POST', '/admin/courses', { slug: 'new', title: 'N', description: '', price_paise: 100 })).status, 201);
});

test('password reset works once and logs out old sessions', async () => {
  const api = await student('forgot@x.com');
  mails.length = 0;
  assert.equal((await api('POST', '/auth/forgot-password', { email: 'nobody@x.com' })).status, 200);
  assert.equal(mails.length, 0);
  await api('POST', '/auth/forgot-password', { email: 'forgot@x.com' });
  const token = mails[0].match(/reset-password#([0-9a-f]{64})/)[1];
  assert.equal((await api('POST', '/auth/reset-password', { token: 'wrong', password: 'password2' })).status, 400);
  assert.equal((await api('POST', '/auth/reset-password', { token, password: 'password2' })).status, 200);
  assert.equal((await api('POST', '/auth/reset-password', { token, password: 'password3' })).status, 400);
  assert.equal((await api('GET', '/auth/me')).status, 401);
  assert.equal((await api('POST', '/auth/login', { email: 'forgot@x.com', password: 'password1' })).status, 401);
  assert.equal((await api('POST', '/auth/login', { email: 'forgot@x.com', password: 'password2' })).status, 200);
});

test('admin uploads a video; only a valid, unexpired link plays it', async () => {
  const api = await student('teacher@x.com');
  assert.equal((await api('POST', '/admin/uploads')).status, 403);
  run(`UPDATE users SET role = 'admin' WHERE email = 'teacher@x.com'`);
  const { data: up } = await api('POST', '/admin/uploads');
  assert.equal((await fetch(base + up.uploadUrl, { method: 'PUT', body: 'video!' })).status, 200);
  assert.equal((await fetch(base + up.uploadUrl, { method: 'PUT', body: 'again' })).status, 409);
  assert.equal((await fetch(base + up.uploadUrl)).status, 403); // an upload link can't be used to watch
  const { data: lesson } = await api('POST', '/admin/lessons', { course_id: 3, title: 'Two', video_key: up.key });
  assert.equal(lesson.position, 2);
  await api('POST', '/orders', { courseId: 3 });
  const { data: lessons } = await api('GET', '/courses/first-session/lessons');
  assert.equal(lessons[0].url, null);
  assert.equal(await (await fetch(base + lessons[1].url)).text(), 'video!');
  assert.equal((await fetch(base + lessons[1].url, { headers: { Range: 'bytes=0-1' } })).status, 206); // seeking
  assert.equal((await fetch(base + lessons[1].url.replace(/expires=\d+/, 'expires=99999999999999'))).status, 403);
  const { watchUrl } = await import('../src/storage.js');
  assert.equal((await fetch(base + (await watchUrl(up.key, -1)))).status, 403);
});
