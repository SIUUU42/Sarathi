import { Router } from 'express';
import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { get, run } from '../db.js';
import { sendMail } from '../mail.js';
import { HttpError, requireAuth, validate } from '../middleware.js';

export const auth = Router();

const email = z.string().trim().toLowerCase().pipe(z.email());
// bcrypt only reads the first 72 bytes, so longer passwords are refused.
const password = z.string().min(8).refine((p) => Buffer.byteLength(p) <= 72, 'Password is too long');
const cookie = () => ({
  httpOnly: true, // page scripts can't read it
  sameSite: 'lax', // other sites can't POST with it
  secure: process.env.NODE_ENV === 'production',
});

function logIn(res, user) {
  const token = jwt.sign({ v: user.token_version }, process.env.JWT_SECRET, { subject: String(user.id), expiresIn: '7d' });
  res.cookie('token', token, { ...cookie(), maxAge: 7 * 24 * 60 * 60 * 1000 });
}

auth.post('/signup',
  validate(z.object({ name: z.string().trim().min(1).max(100), email, phone: z.string().trim().max(20).optional(), password })),
  async (req, res) => {
    const { name, email, phone, password } = req.body;
    const hash = await bcrypt.hash(password, 12);
    const user = get(
      `INSERT INTO users (name, email, phone, password_hash) VALUES (?, ?, ?, ?)
       ON CONFLICT (email) DO NOTHING RETURNING id, name, email, phone, role, token_version`,
      name, email, phone ?? null, hash);
    if (!user) throw new HttpError(409, 'Email already registered');
    logIn(res, user);
    const { token_version, ...profile } = user;
    res.status(201).json(profile);
  });

auth.post('/login', validate(z.object({ email, password: z.string() })), async (req, res) => {
  const user = get('SELECT * FROM users WHERE email = ?', req.body.email);
  if (!user || !(await bcrypt.compare(req.body.password, user.password_hash))) {
    throw new HttpError(401, 'Wrong email or password');
  }
  logIn(res, user);
  res.json({ id: user.id, name: user.name, email: user.email, phone: user.phone, role: user.role });
});

auth.post('/logout', (req, res) => {
  res.clearCookie('token', cookie());
  res.sendStatus(204);
});

auth.get('/me', requireAuth, (req, res) => res.json(req.user));

// --- Forgotten password ---
// Only a hash of the token is stored, so a leaked database can't be used to reset accounts.
const hashToken = (token) => createHash('sha256').update(token).digest('hex');

auth.post('/forgot-password', validate(z.object({ email })), (req, res) => {
  const user = get('SELECT id, name, email FROM users WHERE email = ?', req.body.email);
  if (user) {
    const token = randomBytes(32).toString('hex');
    run('DELETE FROM password_resets WHERE user_id = ? OR expires_at < ?', user.id, Date.now());
    run('INSERT INTO password_resets VALUES (?, ?, ?)', hashToken(token), user.id, Date.now() + 30 * 60 * 1000);
    const site = process.env.FRONTEND_URL || 'http://localhost:5173';
    // After the # so the token never reaches server logs.
    sendMail(user.email, 'Reset your Sarathi password',
      `Hi ${user.name},\n\nChoose a new password here:\n${site}/reset-password#${token}\n\nThe link works once and expires in 30 minutes. If you didn't ask for it, ignore this email.`);
  }
  // Same answer either way, so nobody can use this to find out who has an account.
  res.json({ ok: true });
});

auth.post('/reset-password', validate(z.object({ token: z.string(), password })), async (req, res) => {
  const hash = await bcrypt.hash(req.body.password, 12);
  // Deleting the token and reading it is one step, so it can't be used twice.
  const reset = get('DELETE FROM password_resets WHERE token_hash = ? AND expires_at > ? RETURNING user_id',
    hashToken(req.body.token), Date.now());
  if (!reset) throw new HttpError(400, 'This link has expired or was already used. Ask for a new one.');
  run('UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?', hash, reset.user_id);
  res.json({ ok: true });
});
