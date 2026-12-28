import { useState } from 'react';
import { api, Field, Form, go, Link, useUser } from '../lib.jsx';

// Only follow paths on this site, so a crafted link can't send people elsewhere.
function next() {
  const to = new URLSearchParams(location.search).get('next') || '';
  return /^\/[a-z]/.test(to) ? to : '/dashboard';
}

const NewPassword = () => (
  <Field label="Password" name="password" type="password" minLength="8" autoComplete="new-password" hint="At least 8 characters" />
);

export function Login() {
  const { setUser } = useUser();
  return (
    <div className="wrap page narrow">
      <h1>Log in</h1>
      <Form button="Log in" onSubmit={async (f) => { setUser(await api('/auth/login', f)); go(next()); }}>
        <Field label="Email" name="email" type="email" autoComplete="email" />
        <Field label="Password" name="password" type="password" autoComplete="current-password" />
      </Form>
      <p><Link to="/forgot-password">Forgot your password?</Link></p>
      <p>New here? <Link to={`/signup${location.search}`}>Create an account</Link></p>
    </div>
  );
}

export function Signup() {
  const { setUser } = useUser();
  return (
    <div className="wrap page narrow">
      <h1>Create an account</h1>
      <Form button="Create account" onSubmit={async (f) => { setUser(await api('/auth/signup', f)); go(next()); }}>
        <Field label="Name" name="name" autoComplete="name" />
        <Field label="Email" name="email" type="email" autoComplete="email" />
        <Field label="Phone (optional)" name="phone" type="tel" autoComplete="tel" required={false} />
        <NewPassword />
      </Form>
      <p>Already have one? <Link to={`/login${location.search}`}>Log in</Link></p>
    </div>
  );
}

export function Forgot() {
  const [sent, setSent] = useState(false);
  return (
    <div className="wrap page narrow">
      <h1>Reset your password</h1>
      {sent ? <p className="done" role="status">If that email has an account, a reset link is on its way. It works for 30 minutes.</p> : (
        <Form button="Email me a link" onSubmit={async (f) => { await api('/auth/forgot-password', f); setSent(true); }}>
          <Field label="Email" name="email" type="email" autoComplete="email" />
        </Form>
      )}
    </div>
  );
}

export function Reset() {
  const { setUser } = useUser();
  const [done, setDone] = useState(false);
  return (
    <div className="wrap page narrow">
      <h1>Choose a new password</h1>
      {done ? <p className="done" role="status">Password changed. <Link to="/login">Log in</Link></p> : (
        <Form button="Change password" onSubmit={async (f) => {
          await api('/auth/reset-password', { ...f, token: location.hash.slice(1) });
          setUser(null);
          setDone(true);
        }}><NewPassword /></Form>
      )}
    </div>
  );
}
