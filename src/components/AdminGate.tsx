import { useState, type FormEvent } from 'react';
import { ADMIN_HASH, sha256Hex } from '../auth';

/** Password form shown in place of the Control room until unlocked for this tab's session. */
export default function AdminGate({ onUnlock }: { onUnlock: () => void }) {
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const hash = await sha256Hex(pw);
    setBusy(false);
    if (hash === ADMIN_HASH) onUnlock();
    else { setErr('Wrong password.'); setPw(''); }
  };

  return (
    <section className="page on" id="admin">
      <div className="a-wrap" style={{ maxWidth: 420 }}>
        <h2>Control room</h2>
        <div className="card hero">
          <h3>Enter password</h3>
          <p className="sub">This screen is locked to keep scores safe from the party crowd.</p>
          <form className="row" onSubmit={submit}>
            <label>Password<input type="password" autoFocus value={pw} onChange={(e) => { setPw(e.target.value); setErr(''); }} /></label>
            <button className="btn pri" disabled={busy || !pw}>{busy ? 'Checking…' : 'Unlock'}</button>
          </form>
          {err && <p className="err">{err}</p>}
        </div>
      </div>
    </section>
  );
}
