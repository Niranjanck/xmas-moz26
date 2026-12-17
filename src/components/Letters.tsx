import { useMemo, useRef, useState, type FormEvent } from 'react';
import { addLetter, setLetterFlag, type State } from '../store';
import PillLink from './PillLink';

const MAX_LEN = 500;
/** A handful of fixed tilt angles, cycled by position so the wall looks hand-pinned but never reflows on re-render. */
const TILTS = [-3, 2, -1.5, 3, -2.5, 1, -3.5, 2.5, -1, 1.5];

export default function Letters({ state }: { state: State }) {
  const [text, setText] = useState('');
  const [sent, setSent] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const letters = state.letters || [];

  const visible = useMemo(() => letters.filter((l) => l.approved && !l.flagged).sort((a, b) => b.at - a.at), [letters]);

  const send = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    addLetter(trimmed);
    setText('');
    setSent(true);
    setTimeout(() => setSent(false), 2200);
    area.current?.focus();
  };

  return (
    <section className="page on wall-page" id="letters">
      <PillLink href="#countdown" label="Home" clearHash />
      <div className="wl-wrap">
        <header className="wl-head">
          <h1>Wishes wall</h1>
          <p>Leave an anonymous Christmas wish or note for everyone to see. Nobody will know who wrote it. Your note appears here once the Control room has reviewed it.</p>
        </header>

        <form className="wl-compose" onSubmit={send}>
          <textarea
            ref={area}
            value={text}
            onChange={(e) => setText(e.target.value.slice(0, MAX_LEN))}
            placeholder="Write your anonymous wish or confession"
            maxLength={MAX_LEN}
            aria-label="Your anonymous wish or confession"
          />
          <div className="wl-compose-row">
            <span className="wl-count">{text.length}/{MAX_LEN}</span>
            <button className="btn pri" disabled={!text.trim()}>{sent ? 'Sent for review ✓' : 'Post anonymously'}</button>
          </div>
        </form>

        <div className="wl-board">
          {visible.map((l, i) => (
            <article className="note" key={l.id} style={{ ['--tilt' as string]: `${TILTS[i % TILTS.length]}deg` }}>
              <p>{l.text}</p>
              <button type="button" className="wl-flag" aria-label="Flag this message as inappropriate"
                onClick={() => setLetterFlag(l.id, true)}>🚩</button>
            </article>
          ))}
          {!visible.length && <p className="sub">No wishes yet — be the first to leave one above.</p>}
        </div>
      </div>
    </section>
  );
}
