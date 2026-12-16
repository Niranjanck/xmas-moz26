import { useMemo, useState, type FormEvent } from 'react';
import { uid, update, type State } from '../store';
import { bulkMark, genderOf, nextGender, parseNames, setGender, type Gender } from '../gender';
import LotteryStage, { type StageGroup } from './LotteryStage';

const key = (teamId: string, name: string) => `${teamId}::${name}`;

/** A to Z, ignoring case and accents. Used only for display, so the stored order of each team is never changed. */
const byName = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true });

/** A confirm button: click once to arm, click again to confirm removal. */
function RemoveChip({ label, onConfirm, children }: { label: string; onConfirm: () => void; children: React.ReactNode }) {
  const [armed, setArmed] = useState(false);
  return (
    <span className={`chip m-chip${armed ? ' arm' : ''}`}>
      {children}
      <button type="button" className="icon-btn" aria-label={armed ? `Confirm remove ${label}` : `Remove ${label}`}
        onClick={() => { if (armed) onConfirm(); else { setArmed(true); setTimeout(() => setArmed(false), 3000); } }}>
        {armed ? 'Sure?' : '×'}
      </button>
    </span>
  );
}

function TeamColumn({ team }: { team: State['teams'][number] }) {
  const [input, setInput] = useState('');
  const members = team.members || [];

  const add = (e: FormEvent) => {
    e.preventDefault();
    const names = input.split(',').map((n) => n.trim()).filter(Boolean);
    if (!names.length) return;
    update((d) => {
      const t = d.teams.find((x) => x.id === team.id);
      if (!t) return;
      t.members = t.members || [];
      for (const n of names) if (!t.members.includes(n)) t.members.push(n);
    });
    setInput('');
  };
  const remove = (name: string) =>
    update((d) => {
      const t = d.teams.find((x) => x.id === team.id);
      if (!t?.members) return;
      t.members = t.members.filter((m) => m !== name);
      t.male = (t.male || []).filter((m) => m !== name);
      t.female = (t.female || []).filter((m) => m !== name);
    });
  const cycleGender = (name: string) =>
    update((d) => { const t = d.teams.find((x) => x.id === team.id); if (t) setGender(t, name, nextGender(genderOf(t, name))); });
  const counts = members.reduce((c, m) => { const g = genderOf(team, m); c[g ?? 'none']++; return c; }, { male: 0, female: 0, none: 0 });

  return (
    <div className="m-col">
      <div className="m-col-head">
        <span className="dot" style={{ color: team.color, background: team.color }} />
        <b>{team.name}</b>
        <span className="m-count">{members.length}</span>
      </div>
      {members.length > 0 && <p className="m-gsum">{counts.male} male · {counts.female} female · {counts.none} not marked</p>}
      <form className="m-add" onSubmit={add}>
        <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Name, or Name, Name, Name…" aria-label={`Add members to ${team.name}`} />
        <button className="btn pri" disabled={!input.trim()}>Add</button>
      </form>
      <div className="m-list">
        {[...members].sort(byName).map((m) => (
          <RemoveChip key={m} label={`${m} from ${team.name}`} onConfirm={() => remove(m)}>
            <span className="m-who">
              <span className="m-name">{m}</span>
              <button type="button" className={`m-gender ${genderOf(team, m) ?? ''}`} onClick={() => cycleGender(m)}
                aria-label={`${m}: ${genderOf(team, m) ?? 'not marked'}. Click to change.`} title="Click to change: not marked, male, female">
                {genderOf(team, m) === 'male' ? 'M' : genderOf(team, m) === 'female' ? 'F' : '–'}
              </button>
            </span>
          </RemoveChip>
        ))}
        {!members.length && <span className="sub">No members yet.</span>}
      </div>
    </div>
  );
}

