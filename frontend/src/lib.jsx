import { createContext, useContext, useEffect, useState } from 'react';

// ---------- Talking to the backend ----------
export async function api(path, body) {
  const res = await fetch('/api' + path, body === undefined ? undefined : {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    const error = new Error(data?.fields?.[0] ? `${data.fields[0].field}: ${data.fields[0].message}` : data?.error || 'The server did not respond. Try again in a minute.');
    error.status = res.status;
    throw error;
  }
  return data;
}

// Loads data when a page opens. reload() fetches it again.
export function useApi(path) {
  const [state, setState] = useState({});
  const [count, setCount] = useState(0);
  useEffect(() => {
    let current = true; // ignore answers that arrive after leaving the page
    api(path).then(
      (data) => current && setState({ data }),
      (error) => current && setState({ error }));
    return () => { current = false; };
  }, [path, count]);
  return { ...state, reload: () => setCount((c) => c + 1) };
}

// ---------- Moving between pages without reloading ----------
export function go(to) {
  history.pushState(null, '', to);
  dispatchEvent(new PopStateEvent('popstate'));
  if (!to.includes('#')) scrollTo(0, 0);
}

export function usePath() {
  const [path, setPath] = useState(location.pathname);
  useEffect(() => {
    const update = () => setPath(location.pathname);
    addEventListener('popstate', update);
    return () => removeEventListener('popstate', update);
  }, []);
  return path;
}

export function Link({ to, onClick, ...props }) {
  return <a href={to} {...props} onClick={(e) => {
    onClick?.(e);
    if (e.metaKey || e.ctrlKey || e.shiftKey) return; // let people open a new tab
    e.preventDefault();
    go(to);
  }} />;
}

// ---------- Who is logged in ----------
// undefined = still checking, null = logged out
const UserContext = createContext();
export const useUser = () => useContext(UserContext);
export function UserProvider({ children }) {
  const [user, setUser] = useState();
  useEffect(() => { api('/auth/me').then(setUser, () => setUser(null)); }, []);
  return <UserContext.Provider value={{ user, setUser }}>{children}</UserContext.Provider>;
}

// ---------- Forms ----------
// Collects the fields by name, shows errors, and blocks double clicks.
export function Form({ onSubmit, button, busyLabel, children, className = '' }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    const form = e.currentTarget;
    setBusy(true);
    setError('');
    try {
      await onSubmit(Object.fromEntries(new FormData(form)), form);
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  }
  return (
    <form onSubmit={submit} className={`form ${className}`}>
      {children}
      {error && <p className="error" role="alert">{error}</p>}
      <button className="button" disabled={busy}>{busy ? busyLabel || 'One moment' : button}</button>
    </form>
  );
}

export function Field({ label, hint, area, ...props }) {
  const Tag = area ? 'textarea' : 'input';
  return (
    <label className="field">
      <span>{label}</span>
      <Tag required {...props} />
      {hint && <small>{hint}</small>}
    </label>
  );
}

export function PersonFields() {
  const { user } = useUser();
  return (
    <>
      <Field label="Name" name="name" autoComplete="name" defaultValue={user?.name} />
      <Field label="Phone" name="phone" type="tel" autoComplete="tel" pattern="\+?[\d\s\-]{10,16}" title="At least 10 digits" defaultValue={user?.phone ?? ''} />
      <Field label="Email" name="email" type="email" autoComplete="email" defaultValue={user?.email} />
    </>
  );
}

export const Problem = ({ error }) => <p className="error" role="alert">{error.message}</p>;

export const rupees = (paise) => paise === 0 ? 'Free'
  : (paise / 100).toLocaleString('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: paise % 100 ? 2 : 0 });

export const when = (iso) => new Date(iso).toLocaleString('en-IN', {
  weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit',
});
