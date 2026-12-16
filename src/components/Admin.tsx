import { useEffect, useMemo, useRef, useState, type FocusEvent, type FormEvent } from 'react';
import { addPoints as savePoints, resetToSeed, uid, update, useSyncStatus, type State } from '../store';
import { KIND_LABEL, kinds, ranked, ranks, total } from '../ranking';
import { burst } from './Effects';
import { audio, useAudioState } from '../audio';

const PALETTE = ['#ff3b5c', '#2fd18b', '#7fe9ff', '#ffd166', '#b98cff', '#ff7a59', '#ff6bd6', '#2f7bff', '#c9e88a', '#f4f7ff'];
const PRESET_PTS = [1, 5, 10, -5];

type ActivityEntry = { id: string; teamId: string; teamName: string; taskId: string; taskName: string; pts: number; at: number };

const selectOnFocus = (e: FocusEvent<HTMLInputElement>) => e.currentTarget.select();
const fmtTime = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/** A confirm button: click once to arm, click again (within 3s) to confirm. Icon variant for chips, text variant elsewhere. */
function ConfirmButton({ label, onConfirm, variant = 'text', text = 'Delete' }: { label: string; onConfirm: () => void; variant?: 'text' | 'icon'; text?: string }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => { if (!armed) return; const t = setTimeout(() => setArmed(false), 3000); return () => clearTimeout(t); }, [armed]);
  if (variant === 'icon') {
    return (
      <button type="button" className={`icon-btn${armed ? ' arm' : ''}`} aria-label={armed ? `Confirm: ${label}` : label}
        onClick={() => (armed ? onConfirm() : setArmed(true))}>
        {armed ? 'Sure?' : '×'}
      </button>
    );
  }
  return (
    <button type="button" className={`btn del${armed ? ' arm' : ''}`} aria-label={`${text} ${label}`}
      onClick={() => (armed ? onConfirm() : setArmed(true))}>
      {armed ? 'Sure?' : text}
    </button>
  );
}

function TeamChip({ team }: { team: State['teams'][number] }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(team.name);
  const [color, setColor] = useState(team.color);

  const startEdit = () => { setName(team.name); setColor(team.color); setEditing(true); };
  const save = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    update((d) => { const t = d.teams.find((x) => x.id === team.id); if (t) { t.name = trimmed; t.color = color; } });
    setEditing(false);
  };

  if (editing) {
    return (
      <form className="chip chip-edit" onSubmit={save}>
        <input type="color" value={color} onChange={(e) => setColor(e.target.value)} aria-label={`Colour for ${team.name}`} />
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoFocus aria-label={`Rename ${team.name}`} />
        <button type="submit" className="icon-btn edit" aria-label="Save">✓</button>
        <button type="button" className="icon-btn edit" aria-label="Cancel" onClick={() => setEditing(false)}>×</button>
      </form>
    );
  }
  return (
    <span className="chip">
      <span className="dot" style={{ color: team.color, background: team.color }} />{team.name}
      <button type="button" className="icon-btn edit" aria-label={`Edit ${team.name}`} onClick={startEdit}>✎</button>
      <ConfirmButton variant="icon" label={`Delete ${team.name} (also removes its scores)`}
        onConfirm={() => update((d) => { d.teams = d.teams.filter((x) => x.id !== team.id); delete d.scores[team.id]; })} />
    </span>
  );
}

function TaskChip({ task }: { task: State['tasks'][number] }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(task.name);

  const save = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    update((d) => { const k = d.tasks.find((x) => x.id === task.id); if (k) k.name = trimmed; });
    setEditing(false);
  };

  if (editing) {
    return (
      <form className="chip chip-edit" onSubmit={save}>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoFocus aria-label={`Rename ${task.name}`} />
        <button type="submit" className="icon-btn edit" aria-label="Save">✓</button>
        <button type="button" className="icon-btn edit" aria-label="Cancel" onClick={() => setEditing(false)}>×</button>
      </form>
    );
  }
  return (
    <span className="chip">
      {task.name}
      <button type="button" className="icon-btn edit" aria-label={`Edit ${task.name}`} onClick={() => { setName(task.name); setEditing(true); }}>✎</button>
      <ConfirmButton variant="icon" label={`Delete task ${task.name}`}
        onConfirm={() => update((d) => { d.tasks = d.tasks.filter((x) => x.id !== task.id); for (const t in d.scores) delete d.scores[t][task.id]; })} />
    </span>
  );
}

