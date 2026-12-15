/**
 * SHA-256 hex of the Control room password. Generate it (never paste the plaintext password here):
 *   node -e "console.log(require('crypto').createHash('sha256').update(process.argv[1]).digest('hex'))" 'yourPassword'
 * then paste the printed hash below.
 */
export const ADMIN_HASH = '29cd540b70ab7ec4be673cd0631db923a0becc7c91722c49b2b26ecf14f69241';

export async function sha256Hex(s: string): Promise<string> {
  const data = new TextEncoder().encode(s);
  const buf = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const UNLOCK_KEY = 'xmas-admin-unlocked-v1';
export const isAdminUnlocked = () => sessionStorage.getItem(UNLOCK_KEY) === '1';
export const setAdminUnlocked = () => sessionStorage.setItem(UNLOCK_KEY, '1');