/** Paste lists of names to mark many people at once. Names are matched to members (ignoring case and spaces) in every team. */
function BulkGender() {
  const [maleText, setMaleText] = useState('');
  const [femaleText, setFemaleText] = useState('');
  const [result, setResult] = useState('');
  const apply = () => {
    const males = parseNames(maleText), females = parseNames(femaleText);
    let r: ReturnType<typeof bulkMark> = { male: 0, female: 0, both: [], unmatched: [] };
    update((d) => { r = bulkMark(d.teams, males, females); });
    setResult([
      `Marked ${r.male} male and ${r.female} female.`,
      r.both.length ? `In both lists, skipped: ${r.both.join(', ')}.` : '',
      r.unmatched.length ? `Not found in any team: ${r.unmatched.join(', ')}.` : '',
    ].filter(Boolean).join(' '));
    if (!r.unmatched.length && !r.both.length) { setMaleText(''); setFemaleText(''); }
  };

  return (
    <details className="m-bulk">
      <summary>Mark genders in bulk</summary>
      <p className="sub">Paste names, separated by commas or one per line. Only the people you list are changed. This is used only to filter the lottery.</p>
      <div className="m-bulk-grid">
        <label>Male<textarea value={maleText} onChange={(e) => setMaleText(e.target.value)} placeholder="Name, Name, Name…" /></label>
        <label>Female<textarea value={femaleText} onChange={(e) => setFemaleText(e.target.value)} placeholder="Name, Name, Name…" /></label>
      </div>
      <div className="row">
        <button type="button" className="btn pri" disabled={!maleText.trim() && !femaleText.trim()} onClick={apply}>Apply</button>
        {result && <p className="sub" role="status">{result}</p>}
      </div>
    </details>
  );
}

type Pick = { key: string; teamId: string; teamName: string; color: string; name: string; alreadySelected: boolean };

