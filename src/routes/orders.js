import { Router } from 'express';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { db, get, run } from '../db.js';
import { sendMail } from '../mail.js';
import { HttpError, requireAuth, validate } from '../middleware.js';

export const orders = Router();

function signatureMatches(payload, signature, secret) {
  if (!secret || typeof signature !== 'string') return false;
  const expected = Buffer.from(createHmac('sha256', secret).update(payload).digest('hex'));
  const actual = Buffer.from(signature);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

const enroll = (userId, courseId) =>
  run('INSERT INTO enrollments (user_id, course_id) VALUES (?, ?) ON CONFLICT DO NOTHING', userId, courseId);

// Safe to call twice: the browser and the webhook both report the same payment.
function markPaid(order, paymentId) {
  let changes;
  db.exec('BEGIN');
  try {
    ({ changes } = run(`UPDATE orders SET status = 'paid', razorpay_payment_id = ? WHERE id = ? AND status = 'created'`, paymentId, order.id));
    enroll(order.user_id, order.course_id);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  if (changes) { // only the first call sends the email
    const { name, email, title } = get(
      'SELECT u.name, u.email, c.title FROM users u, courses c WHERE u.id = ? AND c.id = ?', order.user_id, order.course_id);
    sendMail(email, `You're enrolled in ${title}`,
      `Hi ${name},\n\nWe've received your payment of Rs ${order.amount_paise / 100}. ${title} is now in your dashboard.\n\nPayment ID: ${paymentId}`);
  }
}

// Step 1: the browser says which course. The price always comes from our database.
orders.post('/orders', requireAuth, validate(z.object({ courseId: z.number().int() })), async (req, res) => {
  const course = get('SELECT * FROM courses WHERE id = ?', req.body.courseId);
  if (!course) throw new HttpError(404, 'Course not found');
  if (get('SELECT 1 FROM enrollments WHERE user_id = ? AND course_id = ?', req.user.id, course.id)) {
    throw new HttpError(409, 'You already own this course');
  }
  if (course.price_paise === 0) {
    enroll(req.user.id, course.id);
    return res.status(201).json({ enrolled: true });
  }

  const { RAZORPAY_KEY_ID: id, RAZORPAY_KEY_SECRET: secret } = process.env;
  if (!id || !secret) throw new HttpError(503, 'Payments are not configured');
  const response = await fetch(`${process.env.RAZORPAY_API || 'https://api.razorpay.com'}/v1/orders`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Basic ' + Buffer.from(`${id}:${secret}`).toString('base64'),
    },
    body: JSON.stringify({ amount: course.price_paise, currency: 'INR' }),
  });
  if (!response.ok) {
    console.error('Razorpay order failed', response.status, await response.text());
    throw new HttpError(502, 'Could not start the payment');
  }
  const rzp = await response.json();
  run('INSERT INTO orders (user_id, course_id, amount_paise, razorpay_order_id) VALUES (?, ?, ?, ?)',
    req.user.id, course.id, course.price_paise, rzp.id);
  res.status(201).json({ keyId: id, orderId: rzp.id, amount: course.price_paise, currency: 'INR' });
});

// Step 2: Razorpay's popup hands these three values to the browser, which sends them here.
orders.post('/orders/verify', requireAuth,
  validate(z.object({ razorpay_order_id: z.string(), razorpay_payment_id: z.string(), razorpay_signature: z.string() })),
  (req, res) => {
    const { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature } = req.body;
    const order = get('SELECT * FROM orders WHERE razorpay_order_id = ? AND user_id = ?', orderId, req.user.id);
    if (!order) throw new HttpError(404, 'Order not found');
    if (!signatureMatches(`${orderId}|${paymentId}`, signature, process.env.RAZORPAY_KEY_SECRET)) {
      throw new HttpError(400, 'Payment could not be verified');
    }
    markPaid(order, paymentId);
    res.json({ enrolled: true });
  });

// Step 3: Razorpay also calls this directly, in case the student closed the tab after paying.
// req.body is a raw Buffer here, because the signature covers the exact bytes sent.
export function razorpayWebhook(req, res) {
  if (!Buffer.isBuffer(req.body) ||
      !signatureMatches(req.body, req.get('x-razorpay-signature'), process.env.RAZORPAY_WEBHOOK_SECRET)) {
    throw new HttpError(400, 'Bad signature');
  }
  const event = JSON.parse(req.body);
  if (event.event === 'payment.captured') {
    const payment = event.payload.payment.entity;
    const order = get('SELECT * FROM orders WHERE razorpay_order_id = ?', payment.order_id ?? '');
    if (order) markPaid(order, payment.id);
  }
  res.sendStatus(200);
}
