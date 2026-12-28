// Sample data so there is something to look at. Safe to run more than once.
import { get, run } from '../src/db.js';

const samples = [
  ['speak-up', 'Speak Up', 'Six weeks of short talks, from one minute at your desk to five minutes in front of a room.', 149900],
  ['decide-and-do', 'Decide and Do', 'Make a real decision each week, act on it, and review how it went with a mentor.', 129900],
  ['first-session', 'Your First Session', 'A free introduction. See how a Sarathi session runs before you choose a course.', 0],
];
for (const [slug, title, description, price] of samples) {
  const course = get(
    'INSERT INTO courses (slug, title, description, price_paise) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING RETURNING id',
    slug, title, description, price);
  if (course) {
    run('INSERT INTO lessons (course_id, position, title) VALUES (?, 1, ?)', course.id, 'Welcome');
  }
}
if (!get('SELECT 1 FROM slots')) {
  run('INSERT INTO slots (starts_at, capacity) VALUES (?, 2)', // 5 pm in India, three days from now
    new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10) + 'T11:30:00.000Z');
}
console.log('Seeded');
