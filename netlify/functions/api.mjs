import { getStore } from '@netlify/blobs';
import { randomBytes } from 'node:crypto';
import { clanOf, sendChat, addFriend, removeFriend } from '../lib/social.mjs';

export const config = { path: '/api', rateLimit: { windowLimit: 90, windowSize: 60, aggregateBy: ['ip', 'domain'] } };
const reply = (o, status = 200) => Response.json(o, { status });
const random = () => randomBytes(20).toString('hex');

export default async req => {
  if (req.method !== 'POST') return reply({ error: 'POST' }, 405);
  let m; try { m = JSON.parse((await req.text()).slice(0, 2000)); } catch { return reply({ error: 'json' }, 400); }
  const db = getStore({ name: 'squizyy', consistency: 'strong' });
  const get = key => db.get(key, { type: 'json' });
  const keys = async prefix => (await db.list({ prefix })).blobs.map(b => b.key);
  const now = Date.now();

  if (m.t === 'hello') {
    const nonce = random();
    await db.setJSON(`nonce/${nonce}`, { until: now + 60_000 });
    return reply({ nonce });
  }
  if (m.t === 'auth') {
    if (!/^\w{1,16}$/.test(m.name) || !/^[0-9a-f]{40}$/.test(m.nonce)) return reply({ error: 'input' }, 400);
    const n = await get(`nonce/${m.nonce}`);
    if (!n || n.until < now) return reply({ error: 'nonce' }, 401);
    await db.delete(`nonce/${m.nonce}`);
    const r = await fetch(`https://sessionserver.mojang.com/session/minecraft/hasJoined?username=${m.name}&serverId=${m.nonce}`);
    if (r.status !== 200) return reply({ error: 'mojang' }, 401);
    const token = random();
    await db.setJSON(`session/${token}`, { name: (await r.json()).name, until: now + 86_400_000 });
    return reply({ token, now });
  }

  if (!/^[0-9a-f]{40}$/.test(m.token)) return reply({ error: 'token' }, 401);
  const session = await get(`session/${m.token}`);
  if (!session || session.until < now) return reply({ error: 'token' }, 401);
  const name = session.name, me = name.toLowerCase();
  const other = String(m.name ?? '').toLowerCase();
  const valid = /^\w{1,16}$/.test(other) && other !== me;

  // Login-Code für die Profil-Seite, nur für den per Mojang bestätigten Spieler selbst.
  if (m.t === 'code') {
    let entry = m.renew === '1' ? null : await get(`code/${me}`);
    if (!entry) {
      // 8 Zeichen ohne leicht verwechselbare (0/O, 1/I).
      entry = { code: [...randomBytes(8)].map(b => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join(''), name };
      await db.setJSON(`code/${me}`, entry);
    }
    return reply({ code: entry.code });
  }

  if (m.t === 'chat') {
    const info = await sendChat(db, name, m.ch, m.text);
    return reply(info ? { info } : {});
  }
  if (m.t === 'add' && valid) return reply({ info: await addFriend(db, me, other) });
  if (m.t === 'remove' && valid) return reply({ info: await removeFriend(db, me, other) });

  // poll
  await db.setJSON(`online/${me}`, { at: now });
  const myClan = await clanOf(me);
  const since = Math.max(Number(m.since) || now, now - 120_000) - 2000;
  const fresh = (await keys('msg/')).filter(k => Number(k.slice(4, 17)) > since).sort();
  const messages = (await Promise.all(fresh.map(async id => ({ id, ...await get(id) }))))
    .filter(x => x.text && (!x.clan || x.clan === myClan));
  const all = await keys('friend/');
  const mine = all.filter(k => k.split('/')[1] === me).map(k => k.split('/')[2]);
  const asking = all.filter(k => k.split('/')[2] === me).map(k => k.split('/')[1]);
  const friends = await Promise.all(mine.filter(f => asking.includes(f)).map(async f =>
    ({ n: f, online: now - ((await get(`online/${f}`))?.at ?? 0) < 90_000 })));
  return reply({ now, messages, friends, requests: asking.filter(f => !mine.includes(f)) });
};