function shuffled<T>(arr: T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function Lottery({ state, picked, setPicked, onClose }: {
  state: State; picked: Record<string, number>; setPicked: (fn: (prev: Record<string, number>) => Record<string, number>) => void; onClose: () => void;
}) {
  const [scope, setScope] = useState('all');
  const [count, setCount] = useState('1');
  const [exclude, setExclude] = useState(true);
  const [who, setWho] = useState<'all' | Gender>('all');
  const [results, setResults] = useState<Pick[] | null>(null);
  const [note, setNote] = useState('');
  // a draw waiting to be shown on the stage; it only counts (results + history) once the reels have all landed
  const [stage, setStage] = useState<{ picks: Pick[]; note: string; groups: StageGroup[] } | null>(null);

  const teamPools = useMemo(() => state.teams
    .filter((t) => scope === 'all' || t.id === scope)
    .map((t) => ({
      teamId: t.id, teamName: t.name,
      members: (t.members || [])
        .filter((name) => who === 'all' || genderOf(t, name) === who)
        .map((name) => ({ key: key(t.id, name), teamId: t.id, teamName: t.name, color: t.color, name })),
    })),
  [state.teams, scope, who]);
  // with a male/female filter on, people who are not marked are left out of the draw: say how many
  const unmarked = who === 'all' ? 0 : state.teams
    .filter((t) => scope === 'all' || t.id === scope)
    .reduce((s, t) => s + (t.members || []).filter((n) => genderOf(t, n) === undefined).length, 0);
  const poolTotal = teamPools.reduce((s, t) => s + t.members.length, 0);
  const pickedInScope = teamPools.reduce((s, t) => s + t.members.filter((m) => picked[m.key] > 0).length, 0);
  const perTeam = scope === 'all';

  const draw = () => {
    const wanted = parseInt(count, 10);
    if (isNaN(wanted) || wanted < 1) return;
    const pickedBefore = picked;
    const picks: Pick[] = [];
    const short: { teamName: string; have: number }[] = [];
    for (const t of teamPools) {
      if (!t.members.length) continue;
      const n = Math.min(wanted, t.members.length);
      let eligible = exclude ? t.members.filter((m) => !(pickedBefore[m.key] > 0)) : t.members.slice();
      eligible = shuffled(eligible);
      let teamPicks = eligible.slice(0, n);
      if (teamPicks.length < n) {
        const used = new Set(teamPicks.map((p) => p.key));
        const overflow = shuffled(t.members.filter((m) => !used.has(m.key)));
        teamPicks = teamPicks.concat(overflow.slice(0, n - teamPicks.length));
      }
      if (wanted > t.members.length) short.push({ teamName: t.teamName, have: t.members.length });
      picks.push(...teamPicks.map((p) => ({ ...p, alreadySelected: pickedBefore[p.key] > 0 })));
    }
    if (!picks.length) return;
    const drawNote = !short.length ? ''
      : perTeam ? `Drew all available where short: ${short.map((s) => `${s.teamName} (${s.have})`).join(', ')}.`
      : `Only ${short[0].have} member${short[0].have === 1 ? '' : 's'} available in this scope — drew all of them.`;
    const groups: StageGroup[] = teamPools
      .map((t) => ({
        teamId: t.teamId, teamName: t.teamName, color: picks.find((p) => p.teamId === t.teamId)?.color || '#7fe9ff',
        pool: t.members.map((m) => m.name),
        winners: picks.filter((p) => p.teamId === t.teamId).sort((a, b) => byName(a.name, b.name)).map((p) => ({ key: p.key, name: p.name, alreadySelected: p.alreadySelected })),
      }))
      .filter((g) => g.winners.length);
    setResults(null);
    setNote('');
    setStage({ picks, note: drawNote, groups });
  };

  /** The reels have all landed: now the draw counts. */
  const commit = (s: { picks: Pick[]; note: string }) => {
    setResults(s.picks);
    setPicked((prev) => { const next = { ...prev }; s.picks.forEach((p) => { next[p.key] = (next[p.key] || 0) + 1; }); return next; });
    setNote(s.note);
  };

  const resultsByTeam = useMemo(() => {
    if (!results) return [];
    const order: string[] = [];
    const map = new Map<string, { teamId: string; teamName: string; color: string; picks: Pick[] }>();
    for (const p of results) {
      if (!map.has(p.teamId)) { map.set(p.teamId, { teamId: p.teamId, teamName: p.teamName, color: p.color, picks: [] }); order.push(p.teamId); }
      map.get(p.teamId)!.picks.push(p);
    }
    return order.map((id) => { const g = map.get(id)!; g.picks.sort((a, b) => byName(a.name, b.name)); return g; });
  }, [results]);

  return (
    <div className="m-lotto">
      <div className="m-lotto-head">
        <h3>🎟 Take a lott</h3>
        <button type="button" className="icon-btn" aria-label="Close lottery" onClick={onClose}>×</button>
      </div>
      <div className="row">
        <label>From<select value={scope} onChange={(e) => setScope(e.target.value)}>
          <option value="all">All teams</option>
          {state.teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select></label>
        <label style={{ flex: '0 1 150px' }}>Who<select value={who} onChange={(e) => setWho(e.target.value as 'all' | Gender)}>
          <option value="all">Everyone</option>
          <option value="male">Male only</option>
          <option value="female">Female only</option>
        </select></label>
        <label style={{ flex: '0 1 140px' }}>{perTeam ? 'Count per team' : 'Count'}<input type="number" min={1} inputMode="numeric" value={count} onChange={(e) => setCount(e.target.value)} /></label>
        <label className="m-check"><input type="checkbox" checked={exclude} onChange={(e) => setExclude(e.target.checked)} />Exclude already selected</label>
        <button type="button" className="btn ok" disabled={!poolTotal} onClick={draw}>Draw</button>
      </div>
      {note && <p className="err" style={{ color: 'var(--gold)' }}>{note}</p>}
      <p className="sub">{pickedInScope} member{pickedInScope === 1 ? '' : 's'} picked so far out of {poolTotal} in this scope{who === 'all' ? '' : ` (${who} only)`}.</p>
      {who !== 'all' && unmarked > 0 && <p className="sub">{unmarked} member{unmarked === 1 ? ' is' : 's are'} not marked male or female and will not be drawn. Mark them on the team lists, or use “Mark genders in bulk”.</p>}
      {who !== 'all' && poolTotal === 0 && <p className="err" style={{ color: 'var(--gold)' }}>Nobody is marked {who} in this scope yet.</p>}
      {stage && (
        <LotteryStage
          groups={stage.groups}
          onFinish={() => commit(stage)}
          onClose={() => setStage(null)}
          onAgain={() => { setStage(null); setTimeout(draw, 0); }}
        />
      )}
      {results && (
        <div className="m-lotto-results">
          {resultsByTeam.map((g) => (
            <div className="m-col" key={g.teamId}>
              <div className="m-col-head">
                <span className="dot" style={{ color: g.color, background: g.color }} />
                <b>{g.teamName}</b>
                <span className="m-count">{g.picks.length}</span>
              </div>
              <div className="m-list">
                {g.picks.map((p) => (
                  <span className="chip m-chip" key={p.key}>
                    {p.name}
                    {p.alreadySelected && <span className="m-badge">already picked</span>}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function LotteryHistory({ state, picked, onReset }: { state: State; picked: Record<string, number>; onReset: () => void }) {
  const byTeam = state.teams.map((t) => ({
    teamId: t.id, teamName: t.name, color: t.color,
    picks: (t.members || [])
      .map((name) => ({ name, times: picked[key(t.id, name)] || 0 }))
      .filter((m) => m.times > 0)
      .sort((a, b) => byName(a.name, b.name)),
  }));
  const total = byTeam.reduce((s, t) => s + t.picks.length, 0);

  return (
    <div className="m-history">
      <div className="m-lotto-head">
        <h3>Lottery history</h3>
        <button type="button" className="btn ghost" disabled={!total} onClick={onReset}>Reset history</button>
      </div>
      <p className="sub">{total} member{total === 1 ? '' : 's'} picked in total across all draws.</p>
      <div className="m-grid m-history-grid">
        {byTeam.map((t) => (
          <div className="m-col" key={t.teamId}>
            <div className="m-col-head">
              <span className="dot" style={{ color: t.color, background: t.color }} />
              <b>{t.teamName}</b>
              <span className="m-count">{t.picks.length}</span>
            </div>
            <div className="m-list">
              {t.picks.map((m) => (
                <span className="chip m-chip" key={m.name}>
                  {m.name}<span className="m-times">×{m.times}</span>
                </span>
              ))}
              {!t.picks.length && <span className="sub">None picked yet.</span>}
            </div>
          </div>
        ))}
        {!state.teams.length && <span className="sub">No teams yet.</span>}
      </div>
    </div>
  );
}

export default function Members({ state }: { state: State }) {
  const [teamName, setTeamName] = useState('');
  const [lottoOpen, setLottoOpen] = useState(false);
  const picked = state.lotteryPicks || {};
  const setPicked = (fn: (prev: Record<string, number>) => Record<string, number>) =>
    update((d) => { d.lotteryPicks = fn(d.lotteryPicks || {}); });

  const addTeam = (e: FormEvent) => {
    e.preventDefault();
    const name = teamName.trim();
    if (!name || state.teams.some((t) => t.name.toLowerCase() === name.toLowerCase())) return;
    const id = uid('t');
    update((d) => { d.teams.push({ id, name, color: '#7fe9ff' }); d.scores[id] = {}; });
    setTeamName('');
  };

  return (
    <section className="page on" id="members">
      <div className="m-wrap">
        <div className="m-head">
          <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <h2>Members</h2>
            <button type="button" className="btn pri" onClick={() => setLottoOpen((o) => !o)}>{lottoOpen ? 'Hide lottery' : '🎟 Take a lott'}</button>
          </div>
          <p className="sub">Add people to each team. Paste comma-separated names to add several at once.</p>
          <BulkGender />
        </div>
        {lottoOpen && <Lottery state={state} picked={picked} setPicked={setPicked} onClose={() => setLottoOpen(false)} />}
        <div className="m-grid">
          {state.teams.map((t) => <TeamColumn key={t.id} team={t} />)}
          {!state.teams.length && (
            <div className="m-col">
              <p className="sub">No teams yet — add one to start adding members.</p>
              <form className="m-add" onSubmit={addTeam}>
                <input value={teamName} onChange={(e) => setTeamName(e.target.value)} placeholder="Team name" />
                <button className="btn pri" disabled={!teamName.trim()}>Add team</button>
              </form>
            </div>
          )}
        </div>
        <LotteryHistory state={state} picked={picked} onReset={() => setPicked(() => ({}))} />
      </div>
    </section>
  );
}
