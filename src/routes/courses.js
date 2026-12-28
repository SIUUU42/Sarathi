import { Router } from 'express';
import { all, get } from '../db.js';
import { HttpError, requireAuth } from '../middleware.js';
import { watchUrl } from '../storage.js';

export const courses = Router();

courses.get('/courses', (req, res) => {
  res.json(all('SELECT id, slug, title, description, price_paise FROM courses ORDER BY id'));
});

courses.get('/courses/:slug', (req, res) => {
  const course = get('SELECT * FROM courses WHERE slug = ?', req.params.slug);
  if (!course) throw new HttpError(404, 'Course not found');
  // Titles only: video links are for enrolled students.
  const lessons = all('SELECT position, title FROM lessons WHERE course_id = ? ORDER BY position', course.id);
  res.json({ ...course, lessons });
});

courses.get('/courses/:slug/lessons', requireAuth, async (req, res) => {
  const course = get('SELECT id FROM courses WHERE slug = ?', req.params.slug);
  if (!course) throw new HttpError(404, 'Course not found');
  if (!get('SELECT 1 FROM enrollments WHERE user_id = ? AND course_id = ?', req.user.id, course.id)) {
    throw new HttpError(403, 'Buy this course to watch it');
  }
  const lessons = all('SELECT position, title, video_key FROM lessons WHERE course_id = ? ORDER BY position', course.id);
  res.json(await Promise.all(lessons.map(async ({ video_key, ...lesson }) => ({
    ...lesson, url: video_key ? await watchUrl(video_key) : null,
  }))));
});

courses.get('/my/purchases', requireAuth, (req, res) => {
  res.json(all(
    `SELECT c.slug, c.title, e.created_at AS enrolled_at
     FROM enrollments e JOIN courses c ON c.id = e.course_id
     WHERE e.user_id = ? ORDER BY e.created_at DESC`, req.user.id));
});
