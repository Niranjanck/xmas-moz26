import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { resetToSeed, uid, update, type State } from '../store';
import { KIND_LABEL, kinds, ranked, ranks, total } from '../ranking';
import { burst } from './Effects';

const PALETTE = ['#ff3b5c', '#2fd18b', '#7fe9ff', '#ffd166', '#b98cff', '#ff7a59', '#ff6bd6', '#2f7bff', '#c9e88a', '#f4f7ff'];

/** A delete button that asks "Sure?" before acting. */
function DeleteButton({ label, onConfirm, text = 'Delete' }: { label: string; onConfirm: () => void; text?: string }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => { if (!armed) return; const t = setTimeout(() => setArmed(false), 3000); return () => clearTimeout(t); }, [armed]);
  return (
    <button type="button" className={`btn del${armed ? ' arm' : ''}`} aria-label={`${text} ${label}`}
      onClick={() => (armed ? onConfirm() : setArmed(true))}>
      {armed ? 'Sure?' : text}
    </button>
  );
}

export default function Admin({ state }: { state: State }) {
  const [teamName, setTeamName] = useState('');
  const [teamColor, setTeamColor] = useState(PALETTE[state.teams.length % PALETTE.length]);
  const [taskName, setTaskName] = useState('');
  const [qTeam, setQTeam] = useState('');
  const [qTask, setQTask] = useState('');
  const [qPts, setQPts] = useState('10');
  const [title, setTitle] = useState(state.title);
  const [when, setWhen] = useState(state.event);
  const [saved, setSaved] = useState('');
  const teamInput = useRef<HTMLInputElement>(null);
  const taskInput = useRef<HTMLInputElement>(null);

  const r = useMemo(() => ranked(state), [state]);
  const RK = ranks(r), K = kinds(r);
  const teamId = state.teams.some((t) => t.id === qTeam) ? qTeam : state.teams[0]?.id ?? '';
  const taskId = state.tasks.some((k) => k.id === qTask) ? qTask : state.tasks[0]?.id ?? '';

  const flash = (msg: string) => { setSaved(msg); };
  useEffect(() => { if (!saved) return; const t = setTimeout(() => setSaved(''), 2500); return () => clearTimeout(t); }, [saved]);

  const addTeam = (e: FormEvent) => {
    e.preventDefault();
    const name = teamName.trim();
    if (!name) return;
    const id = uid('t');
    update((d) => { d.teams.push({ id, name, color: teamColor }); d.scores[id] = {}; });
    setTeamName('');
    setTeamColor(PALETTE[(state.teams.length + 1) % PALETTE.length]);
    flash(`Added ${name}.`);
    teamInput.current?.focus();
  };
  const addTask = (e: FormEvent) => {
    e.preventDefault();
    const name = taskName.trim();
    if (!name) return;
    update((d) => { d.tasks.push({ id: uid('k'), name }); });
    setTaskName('');
    flash(`Added task "${name}".`);
    taskInput.current?.focus();
  };
  const addPoints = (e: FormEvent) => {
    e.preventDefault();
    const p = parseInt(qPts, 10);
    if (!teamId || !taskId || isNaN(p)) return;
    update((d) => { d.scores[teamId] = d.scores[teamId] || {}; d.scores[teamId][taskId] = (+d.scores[teamId][taskId] || 0) + p; });
    burst(innerWidth / 2, innerHeight / 2);
    const tn = state.teams.find((t) => t.id === teamId)?.name;
    flash(`${p >= 0 ? '+' : ''}${p} points for ${tn}.`);
  };
  const saveEvent = (e: FormEvent) => {
    e.preventDefault();
    update((d) => { d.title = title.trim() || 'Christmas Celebration'; if (when) d.event = when; });
    flash('Event updated.');
  };
  const setScore = (tid: string, kid: string, v: string) =>
    update((d) => { d.scores[tid] = d.scores[tid] || {}; d.scores[tid][kid] = parseInt(v, 10) || 0; });

  return (
    <section className="page on" id="admin">
      <div className="a-wrap">
        <h2>Control room</h2>
        <div>
          <div className="card">
            <h3>Teams</h3>
            <p className="sub">Add a team, pick its colour, or remove it.</p>
            <form className="row" onSubmit={addTeam}>
              <label>Team name<input ref={teamInput} value={teamName} onChange={(e) => setTeamName(e.target.value)} maxLength={40} required placeholder="e.g. Santa's Coders" /></label>
              <input type="color" value={teamColor} onChange={(e) => setTeamColor(e.target.value)} aria-label="Team colour" />
              <button className="btn pri">Add team</button>
            </form>
            <div className="chips">
              {state.teams.map((t) => (
                <span className="chip" key={t.id}>
                  <span className="dot" style={{ color: t.color, background: t.color }} />{t.name}
                  <DeleteButton label={t.name} onConfirm={() => update((d) => { d.teams = d.teams.filter((x) => x.id !== t.id); delete d.scores[t.id]; })} />
                </span>
              ))}
              {!state.teams.length && <span className="sub">No teams yet.</span>}
            </div>
          </div>

          <div className="card">
            <h3>Tasks</h3>
            <p className="sub">Each task becomes a score column.</p>
            <form className="row" onSubmit={addTask}>
              <label>Task name<input ref={taskInput} value={taskName} onChange={(e) => setTaskName(e.target.value)} maxLength={40} required placeholder="e.g. Secret Santa reveal" /></label>
              <button className="btn pri">Add task</button>
            </form>
            <div className="chips">
              {state.tasks.map((k) => (
                <span className="chip" key={k.id}>
                  {k.name}
                  <DeleteButton label={k.name} onConfirm={() => update((d) => { d.tasks = d.tasks.filter((x) => x.id !== k.id); for (const t in d.scores) delete d.scores[t][k.id]; })} />
                </span>
              ))}
              {!state.tasks.length && <span className="sub">No tasks yet.</span>}
            </div>
          </div>

          <div className="card">
            <h3>Quick add points</h3>
            <p className="sub">Adds to the team's score for that task. Use a minus number to take points away.</p>
            <form className="row" onSubmit={addPoints}>
              <label>Team<select value={teamId} onChange={(e) => setQTeam(e.target.value)}>{state.teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
              <label>Task<select value={taskId} onChange={(e) => setQTask(e.target.value)}>{state.tasks.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}</select></label>
              <label style={{ flex: '0 1 120px' }}>Points<input type="number" value={qPts} onChange={(e) => setQPts(e.target.value)} step={1} /></label>
              <button className="btn ok">Add points</button>
            </form>
          </div>

          <div className="card">
            <h3>Score sheet</h3>
            <p className="sub">Type exact scores per task.</p>
            <div className="scroll">
              <table className="grid">
                {state.teams.length && state.tasks.length ? (
                  <>
                    <thead><tr><th>Team</th><th />{state.tasks.map((k) => <th key={k.id}>{k.name}</th>)}<th>Total</th></tr></thead>
                    <tbody>
                      {state.teams.map((t) => (
                        <tr key={t.id}>
                          <td><span className="dot" style={{ color: t.color, background: t.color }} />{t.name}</td><td />
                          {state.tasks.map((k) => (
                            <td key={k.id}>
                              <input type="number" step={1} inputMode="numeric" aria-label={`${t.name} – ${k.name}`}
                                value={String(+(state.scores[t.id]?.[k.id] ?? 0) || 0)} onChange={(e) => setScore(t.id, k.id, e.target.value)} />
                            </td>
                          ))}
                          <td className="tot">{total(state, t)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </>
                ) : <tbody><tr><td className="sub">Add at least one team and one task to start scoring.</td></tr></tbody>}
              </table>
            </div>
          </div>

          <div className="card">
            <h3>Event</h3>
            <form className="row" onSubmit={saveEvent}>
              <label>Title<input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} /></label>
              <label>Date and time<input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} /></label>
              <button className="btn">Update</button>
            </form>
          </div>
        </div>

        <div>
          <div className="card stand" style={{ position: 'sticky', top: 84 }}>
            <h3>Live positions</h3>
            <p className="sub">This is how the race screen will line up.</p>
            <ol>
              {r.map((t, i) => (
                <li key={t.id}><span className="rk">{RK[i]}</span><span><b>{t.name}</b><small>{KIND_LABEL[K[i]]}</small></span><b className="tt">{t.tot}</b></li>
              ))}
              {!r.length && <li className="sub">No teams yet.</li>}
            </ol>
          </div>
        </div>
      </div>
      <div className="bar">
        <span className="st" role="status">{saved || 'Changes save automatically. Countdown and race screens open on this computer update instantly.'}</span>
        <DeleteButton text="Reset data" label="(restores the starting teams and scores)" onConfirm={() => { resetToSeed(); flash('Starting data restored.'); }} />
      </div>
    </section>
  );
}
