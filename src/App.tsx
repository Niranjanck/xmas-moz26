import { useEffect, useRef, useState } from 'react';
import { useStore } from './store';
import Countdown from './components/Countdown';
import Race from './components/Race';
import Admin from './components/Admin';
import Members from './components/Members';
import AdminGate from './components/AdminGate';
import Effects from './components/Effects';
import AudioControls from './components/AudioControls';
import { audio } from './audio';
import { isAdminUnlocked, setAdminUnlocked } from './auth';

type Page = 'countdown' | 'race' | 'admin' | 'members';
const PAGES: Page[] = ['countdown', 'race', 'admin', 'members'];
const fromHash = (): Page => {
  const h = location.hash.slice(1) as Page;
  return PAGES.includes(h) ? h : 'countdown';
};

function toggleFullscreen() {
  try {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen().catch(() => {});
  } catch { /* not allowed here */ }
}

export default function App() {
  const state = useStore();
  const [page, setPage] = useState<Page>(fromHash);
  const [unlocked, setUnlocked] = useState(isAdminUnlocked);

  useEffect(() => {
    const onHash = () => setPage(fromHash());
    // Display screens have no menu: 1 = countdown, 2 = race, 3 = control room, F = full screen.
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as Element)?.closest?.('input,select,textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
      const p = ({ '1': 'countdown', '2': 'race', '3': 'admin' } as Record<string, Page>)[e.key];
      if (p) location.hash = p;
      else if (e.key === 'f' || e.key === 'F') toggleFullscreen();
    };
    addEventListener('hashchange', onHash);
    addEventListener('keydown', onKey);
    return () => { removeEventListener('hashchange', onHash); removeEventListener('keydown', onKey); };
  }, []);

  useEffect(() => {
    document.title = page === 'admin' ? 'Control room · Christmas celebration'
      : page === 'members' ? 'Members · Christmas celebration'
      : 'Christmas celebration';
  }, [page]);

  const firstNav = useRef(true);
  useEffect(() => {
    audio.playMusic(page === 'race' ? 'race' : page === 'countdown' ? 'countdown' : null);
    if (firstNav.current) { firstNav.current = false; return; }
    audio.playSfx('nav');
  }, [page]);

  return (
    <>
      {(page === 'admin' || page === 'members') && unlocked && (
        <nav aria-label="Screens">
          <a href="#countdown">Countdown</a>
          <a href="#race">Race</a>
          <a href="#admin" className={page === 'admin' ? 'on' : ''}>Control room</a>
          <a href="#members" className={page === 'members' ? 'on' : ''}>Members</a>
          <button type="button" onClick={toggleFullscreen}>Present</button>
        </nav>
      )}
      {page === 'countdown' && <Countdown state={state} />}
      {page === 'race' && <Race state={state} />}
      {page === 'admin' && (unlocked ? <Admin state={state} /> : <AdminGate onUnlock={() => { setAdminUnlocked(); setUnlocked(true); }} />)}
      {page === 'members' && (unlocked ? <Members state={state} /> : <AdminGate onUnlock={() => { setAdminUnlocked(); setUnlocked(true); }} />)}
      <Effects snow={page === 'race'} idleFade={page === 'race'} behind={page === 'race'} />
      <AudioControls />
    </>
  );
}
