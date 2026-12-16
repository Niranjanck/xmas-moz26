import type { State } from '../store';
import PillLink from './PillLink';

/** Every team with its members. Open to everyone, like the other display screens. */
export default function Teams({ state }: { state: State }) {
  return (
    <section className="page on" id="teams">
      <div className="pill-bar">
        <PillLink href="#race" label="Team score" />
        <PillLink href="#countdown" label="Home" clearHash />
      </div>
      <h2>Teams</h2>
      <div className="tm-grid">
        {state.teams.map((t) => {
          const members = t.members ?? [];
          return (
            <article className="tm-card" key={t.id} style={{ ['--tc' as string]: t.color }}>
              <h3>{t.name}</h3>
              <p>{members.length === 1 ? '1 member' : `${members.length} members`}</p>
              <ul>{members.map((m, i) => <li key={i}>{m}</li>)}</ul>
            </article>
          );
        })}
        {!state.teams.length && <p>No teams yet.</p>}
      </div>
    </section>
  );
}
