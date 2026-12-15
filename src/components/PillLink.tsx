const SPARKS = [
  { top: '14%', left: '10%', delay: '0s', size: 18, rot: '0deg' },
  { top: '62%', left: '86%', delay: '.8s', size: 22, rot: '20deg' },
  { top: '22%', left: '72%', delay: '1.6s', size: 15, rot: '-15deg' },
];

/** Frosted-glass pill link with a sweeping sheen and a few twinkling star sparkles that spill past its edges. Always visible, no idle fade. */
export default function PillLink({ href, label }: { href: string; label: string }) {
  return (
    <a href={href} className="pill-link">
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
