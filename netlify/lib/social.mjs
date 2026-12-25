// Chat und Freunde, gemeinsam für die Mod (/api) und die Website (/profile).
import { randomBytes } from 'node:crypto';
import { clean, check, softenCaps } from './automod.mjs';

const STATS = 'https://raw.githubusercontent.com/GamerYTOG/nexosmp-stats/main/stats.json';
let clans = [], clansAt = 0;

export async function clanOf(me) {
  if (Date.now() - clansAt > 60_000) {
    try { clans = (await (await fetch(STATS)).json()).clanlist; clansAt = Date.now(); } catch {}
  }
  return clans.find(c => c.members.some(x => x.name.toLowerCase() === me))?.name;
}

/** Prüft und speichert eine Nachricht. Liefert einen Hinweis für den Absender oder null. */
export async function sendChat(db, name, ch, raw) {
  const get = key => db.get(key, { type: 'json' });
  const keys = async prefix => (await db.list({ prefix })).blobs.map(b => b.key);
  const id = () => randomBytes(3).toString('hex');
  const me = name.toLowerCase(), now = Date.now();

  const text = clean(raw);
  const clan = ch === 'clan' ? await clanOf(me) : null;
  if (ch === 'clan' && !clan) return 'Du bist in keinem Clan.';
  if (!text) return null;
  const mute = await get(`mute/${me}`);
  if (mute && mute.until > now) return `Du bist noch ${Math.ceil((mute.until - now) / 60000)} Min. stummgeschaltet.`;

  const state = (await get(`chat/${me}`)) ?? { times: [], strikes: [], last: '', at: 0 };
  if (now - state.at < 1000) return 'Nicht so schnell.';
  state.times = state.times.filter(t => now - t < 15_000);
  if (state.last === text.toLowerCase() && now - state.at < 30_000) return 'Bitte nicht wiederholen.';
  const reason = state.times.length >= 5 ? 'Spam ist nicht erlaubt.' : check(text, (await get('badwords')) ?? []);
  state.times.push(now);
  state.at = now;
  state.last = text.toLowerCase();
  // Verlauf für die Website, 24 Stunden lang.
  await db.setJSON(`log/${now}-${id()}`, { at: now, from: name, text, clan, blocked: reason });
  const expired = (await keys('log/')).filter(k => Number(k.slice(4, 17)) < now - 86_400_000);
  await Promise.all(expired.map(k => db.delete(k)));
  if (reason) {
    // 3 Verstöße in 10 Minuten = 10 Minuten stumm.
    state.strikes = [...state.strikes.filter(t => now - t < 600_000), now];
    const muted = state.strikes.length >= 3;
    if (muted) { await db.setJSON(`mute/${me}`, { until: now + 600_000 }); state.strikes = []; }
    await db.setJSON(`chat/${me}`, state);
    return `AutoMod: ${reason}${muted ? ' Du bist 10 Minuten stumm.' : ''}`;
  }
  await db.setJSON(`chat/${me}`, state);
  // Diese Einträge holt die Mod im Spiel ab.
  await db.setJSON(`msg/${now}-${id()}`, { from: name, text: softenCaps(text), clan });
  const old = (await keys('msg/')).filter(k => Number(k.slice(4, 17)) < now - 120_000);
  await Promise.all(old.map(k => db.delete(k)));
  return null;
}

// Jede Richtung ist ein eigener Eintrag: friend/a/b heißt "a will mit b befreundet sein".
export async function addFriend(db, me, other) {
  if (!(await db.get(`online/${other}`, { type: 'json' }))) return 'Spieler hat den Mod noch nie benutzt.';
  await db.setJSON(`friend/${me}/${other}`, {});
  return 'Gespeichert.';
}
export async function removeFriend(db, me, other) {
  await db.delete(`friend/${me}/${other}`);
  await db.delete(`friend/${other}/${me}`);
  return 'Entfernt.';
}
