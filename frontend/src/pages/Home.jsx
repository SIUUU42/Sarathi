import { useState } from 'react';
import { api, Field, Form, Link, PersonFields, Problem, useApi, when } from '../lib.jsx';
import { CourseList } from './Courses.jsx';

const marks = [['Mathematics', 82], ['Science', 78], ['English', 85]];

const traits = [
  ['Speaking up', 'You give a one-minute talk every week. The first is at your desk. The last is in front of a room.'],
  ['Making a decision', 'You choose something real, act on it, and tell your mentor what you would do differently.'],
  ['Recovering from a bad day', 'You take apart a result that hurt, find the part you control, and start there.'],
  ['Working with people', 'You run a small project with students you did not choose, and settle the disagreements yourselves.'],
  ['Finishing what you start', 'You set one goal for the week, small enough to keep, and you report back on it.'],
];

function Marksheet() {
  return (
    <section className="marksheet" aria-label="A report card with the missing half filled in">
      <h2>Report card</h2>
      <dl>
        {marks.map(([subject, mark]) => <div key={subject}><dt>{subject}</dt><dd>{mark}</dd></div>)}
      </dl>
      <h3>Not on the exam</h3>
      {traits.map(([name, practice], i) => (
        // Sharing a name means opening one closes the others
        <details key={name} name="trait" open={i === 0}>
          <summary>{name}</summary>
          <p>{practice}</p>
        </details>
      ))}
    </section>
  );
}

function BookCall() {
  const { data: slots, error, reload } = useApi('/slots');
  const [booked, setBooked] = useState('');
  if (booked) return <p className="done" role="status">Your call is booked for {booked}. We've emailed you the details.</p>;
  if (error) return <Problem error={error} />;
  if (!slots) return <p>Loading times</p>;
  if (!slots.length) return <p>All calls are taken right now. Send us a message and we'll find a time.</p>;
  return (
    <Form button="Book call" onSubmit={async (f) => {
      try {
        await api('/bookings', { ...f, slotId: Number(f.slotId) });
        setBooked(when(slots.find((s) => s.id === Number(f.slotId)).starts_at));
      } catch (err) {
        if (err.status === 409) reload(); // someone may have just taken it
        throw err;
      }
    }}>
      <label className="field"><span>Time</span>
        <select name="slotId" required>
          {slots.map((s) => <option key={s.id} value={s.id}>{when(s.starts_at)} ({s.seats_left} left)</option>)}
        </select>
      </label>
      <PersonFields />
    </Form>
  );
}

function Contact() {
  const [sent, setSent] = useState(false);
  if (sent) return <p className="done" role="status">Message sent. We'll reply by email or phone.</p>;
  return (
    <Form button="Send message" onSubmit={async (f) => { await api('/contact', f); setSent(true); }}>
      <PersonFields />
      <Field label="Message" name="message" area rows="4" maxLength="2000" />
    </Form>
  );
}

export function Home() {
  return (
    <>
      <div className="hero"><div className="wrap hero-grid">
        <div>
          <h1>Marks fill half the report card. We work on the other half.</h1>
          <p className="lead">Sarathi trains students in confidence, judgement and the everyday traits that school doesn't grade.</p>
          <div className="actions">
            <a className="button" href="#call">Book a free call</a>
            <Link to="/readiness">Take the two-minute self-check</Link>
          </div>
        </div>
        <Marksheet />
      </div></div>

      <section className="name-band"><div className="wrap">
        <p className="deva" lang="sa">सारथी</p>
        <div>
          <h2>A sarathi is a charioteer</h2>
          <p>In the Mahabharata, Krishna drove Arjuna's chariot. He steadied the horses and gave counsel when Arjuna lost his nerve. He did not fight the battle for him.</p>
          <p>That is the job we take on. A mentor sits beside the student, asks the hard question and keeps things steady. The student holds the bow.</p>
        </div>
      </div></section>

      <section className="wrap mission">
        <h2>Our mission is to help every student trust themselves before anyone hands them a result.</h2>
        <div className="columns">
          <div><h3>We respect marks</h3><p>They open doors, and we'll never tell a student to stop caring about them. They just don't show who can speak, choose, or start again.</p></div>
          <div><h3>Confidence is practised</h3><p>Nobody becomes confident by being told to be. It comes from doing a slightly hard thing, surviving it, and doing it again.</p></div>
          <div><h3>Progress is personal</h3><p>There are no ranks here. We compare a student with who they were last month.</p></div>
        </div>
      </section>

      <section className="wrap split">
        <h2>How it works</h2>
        <ol className="steps">
          <li><h3>Talk to a mentor</h3><p>A free call about what the student finds hard and what they want to be able to do.</p></li>
          <li><h3>Choose one trait</h3><p>Pick the course that works on it. One at a time is enough.</p></li>
          <li><h3>Practise every week</h3><p>Watch a short lesson, then do the task in real life: at school, at home, with friends.</p></li>
          <li><h3>Look back together</h3><p>Compare the first week with the last, and decide what comes next.</p></li>
        </ol>
      </section>

      <section className="wrap"><h2>Courses</h2><CourseList /></section>

      <section className="reach"><div className="wrap reach-grid">
        <div id="call"><h2>Book a free call</h2><p>Students and parents are both welcome on the line.</p><BookCall /></div>
        <div id="contact"><h2>Ask us something</h2><p>If you'd rather write than talk, start here.</p><Contact /></div>
      </div></section>
    </>
  );
}
