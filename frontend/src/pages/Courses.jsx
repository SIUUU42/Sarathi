import { useEffect, useRef, useState } from 'react';
import { api, go, Link, Problem, rupees, useApi, useUser } from '../lib.jsx';

export function CourseList() {
  const { data, error } = useApi('/courses');
  if (error) return <Problem error={error} />;
  if (!data) return <p>Loading courses</p>;
  if (!data.length) return <p>New courses are on the way. Book a free call and we'll tell you what's next.</p>;
  return (
    <ul className="course-list">
      {data.map((c) => (
        <li key={c.id}>
          <h3><Link to={`/courses/${c.slug}`}>{c.title}</Link></h3>
          <p>{c.description}</p>
          <strong>{rupees(c.price_paise)}</strong>
        </li>
      ))}
    </ul>
  );
}

export const Courses = () => (
  <div className="wrap page"><h1>Courses</h1><p className="lead">Each course works on one trait. Start with the one that feels hardest.</p><CourseList /></div>
);

// Razorpay's script is only loaded when someone buys.
const loadRazorpay = () => window.Razorpay ? Promise.resolve() : new Promise((resolve, reject) => {
  const script = document.createElement('script');
  script.src = 'https://checkout.razorpay.com/v1/checkout.js';
  script.onload = resolve;
  script.onerror = () => reject(new Error("The payment window didn't load. Check your connection and try again."));
  document.head.append(script);
});

function Lessons({ lessons, reload }) {
  const [index, setIndex] = useState(0);
  const loadedAt = useRef(0);
  const resumeAt = useRef(0);
  const lesson = lessons[index];
  useEffect(() => { loadedAt.current = Date.now(); }, [lessons]);
  return (
    <div className="player">
      <div>
        {lesson?.url
          ? <video key={lesson.url} src={lesson.url} controls controlsList="nodownload" playsInline
              onLoadedMetadata={(e) => { e.currentTarget.currentTime = resumeAt.current; resumeAt.current = 0; }}
              onError={(e) => {
                // Links expire after two hours. Get a fresh one and carry on from the same place.
                if (Date.now() - loadedAt.current > 60_000) { resumeAt.current = e.currentTarget.currentTime; reload(); }
              }} />
          : <p className="no-video">This video hasn't been added yet.</p>}
        <h2>{lesson?.title}</h2>
      </div>
      <ol>
        {lessons.map((l, i) => (
          <li key={l.position}><button aria-current={i === index} onClick={() => { resumeAt.current = 0; setIndex(i); }}>{l.title}</button></li>
        ))}
      </ol>
    </div>
  );
}

export function Course({ slug }) {
  const { user } = useUser();
  const course = useApi(`/courses/${slug}`);
  const lessons = useApi(`/courses/${slug}/lessons`); // refused unless enrolled
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function enroll() {
    if (!user) return go(`/login?next=/courses/${slug}`);
    setBusy(true);
    setMessage('');
    try {
      const order = await api('/orders', { courseId: course.data.id });
      if (order.enrolled) return lessons.reload();
      await loadRazorpay();
      new window.Razorpay({
        key: order.keyId, order_id: order.orderId, amount: order.amount, currency: order.currency,
        name: 'Sarathi', description: course.data.title,
        prefill: { name: user.name, email: user.email, contact: user.phone ?? '' },
        theme: { color: '#25307d' },
        handler: (response) => api('/orders/verify', response).then(lessons.reload,
          () => setMessage("We couldn't confirm the payment yet. If money left your account, the course will appear in your dashboard shortly.")),
      }).open();
    } catch (err) {
      setMessage(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (course.error) return <div className="wrap page"><Problem error={course.error} /></div>;
  if (!course.data) return <div className="wrap page"><p>Loading course</p></div>;
  const { title, description, price_paise } = course.data;
  return (
    <div className="wrap page">
      <h1>{title}</h1>
      <p className="lead">{description}</p>
      {lessons.data ? <Lessons lessons={lessons.data} reload={lessons.reload} /> : (
        <>
          <button className="button" onClick={enroll} disabled={busy || user === undefined}>
            {price_paise ? `Buy for ${rupees(price_paise)}` : 'Enroll for free'}
          </button>
          {message && <p className="error" role="alert">{message}</p>}
          <h2>Lessons</h2>
          <ol className="plain-list">{course.data.lessons.map((l) => <li key={l.position}>{l.title}</li>)}</ol>
        </>
      )}
    </div>
  );
}

export function Dashboard() {
  const { user } = useUser();
  const { data, error } = useApi('/my/purchases');
  useEffect(() => { if (user === null) go('/login?next=/dashboard'); }, [user]);
  if (!user) return null;
  return (
    <div className="wrap page">
      <h1>Hello, {user.name.split(' ')[0]}</h1>
      <h2>My courses</h2>
      {error && <Problem error={error} />}
      {data?.length === 0 && <p>You haven't joined a course yet. <Link to="/courses">See all courses</Link>.</p>}
      <ul className="course-list">
        {data?.map((c) => <li key={c.slug}><h3><Link to={`/courses/${c.slug}`}>{c.title}</Link></h3></li>)}
      </ul>
      <h2>My profile</h2>
      <dl className="profile">
        <div><dt>Name</dt><dd>{user.name}</dd></div>
        <div><dt>Email</dt><dd>{user.email}</dd></div>
        <div><dt>Phone</dt><dd>{user.phone || 'Not added'}</dd></div>
      </dl>
    </div>
  );
}
