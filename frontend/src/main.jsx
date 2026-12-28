import { createRoot } from 'react-dom/client';
import './styles.css';
import { api, go, Link, useUser, usePath, UserProvider } from './lib.jsx';
import { Home } from './pages/Home.jsx';
import { Course, Courses, Dashboard } from './pages/Courses.jsx';
import { Forgot, Login, Reset, Signup } from './pages/Account.jsx';
import { Readiness } from './pages/Readiness.jsx';
import { Admin } from './pages/Admin.jsx';

const pages = {
  '/': Home, '/courses': Courses, '/dashboard': Dashboard, '/readiness': Readiness,
  '/login': Login, '/signup': Signup, '/forgot-password': Forgot, '/reset-password': Reset, '/admin': Admin,
};

function Header() {
  const { user, setUser } = useUser();
  return (
    <header className="header wrap">
      <Link to="/" className="logo"><img src="/icon.svg" alt="" width="32" height="32" />Sarathi</Link>
      <nav aria-label="Main">
        <Link to="/courses">Courses</Link>
        <Link to="/readiness">Self-check</Link>
        {user?.role === 'admin' && <Link to="/admin">Admin</Link>}
        {user && <Link to="/dashboard">Dashboard</Link>}
        {user && <button className="linkish" onClick={() => api('/auth/logout', {}).then(() => { setUser(null); go('/'); })}>Log out</button>}
        {user === null && <Link to="/login">Log in</Link>}
      </nav>
    </header>
  );
}

function App() {
  const path = usePath();
  const slug = path.match(/^\/courses\/([a-z0-9-]+)$/)?.[1];
  const Page = pages[path];
  return (
    <>
      <Header />
      <main>
        {slug ? <Course key={slug} slug={slug} /> : Page ? <Page /> : (
          <div className="wrap page"><h1>There's no page here</h1><p>The address may be mistyped. <Link to="/">Go to the home page</Link>.</p></div>
        )}
      </main>
      <footer className="footer"><div className="wrap">
        <p><strong>Sarathi</strong><br />Confidence and character, practised.</p>
        <nav aria-label="Footer"><Link to="/courses">Courses</Link><Link to="/readiness">Self-check</Link></nav>
      </div></footer>
    </>
  );
}

createRoot(document.getElementById('root')).render(<UserProvider><App /></UserProvider>);
