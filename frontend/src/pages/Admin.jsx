import { useState } from 'react';
import { api, Field, Form, Problem, useApi, useUser, when } from '../lib.jsx';

function Table({ path, columns, empty }) {
  const { data, error } = useApi(path);
  if (error) return <Problem error={error} />;
  if (!data?.length) return <p>{data ? empty : 'Loading'}</p>;
  return (
    <div className="scroll"><table>
      <thead><tr>{columns.map(([label]) => <th key={label}>{label}</th>)}</tr></thead>
      <tbody>{data.map((row) => <tr key={row.id}>{columns.map(([label, value]) => <td key={label}>{value(row)}</td>)}</tr>)}</tbody>
    </table></div>
  );
}

function AdminForm({ title, done, onSubmit, children, ...props }) {
  const [message, setMessage] = useState('');
  return (
    <section>
      <h2>{title}</h2>
      <Form {...props} onSubmit={async (f, form) => { setMessage(''); await onSubmit(f); form.reset(); setMessage(done); }}>{children}</Form>
      {message && <p className="done" role="status">{message}</p>}
    </section>
  );
}

async function addLesson({ course_id, title, video }) {
  let video_key = null;
  if (video.size) {
    const upload = await api('/admin/uploads', {});
    const res = await fetch(upload.uploadUrl, { method: 'PUT', body: video });
    if (!res.ok) throw new Error('The video did not upload. Try again.');
    video_key = upload.key;
  }
  await api('/admin/lessons', { course_id: Number(course_id), title, video_key });
}

export function Admin() {
  const { user } = useUser();
  const courses = useApi('/courses');
  if (user === undefined) return null;
  // This only hides the screen. The backend checks the role on every request.
  if (user?.role !== 'admin') return <div className="wrap page"><h1>Admins only</h1><p>Log in with an admin account to see this page.</p></div>;
  return (
    <div className="wrap page">
      <h1>Admin</h1>
      <h2>Messages</h2>
      <Table path="/admin/contacts" empty="No messages yet." columns={[
        ['Name', (r) => r.name], ['Phone', (r) => r.phone], ['Email', (r) => r.email], ['Message', (r) => r.message]]} />
      <h2>Booked calls</h2>
      <Table path="/admin/bookings" empty="No calls booked yet." columns={[
        ['When', (r) => when(r.starts_at)], ['Name', (r) => r.name], ['Phone', (r) => r.phone], ['Email', (r) => r.email]]} />
      <div className="reach-grid">
        <AdminForm title="Add a course" button="Add course" done="Course added." onSubmit={async ({ price, ...f }) => {
          await api('/admin/courses', { ...f, price_paise: Math.round(Number(price) * 100) });
          courses.reload();
        }}>
          <Field label="Title" name="title" />
          <Field label="Web address" name="slug" pattern="[a-z0-9\-]+" title="Lowercase letters, numbers and hyphens" hint="For example: speak-up" />
          <Field label="Description" name="description" area rows="3" />
          <Field label="Price in rupees" name="price" type="number" min="0" step="0.01" hint="0 makes it free" />
        </AdminForm>
        <AdminForm title="Add a lesson" button="Add lesson" busyLabel="Uploading" done="Lesson added." onSubmit={addLesson}>
          <label className="field"><span>Course</span>
            <select name="course_id" required>{courses.data?.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</select>
          </label>
          <Field label="Title" name="title" />
          <Field label="Video" name="video" type="file" accept="video/mp4" required={false} hint="MP4. You can leave this out." />
        </AdminForm>
        <AdminForm title="Add a call time" button="Add time" done="Time added." onSubmit={(f) =>
          api('/admin/slots', { starts_at: new Date(f.starts_at).toISOString(), capacity: Number(f.capacity) })}>
          <Field label="Starts at" name="starts_at" type="datetime-local" />
          <Field label="Places" name="capacity" type="number" min="1" defaultValue="1" />
        </AdminForm>
      </div>
    </div>
  );
}
