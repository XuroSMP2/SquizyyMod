// Verifizieren mit dem Code aus der Mod, und das Login-Cookie der Website.
import { createHmac, timingSafeEqual } from 'node:crypto';

const site = () => process.env.MOD_SITE || 'https://squizyyplusmod.netlify.app';
export const DAYS = 30;
const tries = new Map();

// Höchstens 5 Versuche pro Minute und Person, gegen Code-Raten.
export function allowed(who) {
  const now = Date.now(), recent = (tries.get(who) ?? []).filter(t => now - t < 60_000);
  if (tries.size > 5000) tries.clear();
  tries.set(who, [...recent, now]);
  return recent.length < 5;
}

// true: stimmt, false: falsch, null: Mod-Server nicht erreichbar.
export async function checkCode(name, code) {
  if (!/^\w{1,16}$/.test(name) || !/^[A-Z0-9]{8}$/.test(code)) return false;
  try {
    // „add“ ohne Namen ändert nichts und antwortet nur mit 200, wenn Name und Code passen.
    const r = await fetch(`${site()}/profile`, { method: 'POST', signal: AbortSignal.timeout(8000),
      body: JSON.stringify({ name, code, action: 'add', other: '' }) });
    return r.ok ? true : r.status === 401 ? false : null;
  } catch { return null; }
}

const sign = text => createHmac('sha256', process.env.COOKIE_SECRET || `cookie:${process.env.DISCORD_TOKEN ?? 'lokal'}`).update(text).digest('base64url');

export function makeCookie(name) {
  const body = `${name}.${Date.now() + DAYS * 86_400_000}`;
  return `nexo=${body}.${sign(body)}; Path=/; Max-Age=${DAYS * 86400}; HttpOnly; Secure; SameSite=Lax`;
}
export const clearCookie = 'nexo=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax';

export function readCookie(header = '') {
  const [name, ends, mac] = (/(?:^|;\s*)nexo=([^;]*)/.exec(header)?.[1] ?? '').split('.');
  if (!mac) return null;
  const good = Buffer.from(sign(`${name}.${ends}`)), got = Buffer.from(mac);
  return good.length === got.length && timingSafeEqual(good, got) && Number(ends) > Date.now() ? name : null;
}
