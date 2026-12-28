import { Router } from 'express';
import { z } from 'zod';
import { all, get, run } from '../db.js';
import { notifyTeam, sendMail } from '../mail.js';
import { HttpError, validate } from '../middleware.js';

export const leads = Router();

const person = {
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().toLowerCase().pipe(z.email()),
  phone: z.string().trim().regex(/^\+?[\d\s-]{10,16}$/, 'Enter a valid phone number'),
};

leads.post('/contact', validate(z.object({ ...person, message: z.string().trim().min(1).max(2000) })), (req, res) => {
  const { name, phone, email, message } = req.body;
  run('INSERT INTO contacts (name, phone, email, message) VALUES (?, ?, ?, ?)', name, phone, email, message);
  notifyTeam(`New message from ${name}`, `${message}\n\n${name}\n${phone}\n${email}`);
  res.status(201).json({ ok: true });
});

leads.get('/slots', (req, res) => {
  res.json(all(
    `SELECT s.id, s.starts_at, s.capacity - COUNT(b.id) AS seats_left
     FROM slots s LEFT JOIN bookings b ON b.slot_id = s.id
     WHERE s.starts_at > ? GROUP BY s.id HAVING seats_left > 0 ORDER BY s.starts_at`,
    new Date().toISOString()));
});

leads.post('/bookings', validate(z.object({ ...person, slotId: z.number().int() })), (req, res) => {
  const { slotId, name, email, phone } = req.body;
  if (get('SELECT 1 FROM bookings WHERE slot_id = ? AND email = ?', slotId, email)) {
    throw new HttpError(409, 'You already booked this slot');
  }
  // Checking for space and inserting in one statement means two people can't take the last seat.
  const { changes } = run(
    `INSERT INTO bookings (slot_id, name, email, phone)
     SELECT s.id, ?, ?, ? FROM slots s
     WHERE s.id = ? AND s.starts_at > ?
       AND (SELECT COUNT(*) FROM bookings WHERE slot_id = s.id) < s.capacity`,
    name, email, phone, slotId, new Date().toISOString());
  if (!changes) throw new HttpError(409, 'That slot is no longer available');
  const when = new Date(get('SELECT starts_at FROM slots WHERE id = ?', slotId).starts_at)
    .toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'full', timeStyle: 'short' }) + ' IST';
  sendMail(email, 'Your mentorship call is booked', `Hi ${name},\n\nYour call is booked for ${when}. We'll ring you on ${phone}.`);
  notifyTeam(`Call booked: ${name}`, `${when}\n${phone}\n${email}`);
  res.status(201).json({ ok: true });
});

// Replace with your own questions. Each answer is a rating from 1 to 5.
const questions = [
  'I say what I think, even when the room is quiet.',
  'I can make a decision without waiting for someone to tell me the answer.',
  'After a bad result, I am back at work within a day or two.',
  'I can disagree with a friend and still work with them.',
  'I finish the things I start.',
];
leads.get('/readiness', (req, res) => res.json(questions));
leads.post('/readiness',
  validate(z.object({ answers: z.array(z.number().int().min(1).max(5)).length(questions.length) })),
  (req, res) => {
    const total = req.body.answers.reduce((a, b) => a + b, 0);
    const percent = Math.round(((total - questions.length) / (questions.length * 4)) * 100);
    res.json({ percent, level: percent >= 75 ? 'Ready' : percent >= 40 ? 'Getting there' : 'Just starting' });
  });
