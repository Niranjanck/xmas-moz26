import type { MouseEvent } from 'react';

const SPARKS = [
  { top: '14%', left: '10%', delay: '0s', size: 18, rot: '0deg' },
  { top: '62%', left: '86%', delay: '.8s', size: 22, rot: '20deg' },
  { top: '22%', left: '72%', delay: '1.6s', size: 15, rot: '-15deg' },
];

/**
 * Frosted-glass pill link with a sweeping sheen and a few twinkling star sparkles that spill past its edges.
 * Always visible, no idle fade. `clearHash` is for the link back to the default (Countdown) screen: instead of
 * leaving "#countdown" in the address bar, it drops the hash entirely so the URL reads as a clean root/path.
 */
export default function PillLink({ href, label, clearHash, row2 }: { href: string; label: string; clearHash?: boolean; row2?: boolean }) {
  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (!clearHash || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    history.replaceState(null, '', location.pathname + location.search);
    dispatchEvent(new Event('hashchange'));
  };
  return (
    <a href={href} className={row2 ? 'pill-link row2' : 'pill-link'} onClick={onClick}>
      <span className="sheen" />
      {SPARKS.map((s, i) => (
        <span
          key={i}
          className="spark"
          style={{ top: s.top, left: s.left, width: s.size, height: s.size, animationDelay: s.delay, ['--rot' as string]: s.rot }}
        />
      ))}
      {label}
    </a>
  );
}
