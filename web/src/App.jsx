import { useCallback, useEffect, useState } from 'react';

const TABS = ['Feed', 'Predict', 'Leaders', 'Chat', 'Ask'];

async function api(path, body) {
  const token = localStorage.getItem('token');
  const res = await fetch('/api' + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
    body: body && JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'Request failed'), { status: res.status });
  return data;
}

function useLive() {
  const [match, setMatch] = useState(null);
  const [balls, setBalls] = useState([]);
  const [chat, setChat] = useState([]);
  const [status, setStatus] = useState('Connecting');
  const [error, setError] = useState('');
  const [board, setBoard] = useState(0);

  const load = useCallback(() => {
    setError('');
    api('/matches').then(d => setMatch(d.matches[0])).catch(e => setError(e.message));
  }, []);

  useEffect(() => {
    let ws, timer, lastSeq = null, delay = 1000, stopped = false;
    const connect = () => {
      const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
      const since = lastSeq === null ? '' : `&since=${lastSeq}`;
      ws = new WebSocket(`${scheme}://${location.host}/ws?matchId=demo${since}`);
      ws.onopen = () => { setStatus('Live'); delay = 1000; load(); };
      ws.onmessage = e => {
        const m = JSON.parse(e.data);
        if (m.type === 'ball') {
          lastSeq = m.seq;
          setBalls(list => [m, ...list].slice(0, 60));
          if (m.score) setMatch(old => old && { ...old, score: m.score });
        }
        if (m.type === 'chat') setChat(list => [...list, m].slice(-50));
        if (m.type === 'leaderboard') setBoard(n => n + 1);
      };
      ws.onclose = () => {
        if (stopped) return;
        setStatus('Reconnecting');
        timer = setTimeout(connect, delay);
        delay = Math.min(delay * 2, 10000);
      };
    };
    const start = async () => {
      try {
        const [recent, old] = await Promise.all([
          api('/matches/demo/balls?last=30'), api('/matches/demo/chat')]);
        if (recent.balls.length) {
          lastSeq = recent.balls.at(-1).seq; // the live connection continues from here
          setBalls(recent.balls.reverse());
        }
        setChat(old.messages);
      } catch { /* live updates still work without the history */ }
      if (!stopped) connect();
    };
    load();
    start();
    return () => { stopped = true; clearTimeout(timer); ws?.close(); };
  }, [load]);

  return { match, balls, chat, status, error, load, board };
}
function Login({ onLogin }) {
  const [isNew, setIsNew] = useState(false);
  const [error, setError] = useState('');
  const submit = async e => {
    e.preventDefault();
    setError('');
    try {
      const data = await api(`/auth/${isNew ? 'signup' : 'login'}`, Object.fromEntries(new FormData(e.target)));
      localStorage.setItem('token', data.token);
      onLogin();
    } catch (err) { setError(err.message); }
  };
  return (
    <form className="stack" onSubmit={submit}>
      <h2>{isNew ? 'Create an account' : 'Log in to join'}</h2>
      {isNew && <label>Name<input name="name" required /></label>}
      <label>Email<input name="email" type="email" required /></label>
      <label>Password<input name="password" type="password" minLength="8" required /></label>
      <button className="main">{isNew ? 'Sign up' : 'Log in'}</button>
      <button type="button" onClick={() => setIsNew(!isNew)}>
        {isNew ? 'I have an account' : 'I am new here'}
      </button>
      <p role="alert">{error}</p>
    </form>
  );
}

function Feed({ balls }) {
  if (!balls.length) return <p>Waiting for the next ball…</p>;
  return (
    <ul>
      {balls.map(b => (
        <li key={b.seq} className="ball">
          <span className={`dot ${b.wicket ? 'out' : b.runs_bat >= 4 ? 'big' : ''}`}>
            {b.wicket ? 'W' : b.extra_type === 'wide' ? 'Wd' : b.extra_type ? 'Nb' : b.runs_bat}
          </span>
          <p><b>{b.over_no - 1}.{b.ball_no}</b> {b.commentary}</p>
        </li>
      ))}
    </ul>
  );
}

function Predict({ over }) {
  const [open, setOpen] = useState(null);
  const [message, setMessage] = useState('');
  useEffect(() => {
    setMessage('');
    api('/matches/demo/predictions/open').then(setOpen).catch(e => setMessage(e.message));
  }, [over]);
  const pick = async bucket => {
    try {
      await api('/matches/demo/predictions', { innings: open.innings, over: open.over, bucket });
      setMessage(`Saved: ${bucket} runs`);
    } catch (e) { setMessage(e.message); }
  };
  if (!open) return <p>{message || 'Loading…'}</p>;
  return (
    <div className="stack">
      <h2>Runs in over {open.over}, innings {open.innings}?</h2>
      {['0-5', '6-10', '11+'].map(b => <button key={b} onClick={() => pick(b)}>{b} runs</button>)}
      <p role="status">{message}</p>
    </div>
  );
}

