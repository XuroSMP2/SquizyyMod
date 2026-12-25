import { getStore } from '@netlify/blobs';
import { createHash, timingSafeEqual } from 'node:crypto';
import { softenCaps } from '../lib/automod.mjs';
import { clanOf, sendChat, addFriend, removeFriend } from '../lib/social.mjs';

// Gegen Code-Raten: höchstens 60 Anfragen pro Minute und IP (der Chat fragt alle 15 Sekunden).
export const config = { path: '/profile', rateLimit: { windowLimit: 60, windowSize: 60, aggregateBy: ['ip', 'domain'] } };
const hash = s => createHash('sha256').update(String(s)).digest();
const reply = (o, status = 200) => Response.json(o, { status });

export default async req => {
  if (req.method !== 'POST') return reply({ error: 'POST' }, 405);
  let m; try { m = JSON.parse((await req.text()).slice(0, 2000)); } catch { return reply({ error: 'json' }, 400); }
  const db = getStore({ name: 'squizyy', consistency: 'strong' });
  const get = key => db.get(key, { type: 'json' });
  const keys = async prefix => (await db.list({ prefix })).blobs.map(b => b.key);
  const me = String(m?.name ?? '').trim().toLowerCase();
  const code = String(m?.code ?? '').trim().toUpperCase();
  const entry = /^\w{1,16}$/.test(me) ? await get(`code/${me}`) : null;
  if (!entry || !timingSafeEqual(hash(code), hash(entry.code))) return reply({ error: 'Name oder Code ist falsch.' }, 401);

  if (m.action === 'chat') return reply({ info: await sendChat(db, entry.name, m.ch, m.text) });
  const other = String(m.other ?? '').trim().toLowerCase();
  if (m.action === 'add' || m.action === 'remove') {
    if (!/^\w{1,16}$/.test(other) || other === me) return reply({ info: 'Ungültiger Name.' });
    return reply({ info: await (m.action === 'add' ? addFriend : removeFriend)(db, me, other) });
  }

  // Ab hier nur Daten, die dieser Spieler auch im Spiel sehen darf.
  const now = Date.now();
  // Wer die Seite offen hat, gilt auch für Freunde im Spiel als online.
  await db.setJSON(`online/${me}`, { at: now });
  const seen = async n => (await get(`online/${n}`))?.at ?? 0;
  const ranks = Object.fromEntries(Object.entries((await get('ranks')) ?? {}).map(([n, r]) => [n.toLowerCase(), r]));
  const all = await keys('friend/');
  const mine = all.filter(k => k.split('/')[1] === me).map(k => k.split('/')[2]);
  const asking = all.filter(k => k.split('/')[2] === me).map(k => k.split('/')[1]);
  const friends = await Promise.all(mine.filter(f => asking.includes(f))
    .map(async f => ({ name: f, online: now - await seen(f) < 90_000 })));
  const mute = await get(`mute/${me}`);
  const clan = (await clanOf(me)) ?? null;

  // Nur Neues seit der letzten Abfrage, beim ersten Mal die letzten 100 Einträge.
  const since = Math.max(Number(m.since) - 2000 || 0, now - 86_400_000);
  const ids = (await keys('log/')).filter(k => Number(k.slice(4, 17)) > since).sort().slice(-100);
  const messages = (await Promise.all(ids.map(async id => ({ id, ...await get(id) }))))
    .filter(x => x.from && !x.blocked && (!x.clan || x.clan === clan))
    .map(x => ({ id: x.id, at: x.at, from: x.from, text: softenCaps(x.text), clan: x.clan, rank: ranks[x.from.toLowerCase()] ?? null }));

  return reply({
    now, name: entry.name, rank: ranks[me] ?? null, clan, friends, messages,
    requests: asking.filter(f => !mine.includes(f)), sent: mine.filter(f => !asking.includes(f)),
    mutedUntil: mute && mute.until > now ? mute.until : null
  });
};
