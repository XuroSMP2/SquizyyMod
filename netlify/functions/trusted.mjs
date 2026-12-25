import { getStore } from '@netlify/blobs';
import { createHash, timingSafeEqual } from 'node:crypto';

// Gegen Passwort-Raten: höchstens 20 Anfragen pro Minute und IP.
export const config = { path: '/trusted', rateLimit: { windowLimit: 20, windowSize: 60, aggregateBy: ['ip', 'domain'] } };
const hash = s => createHash('sha256').update(String(s)).digest();

export default async req => {
  const db = getStore({ name: 'squizyy', consistency: 'strong' });
  const RANKS = ['trusted', 'vip', 'mod', 'admin', 'owner', 'media'];
  let ranks = await db.get('ranks', { type: 'json' });
  // Alte TRUSTED-Liste übernehmen.
  ranks ??= Object.fromEntries(((await db.get('trusted', { type: 'json' })) ?? []).map(n => [n, 'trusted']));
  if (req.method === 'GET') return Response.json(ranks, { headers: { 'Netlify-CDN-Cache-Control': 'public, max-age=600' } });
  if (req.method !== 'POST') return new Response('', { status: 405 });

  let m; try { m = await req.json(); } catch { return new Response('', { status: 400 }); }
  const { ADMIN_KEY, MOD_KEY } = process.env;
  if (!ADMIN_KEY) return Response.json({ error: 'ADMIN_KEY ist in Netlify noch nicht gesetzt.' }, { status: 500 });
  const is = key => Boolean(key) && timingSafeEqual(hash(m.key), hash(key));
  const role = is(ADMIN_KEY) ? 'admin' : is(MOD_KEY) ? 'mod' : null;
  if (!role) return Response.json({ error: 'Falsches Passwort.' }, { status: 401 });

  if (m.action === 'overview') {
    const now = Date.now();
    const keys = async prefix => (await db.list({ prefix })).blobs.map(b => b.key);
    const read = async list => (await Promise.all(list.map(async k =>
      ({ key: k.slice(k.indexOf('/') + 1), ...await db.get(k, { type: 'json' }) }))));
    const online = (await read(await keys('online/'))).map(o => ({ name: o.key, at: o.at })).sort((a, b) => b.at - a.at);
    const mutes = (await read(await keys('mute/'))).filter(x => x.until > now).map(x => ({ name: x.key, until: x.until }));
    const recent = (await keys('log/')).filter(k => Number(k.slice(4, 17)) > now - 86_400_000).sort().reverse().slice(0, 200);
    const log = (await read(recent)).filter(x => x.from);
    const words = (await db.get('badwords', { type: 'json' })) ?? [];
    return Response.json({ role, now, ranks, online, mutes, words, log });
  }

  if (['mute', 'unmute', 'addword', 'delword'].includes(m.action)) {
    const value = String(m.name ?? '').trim().toLowerCase();
    if (!/^\.?[\wäöüß]{2,30}$/.test(value)) return Response.json({ error: 'Ungültige Eingabe.' }, { status: 400 });
    let msg;
    if (m.action === 'mute') {
      const minutes = Math.min(Math.max(Number(m.minutes) || 60, 1), 525600);
      await db.setJSON(`mute/${value}`, { until: Date.now() + minutes * 60_000 });
      msg = `${value} ist ${minutes} Min. stumm.`;
    } else if (m.action === 'unmute') {
      await db.delete(`mute/${value}`);
      msg = `${value} darf wieder schreiben.`;
    } else {
      let words = ((await db.get('badwords', { type: 'json' })) ?? []).filter(w => w !== value);
      if (m.action === 'addword') words.push(value);
      await db.setJSON('badwords', words);
      msg = 'Eigene Wörter: ' + (words.join(', ') || 'keine');
    }
    return Response.json({ ranks, msg });
  }

  if (m.action === 'add' || m.action === 'remove') {
    if (role !== 'admin') return Response.json({ error: 'Nur der Admin darf Ränge ändern.' }, { status: 403 });
    const name = String(m.name ?? '').trim();
    if (!/^\.?\w{1,16}$/.test(name)) return Response.json({ error: 'Ungültiger Name.' }, { status: 400 });
    ranks = Object.fromEntries(Object.entries(ranks).filter(([n]) => n.toLowerCase() !== name.toLowerCase()));
    if (m.action === 'add') {
      if (!RANKS.includes(m.rank)) return Response.json({ error: 'Unbekannter Rang.' }, { status: 400 });
      ranks[name] = m.rank;
    }
    await db.setJSON('ranks', ranks);
  }
  return Response.json({ ranks });
};