export default function Admin({ state }: { state: State }) {
  const [teamName, setTeamName] = useState('');
  const [teamColor, setTeamColor] = useState(PALETTE[state.teams.length % PALETTE.length]);
  const [teamError, setTeamError] = useState('');
  const [taskName, setTaskName] = useState('');
  const [qTeam, setQTeam] = useState('');
  const [qTask, setQTask] = useState('');
  const [qPts, setQPts] = useState('10');
  const [title, setTitle] = useState(state.title);
  const [when, setWhen] = useState(state.event);
  const [eventSaved, setEventSaved] = useState(false);
  const [toast, setToast] = useState<{ msg: string; key: number } | null>(null);
  const [flashId, setFlashId] = useState<string | null>(null);
  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const [setupOpen, setSetupOpen] = useState(() => !(state.teams.length && state.tasks.length));
  const teamInput = useRef<HTMLInputElement>(null);
  const taskInput = useRef<HTMLInputElement>(null);

  const { musicVolume } = useAudioState();
  const { online, error } = useSyncStatus();
  const r = useMemo(() => ranked(state), [state]);
  const RK = ranks(r), K = kinds(r);
  const rankCounts = RK.reduce<Record<number, number>>((m, n) => { m[n] = (m[n] || 0) + 1; return m; }, {});
  const leaderIds = new Set(r.filter((t, i) => RK[i] === 1 && t.tot > 0).map((t) => t.id));
  const teamId = state.teams.some((t) => t.id === qTeam) ? qTeam : state.teams[0]?.id ?? '';
  const taskId = state.tasks.some((k) => k.id === qTask) ? qTask : state.tasks[0]?.id ?? '';

  const showToast = (msg: string) => setToast({ msg, key: Date.now() });
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 2600); return () => clearTimeout(t); }, [toast]);
  useEffect(() => { if (!flashId) return; const t = setTimeout(() => setFlashId(null), 1200); return () => clearTimeout(t); }, [flashId]);
  useEffect(() => { if (!eventSaved) return; const t = setTimeout(() => setEventSaved(false), 1600); return () => clearTimeout(t); }, [eventSaved]);

  const addTeam = (e: FormEvent) => {
    e.preventDefault();
    const name = teamName.trim();
    if (!name) { setTeamError('Enter a team name.'); return; }
    if (state.teams.some((t) => t.name.toLowerCase() === name.toLowerCase())) { setTeamError('A team with that name already exists.'); return; }
    setTeamError('');
    const id = uid('t');
    update((d) => { d.teams.push({ id, name, color: teamColor }); d.scores[id] = {}; });
    setTeamName('');
    setTeamColor(PALETTE[(state.teams.length + 1) % PALETTE.length]);
    showToast(`Added ${name}.`);
    teamInput.current?.focus();
  };
  const addTask = (e: FormEvent) => {
    e.preventDefault();
    const name = taskName.trim();
    if (!name) return;
    update((d) => { d.tasks.push({ id: uid('k'), name }); });
    setTaskName('');
    showToast(`Added task "${name}".`);
    taskInput.current?.focus();
  };
  const addPoints = (e: FormEvent) => {
    e.preventDefault();
    const p = parseInt(qPts, 10);
    if (!teamId || !taskId || isNaN(p)) return;
    savePoints(teamId, taskId, p);
    burst(innerWidth / 2, innerHeight / 2);
    const tn = state.teams.find((t) => t.id === teamId)?.name || '';
    const tk = state.tasks.find((k) => k.id === taskId)?.name || '';
    setActivity((a) => [{ id: uid('a'), teamId, teamName: tn, taskId, taskName: tk, pts: p, at: Date.now() }, ...a].slice(0, 10));
    setFlashId(teamId);
    showToast(`${p >= 0 ? '+' : ''}${p} → ${tn} · ${tk}`);
    audio.playSfx('points', { volume: 0.12 }); // kept very quiet: the control room itself stays silent
  };
  const undoLast = () => {
    const last = activity[0];
    if (!last) return;
    savePoints(last.teamId, last.taskId, -last.pts);
    setActivity((a) => a.slice(1));
    setFlashId(last.teamId);
    showToast(`Undid ${last.pts >= 0 ? '+' : ''}${last.pts} for ${last.teamName}.`);
  };
  const saveEvent = (e: FormEvent) => {
    e.preventDefault();
    update((d) => { d.title = title.trim() || 'Christmas Celebration'; if (when) d.event = when; });
    setEventSaved(true);
    showToast('Event updated.');
  };
  const setScore = (tid: string, kid: string, v: string) =>
    update((d) => { d.scores[tid] = d.scores[tid] || {}; d.scores[tid][kid] = parseInt(v, 10) || 0; });

  return (
    <section className="page on" id="admin">
      {toast && <div className="toast" role="status" key={toast.key}>{toast.msg}</div>}
      <div className="a-wrap">
        <h2>Control room</h2>
        <div>
          <div className="card hero">
            <h3>Quick add points</h3>
            <p className="sub">Adds to the team's score for that task. Use a minus number to take points away.</p>
            <form className="row" onSubmit={addPoints}>
              <label>Team<select value={teamId} onChange={(e) => setQTeam(e.target.value)}>{state.teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
              <label>Task<select value={taskId} onChange={(e) => setQTask(e.target.value)}>{state.tasks.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}</select></label>
              <label style={{ flex: '0 1 120px' }}>Points<input type="number" inputMode="numeric" value={qPts} onChange={(e) => setQPts(e.target.value)} onFocus={selectOnFocus} step={1} /></label>
              <button className="btn ok">Add points</button>
            </form>
            <div className="pts" role="group" aria-label="Quick point presets">
              {PRESET_PTS.map((v) => (
                <button key={v} type="button" className={String(v) === qPts ? 'active' : ''} onClick={() => setQPts(String(v))}>
                  {v > 0 ? `+${v}` : v}
                </button>
              ))}
            </div>
            {activity.length > 0 && (
              <>
                <h4 className="mini-h">Recent activity</h4>
                <ul className="activity">
                  {activity.map((a, i) => (
                    <li key={a.id}>
                      <span>{a.pts >= 0 ? '+' : ''}{a.pts} → <b>{a.teamName}</b> · {a.taskName}</span>
                      <span className="act-r">
                        <time>{fmtTime(a.at)}</time>
                        {i === 0 && <button type="button" className="btn ghost undo" onClick={undoLast}>Undo</button>}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>

          <div className="card hero">
            <h3>Score sheet</h3>
            <p className="sub">Type exact scores per task.</p>
            <div className="scroll">
              <table className="grid">
                {state.teams.length && state.tasks.length ? (
                  <>
                    <thead><tr><th>Team</th><th />{state.tasks.map((k) => <th key={k.id}>{k.name}</th>)}<th>Total</th></tr></thead>
                    <tbody>
                      {state.teams.map((t) => (
                        <tr key={t.id} className={[leaderIds.has(t.id) && 'lead', flashId === t.id && 'flash'].filter(Boolean).join(' ')}>
                          <td><span className="dot" style={{ color: t.color, background: t.color }} />{t.name}</td><td />
                          {state.tasks.map((k) => (
                            <td key={k.id}>
                              <input type="number" step={1} inputMode="numeric" aria-label={`${t.name} – ${k.name}`}
                                value={String(+(state.scores[t.id]?.[k.id] ?? 0) || 0)} onFocus={selectOnFocus}
                                onChange={(e) => setScore(t.id, k.id, e.target.value)} />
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

          <details className="setup" open={setupOpen} onToggle={(e) => setSetupOpen(e.currentTarget.open)}>
            <summary><span className="chev">▸</span> Setup <span className="hint">{state.teams.length} teams · {state.tasks.length} tasks</span></summary>

            <div className="card">
              <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ margin: 0 }}>Teams</h3>
                <a className="btn ghost" href="#members">Manage members →</a>
              </div>
              <p className="sub">Add a team, pick its colour, or remove it.</p>
              <form onSubmit={addTeam}>
                <div className="row">
                  <label>Team name<input ref={teamInput} value={teamName}
                    onChange={(e) => { setTeamName(e.target.value); if (teamError) setTeamError(''); }}
                    maxLength={40} placeholder="e.g. Santa's Coders" /></label>
                  <button className="btn pri">Add team</button>
                </div>
                {teamError && <p className="err">{teamError}</p>}
                <div className="field" style={{ marginTop: 10 }}>
                  <span className="flabel">Colour</span>
                  <div className="row" style={{ alignItems: 'center' }}>
                    <input type="color" value={teamColor} onChange={(e) => setTeamColor(e.target.value)} aria-label="Pick a custom team colour" />
                    <div className="swatches">
                      {PALETTE.map((c) => (
                        <button key={c} type="button" className={`swatch${teamColor === c ? ' on' : ''}`}
                          style={{ ['--c' as string]: c }} aria-label={`Use ${c}`} onClick={() => setTeamColor(c)} />
                      ))}
                    </div>
                  </div>
                </div>
              </form>
              <div className="chips">
                {state.teams.map((t) => <TeamChip key={t.id} team={t} />)}
                {!state.teams.length && <span className="sub">No teams yet. Add one above.</span>}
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
                {state.tasks.map((k) => <TaskChip key={k.id} task={k} />)}
                {!state.tasks.length && <span className="sub">No tasks yet. Add one above.</span>}
              </div>
            </div>

            <div className="card">
              <h3>Event</h3>
              <form className="row" onSubmit={saveEvent}>
                <label>Title<input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} /></label>
                <label>Date and time<input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} /></label>
                <button className="btn ghost">{eventSaved ? 'Saved ✓' : 'Update'}</button>
              </form>
              <div className="field" style={{ marginTop: 14 }}>
                <span className="flabel">Music volume <small className="sub">(the Control room itself stays silent)</small></span>
                <input type="range" min={0} max={1} step={0.01} value={musicVolume}
                  onChange={(e) => audio.setVolume('music', +e.target.value)} aria-label="Music volume" />
              </div>
            </div>
          </details>

          <div className="card danger">
            <h3>Danger zone</h3>
            <p className="sub">Resetting restores the starting teams, tasks and scores. This can't be undone.</p>
            <ConfirmButton text="Reset data" label="Reset data (restores the starting teams and scores)"
              onConfirm={() => { resetToSeed(); showToast('Starting data restored.'); }} />
          </div>
        </div>

        <div>
          <div className="card stand" style={{ position: 'sticky', top: 84 }}>
            <h3>Live positions</h3>
            <p className="sub">This is how the race screen will line up.</p>
            <ol>
              {r.map((t, i) => (
                <li key={t.id} className={flashId === t.id ? 'flash' : ''}>
                  <span className={`rk${rankCounts[RK[i]] > 1 ? ' tie' : ''}`}>{rankCounts[RK[i]] > 1 ? `T${RK[i]}` : RK[i]}</span>
                  <span><b>{t.name}</b><small>{KIND_LABEL[K[i]]}</small></span>
                  <b className="tt">{t.tot}</b>
                </li>
              ))}
              {!r.length && <li className="sub">No teams yet.</li>}
            </ol>
          </div>
        </div>
      </div>
      <div className="bar">
        <span className={error || !online ? 'st err' : 'st'} role="status">
          {error ?? (online ? 'Changes save automatically.' : 'Offline. Keep this tab open: changes will be sent when the connection is back.')}
        </span>
        <a className="sound-credits" href="/audio/CREDITS.md" target="_blank" rel="noreferrer">Sound credits</a>
      </div>
    </section>
  );
}
