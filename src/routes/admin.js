import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { all, get } from '../db.js';
import { uploadUrl } from '../storage.js';
import { HttpError, requireAdmin, requireAuth, validate } from '../middleware.js';

export const admin = Router();
admin.use(requireAuth, requireAdmin);

admin.get('/contacts', (req, res) => res.json(all('SELECT * FROM contacts ORDER BY id DESC')));

admin.get('/bookings', (req, res) => res.json(all(
  'SELECT b.*, s.starts_at FROM bookings b JOIN slots s ON s.id = b.slot_id ORDER BY s.starts_at')));

admin.post('/courses',
  validate(z.object({
    slug: z.string().regex(/^[a-z0-9-]+$/), title: z.string().min(1),
    description: z.string(), price_paise: z.number().int().min(0),
  })),
  (req, res) => {
    const { slug, title, description, price_paise } = req.body;
    const course = get(
      `INSERT INTO courses (slug, title, description, price_paise) VALUES (?, ?, ?, ?)
       ON CONFLICT (slug) DO NOTHING RETURNING *`, slug, title, description, price_paise);
    if (!course) throw new HttpError(409, 'Slug already used');
    res.status(201).json(course);
  });

admin.post('/slots',
  validate(z.object({ starts_at: z.iso.datetime({ offset: true }), capacity: z.number().int().min(1).default(1) })),
  (req, res) => res.status(201).json(get(
    'INSERT INTO slots (starts_at, capacity) VALUES (?, ?) RETURNING *',
    new Date(req.body.starts_at).toISOString(), req.body.capacity)));

// Adding a lesson: ask for an upload link, PUT the video file to it, then save the lesson with its key.
admin.post('/uploads', async (req, res) => {
  const key = `${randomUUID()}.mp4`;
  res.status(201).json({ key, uploadUrl: await uploadUrl(key) });
});

admin.post('/lessons',
  validate(z.object({
    course_id: z.number().int(), title: z.string().trim().min(1),
    video_key: z.string().regex(/^[0-9a-f-]{36}\.mp4$/).nullable().default(null),
  })),
  (req, res) => {
    const { course_id, title, video_key } = req.body;
    if (!get('SELECT 1 FROM courses WHERE id = ?', course_id)) throw new HttpError(404, 'Course not found');
    res.status(201).json(get(
      `INSERT INTO lessons (course_id, position, title, video_key)
       VALUES (?, (SELECT COALESCE(MAX(position), 0) + 1 FROM lessons WHERE course_id = ?), ?, ?) RETURNING *`,
      course_id, course_id, title, video_key));
  });
