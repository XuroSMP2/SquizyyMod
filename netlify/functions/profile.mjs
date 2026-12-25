import { getStore } from '@netlify/blobs';
import { createHash, timingSafeEqual } from 'node:crypto';

// Gegen Code-Raten: höchstens 20 Anfragen pro Minute und IP.
export const config = { path: '/profile', rateLimit: { windowLimit: 20, windowSize: 60, aggregateBy: ['ip', 'domain'] } };
const hash = s => createHash('sha256').update(String(s)).digest();
const reply = (o, status = 200) => Response.json(o, { status });

export default async req => {
  if (req.method !== 'POST') return reply({ error: 'POST' }, 405);
  let m; try { m = JSON.parse((await req.text()).slice(0, 500)); } catch { return reply({ error: 'json' }, 400); }
  const db = getStore({ name: 'squizyy', consistency: 'strong' });
  const get = key => db.get(key, { type: 'json' });
  const keys = async prefix => (await db.list({ prefix })).blobs.map(b => b.key);
  const me = String(m?.name ?? '').trim().toLowerCase();
  const code = String(m?.code ?? '').trim().toUpperCase();
  const entry = /^\w{1,16}$/.test(me) ? await get(`code/${me}`) : null;
  if (!entry || !timingSafeEqual(hash(code), hash(entry.code))) return reply({ error: 'Name oder Code ist falsch.' }, 401);

  // Ab hier nur Daten, die diesen Spieler selbst betreffen.
  const now = Date.now();
  const seen = async n => (await get(`online/${n}`))?.at ?? 0;
  const rank = Object.entries((await get('ranks')) ?? {}).find(([n]) => n.toLowerCase() === me)?.[1] ?? null;
  const all = await keys('friend/');
  const mine = all.filter(k => k.split('/')[1] === me).map(k => k.split('/')[2]);
  const asking = all.filter(k => k.split('/')[2] === me).map(k => k.split('/')[1]);
  const friends = await Promise.all(mine.filter(f => asking.includes(f))
    .map(async f => ({ name: f, online: now - await seen(f) < 30_000 })));
  const mute = await get(`mute/${me}`);
  const recent = (await keys('log/')).filter(k => Number(k.slice(4, 17)) > now - 86_400_000).sort().reverse().slice(0, 500);
  const messages = (await Promise.all(recent.map(get)))
    .filter(x => x?.from.toLowerCase() === me)
    .map(({ at, text, clan, blocked }) => ({ at, text, clan, blocked }));
  const lastSeen = await seen(me);
  return reply({
    name: entry.name, rank, online: now - lastSeen < 30_000, lastSeen, friends, messages,
    requests: asking.filter(f => !mine.includes(f)), mutedUntil: mute && mute.until > now ? mute.until : null
  });
};
