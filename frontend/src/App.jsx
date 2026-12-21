import { useCallback, useEffect, useState } from 'react';
import { api, apiBaseUrl } from './api.js';

// ---------- Backend health ----------
function Health() {
  const [health, setHealth] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      setHealth(await api('/api/health'));
    } catch (err) {
      setHealth(null);
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <section className="card">
      <h2>Backend health</h2>
      <p className="muted">API: {apiBaseUrl() || '(not configured)'}</p>
      {error && <p className="error">{error}</p>}
      {health && (
        <ul>
          <li>
            Status: <strong>{health.status}</strong>
          </li>
          <li>
            MongoDB: <Badge ok={health.mongo === 'connected'}>{health.mongo}</Badge>
          </li>
          {/* The backend only ever sends true/false here, never the values. */}
          {Object.entries(health.env || {}).map(([name, isSet]) => (
            <li key={name}>
              {name}: <Badge ok={isSet}>{isSet ? 'set' : 'missing'}</Badge>
            </li>
          ))}
        </ul>
      )}
      <button onClick={load}>Refresh</button>
    </section>
  );
}

function Badge({ ok, children }) {
  return <span className={ok ? 'badge ok' : 'badge bad'}>{children}</span>;
}

// ---------- Notes (proves MongoDB works) ----------
function Notes() {
  const [notes, setNotes] = useState([]);
  const [text, setText] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setNotes(await api('/api/notes'));
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function addNote(event) {
    event.preventDefault();
    if (!text.trim()) return;
    try {
      await api('/api/notes', { method: 'POST', body: { text } });
      setText('');
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <section className="card">
      <h2>Notes</h2>
      <form onSubmit={addNote} className="row">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Write a note"
          maxLength={500}
        />
        <button type="submit">Add</button>
      </form>
      {error && <p className="error">{error}</p>}
      {notes.length === 0 ? (
        <p className="muted">No notes yet.</p>
      ) : (
        <ul>
          {notes.map((note) => (
            <li key={note.id}>
              {note.text}{' '}
              <span className="muted">({new Date(note.createdAt).toLocaleString()})</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// ---------- Admin login (proves ADMIN_PASSWORD + JWT_SECRET work) ----------
function AdminLogin() {
  // The password only lives in this input while the user types it.
  // It is never stored in code, localStorage or cookies.
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function login(event) {
    event.preventDefault();
    setMessage('');
    setError('');
    try {
      const { token } = await api('/api/admin/login', { method: 'POST', body: { password } });
      // Use the token right away to call the protected endpoint.
      // It stays in memory only and is discarded afterwards.
      const result = await api('/api/admin/secret-check', { token });
      if (result.ok) setMessage('Admin check passed');
    } catch (err) {
      setError(err.message);
    } finally {
      setPassword('');
    }
  }

  return (
    <section className="card">
      <h2>Admin login</h2>
      <form onSubmit={login} className="row">
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Admin password"
          autoComplete="current-password"
        />
        <button type="submit">Log in</button>
      </form>
      {message && <p className="success">{message}</p>}
      {error && <p className="error">{error}</p>}
    </section>
  );
}

export default function App() {
  return (
    <main>
      <h1>Infisical deploy test</h1>
      <p className="muted">
        If everything below is green, the secrets reached the backend through Infisical.
      </p>
      <Health />
      <Notes />
      <AdminLogin />
    </main>
  );
}
