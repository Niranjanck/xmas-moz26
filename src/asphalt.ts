/** A small speckled tarmac tile for the race lanes, generated once and exposed as the CSS variable --asph. */
export function installAsphalt(): void {
  try {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const x = c.getContext('2d');
    if (!x) return;
    x.fillStyle = '#2c2e33';
    x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 9000; i++) {
      x.fillStyle = Math.random() < 0.5 ? `rgba(255,255,255,${0.03 + Math.random() * 0.07})` : `rgba(0,0,0,${0.06 + Math.random() * 0.14})`;
      x.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 1.5, 1 + Math.random() * 1.5);
    }
    document.documentElement.style.setProperty('--asph', `url(${c.toDataURL()})`);
  } catch { /* plain dark lanes instead */ }
}
