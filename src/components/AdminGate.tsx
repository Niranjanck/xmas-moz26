import { useState, type FormEvent } from 'react';
import { signIn } from '../auth';
import { useSyncStatus } from '../store';

/** Shown in place of the Control room until someone is signed in and the live data has arrived. */
export default function AdminGate({ signedIn }: { signedIn: boolean | undefined }) {
  const { error } = useSyncStatus();
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const problem = await signIn(email.trim(), pw);
    setBusy(false);
    if (problem) { setErr(problem); setPw(''); }
  };

  return (
    <section className="page on" id="admin">
      <div className="a-wrap" style={{ maxWidth: 420, gridTemplateColumns: '1fr' }}>
        <h2>Control room</h2>
        <div className="card hero">
          {signedIn === false ? (
            <>
              <h3>Sign in</h3>
              <p className="sub">This screen is locked to keep scores safe from the party crowd.</p>
              <form className="row" onSubmit={submit}>
                <label style={{ flexBasis: '100%' }}>Email<input type="email" name="email" autoComplete="username" autoFocus value={email} onChange={(e) => { setEmail(e.target.value); setErr(''); }} /></label>
                <label>Password<input type="password" name="password" autoComplete="current-password" value={pw} onChange={(e) => { setPw(e.target.value); setErr(''); }} /></label>
                <button className="btn pri" disabled={busy || !email || !pw}>{busy ? 'Checking…' : 'Unlock'}</button>
              </form>
              {err && <p className="err" role="alert">{err}</p>}
            </>
          ) : (
            <>
              <h3>Connecting…</h3>
              <p className="sub">Getting the latest scores. This needs an internet connection.</p>
            </>
          )}
          {error && <p className="err" role="alert">{error}</p>}
        </div>
      </div>
    </section>
  );
}
