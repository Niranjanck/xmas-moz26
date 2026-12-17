import { useMemo } from 'react';
import { setLetterApproved, setLetterFlag, type State } from '../store';

const fmtTime = (ms: number) => new Date(ms).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

/** Control room screen: approve new anonymous letters before they show on the public wall, or flag/unflag ones already live. */
export default function Approve({ state }: { state: State }) {
  const letters = useMemo(() => [...(state.letters || [])].sort((a, b) => Number(!!a.approved) - Number(!!b.approved) || b.at - a.at), [state.letters]);
  const pending = letters.filter((l) => !l.approved).length;

  return (
    <section className="page on" id="approve">
      <div className="a-wrap" style={{ gridTemplateColumns: '1fr' }}>
        <h2>Approve wishes {pending > 0 && <span className="ad-lbadge" style={{ fontSize: 14 }}>{pending} pending</span>}</h2>
        <div>
          <div className="card hero">
            <p className="sub">New anonymous letters need approval before they show on <a href="#letters">the public wall</a>. Flagging hides an approved one again.</p>
            <ul className="ad-letters">
              {letters.map((l) => (
                <li key={l.id} className={[!l.approved && 'pending', l.flagged && 'flagged'].filter(Boolean).join(' ')}>
                  <span className="ad-ltext">
                    {!l.approved && <span className="ad-lbadge">Pending</span>}
                    {l.approved && l.flagged && <span className="ad-lbadge flag">Flagged</span>}
                    {l.text}
                  </span>
                  <span className="ad-lr">
                    <time className="ad-ltime">{fmtTime(l.at)}</time>
                    <button type="button" className="btn ghost" onClick={() => setLetterApproved(l.id, !l.approved)}>{l.approved ? 'Unapprove' : 'Approve'}</button>
                    <button type="button" className="btn ghost" onClick={() => setLetterFlag(l.id, !l.flagged)}>{l.flagged ? 'Unflag' : 'Flag'}</button>
                  </span>
                </li>
              ))}
              {!letters.length && <li className="sub">No messages yet.</li>}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