function Leaders({ version }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(() => {
    setError('');
    api('/matches/demo/leaderboard').then(d => setRows(d.leaderboard)).catch(e => setError(e.message));
  }, []);
  useEffect(load, [load, version]);
  if (error) return <p role="alert">{error} <button onClick={load}>Try again</button></p>;
  if (!rows) return <p>Loading…</p>;
  if (!rows.length) return <p>No points yet. Make a prediction to get on the board.</p>;
  return <ol>{rows.map(r => <li key={r.userId}>{r.name}: <b>{r.points}</b></li>)}</ol>;
}

const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;

// Used for both Chat and Ask. With voice=true it also has a microphone button.
function TextForm({ label, max, send, voice }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState('');

  const run = async value => {
    setBusy(true);
    setError('');
    try { await send(value); setText(''); } catch (err) { setError(err.message); }
    setBusy(false);
  };
  const listen = () => {
    const mic = new Recognition();
    mic.lang = 'en-IN';
    mic.onresult = e => {
      const said = e.results[0][0].transcript.slice(0, max);
      setText(said);
      run(said);
    };
    mic.onerror = () => setError('Could not hear you. Allow the microphone and try again.');
    mic.onend = () => setListening(false);
    setError('');
    setListening(true);
    mic.start();
  };

  return (
    <form className="stack" onSubmit={e => { e.preventDefault(); run(text); }}>
      <label>{label}<input value={text} maxLength={max} required onChange={e => setText(e.target.value)} /></label>
      <button className="main" disabled={busy}>{busy ? 'Sending…' : 'Send'}</button>
      {voice && Recognition && (
        <button type="button" onClick={listen} disabled={listening || busy}>
          {listening ? 'Listening…' : '🎤 Ask by voice'}
        </button>
      )}
      <p role="alert">{error}</p>
    </form>
  );
}
function Summary({ over }) {
  const [summary, setSummary] = useState(null);
  useEffect(() => {
    api('/matches/demo/summary').then(d => setSummary(d.summary)).catch(() => {});
  }, [over]);
  if (!summary) return null;
  return (
    <>
      <h2>Innings {summary.innings} highlights</h2>
      <ul>{summary.highlights.map(h => <li key={h}>{h}</li>)}</ul>
    </>
  );
}
export default function App() {
  const { match, balls, chat, status, error, load, board } = useLive();
  const [tab, setTab] = useState('Feed');
  const [loggedIn, setLoggedIn] = useState(!!localStorage.getItem('token'));
  const [answer, setAnswer] = useState('');
  const score = match?.score;

  const guarded = async (path, body) => {
    try { return await api(path, body); }
    catch (e) {
      if (e.status === 401) { localStorage.removeItem('token'); setLoggedIn(false); }
      throw e;
    }
  };
  const needsLogin = ['Predict', 'Chat', 'Ask'].includes(tab) && !loggedIn;

  return (
    <main>
      <header>
        <p className="row"><span>{match?.title ?? 'Krikbuzz Live'}</span><span role="status">{status}</span></p>
        {error && <p role="alert">{error} <button onClick={load}>Try again</button></p>}
        <div aria-live="polite">
          {score ? (
            <>
              <h1>{score.runs}/{score.wickets}</h1>
              <p>Innings {score.innings}, {score.overs} overs, run rate {score.runRate}</p>
            </>
          ) : <p>{match ? 'The match has not started.' : 'Loading score…'}</p>}
        </div>
      <nav aria-label="Match sections">
        {TABS.map(t => <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>{t}</button>)}
      </nav>
      </header>
      <section>
        {needsLogin ? <Login onLogin={() => setLoggedIn(true)} /> : <>
          {tab === 'Feed' && <Summary over={`${score?.innings}-${score?.overs.split('.')[0]}`} />}
          {tab === 'Feed' && <Feed balls={balls} />}
          {tab === 'Predict' && <Predict over={`${score?.innings}-${score?.overs.split('.')[0]}`} />}
          {tab === 'Leaders' && <Leaders version={board} />}
          {tab === 'Chat' && <>
            {chat.length ? <ul>{chat.map(c => <li key={c.id}><b>{c.name}</b> {c.text}</li>)}</ul>
              : <p>No new messages. Say something.</p>}
            <TextForm label="Message" max={300} send={text => guarded('/matches/demo/chat', { text })} />
          </>}
          {tab === 'Ask' && <>
            <TextForm voice label="Ask about this match" max={200}
              send={async question => setAnswer((await guarded('/matches/demo/ask', { question })).answer)} />
            <p role="status">{answer}</p>
          </>}
        </>}
      </section>
    </main>
  );
}
