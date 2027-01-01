// Website (Nexo Market) und öffentliche Daten für die Mod. Keine Geheimnisse.
import { farmItems } from './farm.js';
import { allowed, checkCode, clearCookie, makeCookie, readCookie } from './verify.js';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { priceList } from './bot.js';
import { spawnerList } from './spawner.js';
import * as plus from './plus.js';
import { coins } from './order.js';
import { market } from './market.js';
import * as history from './history.js';
import * as twitch from './twitch.js';
import { head } from './heads.js';
import { itemImage } from './items.js';

// Einladung zum Clan-Discord. Eine Railway-Variable DISCORD_INVITE hat Vorrang.
const invite = () => process.env.DISCORD_INVITE || 'https://discord.gg/EewHrmQJQ9';
const link = value => /^https:\/\//.test(value ?? '') ? value : '';
const spawnerPrice = s => [s.buy && `Ankauf ${s.buy}`, s.sell && `Verkauf ${s.sell}`].filter(Boolean).join(' / ') || 'auf Anfrage';

export const publicData = () => ({
  invite: link(invite()),
  twitch: twitch.channels().length ? `https://twitch.tv/${twitch.channels()[0]}` : '',
  tiktok: link(process.env.TIKTOK_URL),
  youtube: link(process.env.YOUTUBE_URL),
  live: twitch.live,
  // Die Mod zeigt Spawner zusammen mit den Marktpreisen.
  plus: { price: coins(plus.plusPrice()) ?? 1_000_000, payTo: plus.payTo() },
  prices: [...spawnerList().map(s => ({ item: `${s.name}-Spawner`, price: spawnerPrice(s) })), ...priceList()]
});

// Nur JSON annehmen, damit fremde Seiten nichts ändern können. Gibt die Eingabe zurück oder antwortet selbst.
async function input(req, res) {
  if (req.method !== 'POST' || req.headers['content-type'] !== 'application/json') return void json(req, res, 405, { error: 'POST' });
  let body = '';
  for await (const chunk of req) if ((body += chunk).length > 500) return void json(req, res, 413, { error: 'Zu groß.' });
  try { return JSON.parse(body) ?? {}; } catch { return void json(req, res, 400, { error: 'Ungültig.' }); }
}

// Admin-Panel: Market+ freischalten und beenden.
async function adminPanel(req, res) {
  const name = readCookie(req.headers.cookie);
  if (!name || !plus.isAdmin(plus.ownerOfName(name))) return json(req, res, 403, { error: 'Nur für Admins.' });
  if (req.method !== 'GET') {
    const change = await input(req, res);
    if (!change) return;
    const player = String(change.name ?? '').trim();
    if (!/^\.?\w{3,16}$/.test(player)) return json(req, res, 400, { error: 'Das ist kein Minecraft-Name.' });
    if (change.action === 'grant') plus.grantPlus(plus.ownerOfName(player), Number(change.months), player);
    else if (change.action === 'revoke') plus.removePlus(String(change.owner ?? plus.ownerOfName(player)));
    else return json(req, res, 400, { error: 'Ungültig.' });
    console.log(`Market+: ${name} ${change.action} ${player}`);
  }
  return json(req, res, 200, { list: plus.plusList() });
}

// Die Mod des Zahlungsempfängers meldet eine Zahlung. Er weist sich mit Name und Mod-Code aus.
async function payment(req, res) {
  const pay = await input(req, res);
  if (!pay) return;
  const name = String(pay.name ?? ''), payer = String(pay.payer ?? ''), id = String(pay.id ?? '').slice(0, 40);
  if (!plus.payTo() || name.toLowerCase() !== plus.payTo().toLowerCase()) return json(req, res, 403, { error: 'Nicht der Empfänger.' });
  const ip = String(req.headers['x-real-ip'] ?? req.headers['x-forwarded-for']?.split(',').pop() ?? req.socket.remoteAddress).trim();
  if (!allowed('pay:' + ip)) return json(req, res, 429, { error: 'Zu viele Versuche.' });
  const ok = await checkCode(name, String(pay.code ?? '').toUpperCase());
  if (ok === null) return json(req, res, 502, { error: 'Der Mod-Server ist gerade nicht erreichbar.' });
  if (!ok) return json(req, res, 401, { error: 'Name oder Code ist falsch.' });
  const result = plus.payment(id, payer, Number(pay.amount));
  return result.error ? json(req, res, 400, result) : json(req, res, 200, result);
}

// Alarme und Portfolio des angemeldeten Spielers.
async function mine(req, res) {
  const name = readCookie(req.headers.cookie);
  if (!name) return json(req, res, 401, { error: 'Bitte anmelden.' });
  const owner = plus.ownerOfName(name), stats = await market();
  // Trends und Schnäppchen gibt es nur mit Market+, sie werden sonst gar nicht verschickt.
  const view = () => ({ alarms: plus.alarmList(owner, stats), portfolio: plus.portfolio(owner, stats), admin: plus.isAdmin(owner),
    plus: plus.isPlus(owner), until: plus.plusUntil(owner), trends: plus.isPlus(owner) ? plus.trends(stats) : null });
  if (req.method === 'GET') return json(req, res, 200, view());
  const change = await input(req, res);
  if (!change) return;
  const item = String(change.item ?? '').slice(0, 60);
  const result = change.action === 'alarm' ? plus.addAlarm(owner, item, String(change.price ?? ''), stats)
    : change.action === 'alarm-remove' ? (plus.removeAlarm(owner, item, stats), {})
    : change.action === 'holding' ? plus.setHolding(owner, item, change.amount, stats)
    : { error: 'Ungültig.' };
  return result.error ? json(req, res, 400, { error: result.error }) : json(req, res, 200, view());
}

const SKULLS = { skeleton_skull: 'skelett', wither_skeleton_skull: 'wither-skelett', zombie_head: 'zombie', creeper_head: 'creeper' };

// Nur diese Dateien werden ausgeliefert.
const FILES = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/logo.webp': ['logo.webp', 'image/webp'],
  '/style.css': ['style.css', 'text/css; charset=utf-8'],
  '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  '/space.js': ['space.js', 'text/javascript; charset=utf-8'],
  '/font.woff2': ['jersey-15-latin-400-normal.woff2', 'font/woff2'],
  '/font-license.txt': ['jersey-15-LICENSE.txt', 'text/plain; charset=utf-8']
};

function send(req, res, status, type, body) {
  const gzip = /gzip/.test(req.headers['accept-encoding'] ?? '') && !type.startsWith('font');
  res.writeHead(status, { 'content-type': type, 'x-content-type-options': 'nosniff', ...(gzip ? { 'content-encoding': 'gzip' } : {}) });
  res.end(gzip ? gzipSync(body) : body);
}
const json = (req, res, status, value) => send(req, res, status, 'application/json; charset=utf-8', JSON.stringify(value));

// Anmelden, abmelden und „wer bin ich“ für die Website.
async function account(req, res, path) {
  if (path === '/api/me') return json(req, res, 200, { name: readCookie(req.headers.cookie) });
  // Nur JSON annehmen, damit fremde Seiten niemanden an- oder abmelden können.
  if (req.method !== 'POST' || req.headers['content-type'] !== 'application/json') return json(req, res, 405, { error: 'POST' });
  if (path === '/api/logout') {
    res.setHeader('set-cookie', clearCookie);
    return json(req, res, 200, { name: null });
  }
  const ip = String(req.headers['x-real-ip'] ?? req.headers['x-forwarded-for']?.split(',').pop() ?? req.socket.remoteAddress).trim();
  if (!allowed(ip)) return json(req, res, 429, { error: 'Zu viele Versuche. Warte eine Minute.' });
  let body = '';
  for await (const chunk of req) if ((body += chunk).length > 500) return json(req, res, 413, { error: 'Zu groß.' });
  let input; try { input = JSON.parse(body); } catch { return json(req, res, 400, { error: 'Ungültig.' }); }
  const name = String(input?.name ?? '').trim();
  const ok = await checkCode(name, String(input?.code ?? '').trim().toUpperCase());
  if (ok === null) return json(req, res, 502, { error: 'Der Mod-Server ist gerade nicht erreichbar.' });
  if (!ok) return json(req, res, 401, { error: 'Name oder Code ist falsch.' });
  res.setHeader('set-cookie', makeCookie(name));
  return json(req, res, 200, { name });
}

const server = createServer(async (req, res) => {
  try {
    const path = req.url.split('?')[0];
    if (['/api/me', '/api/login', '/api/logout'].includes(path)) return await account(req, res, path);
    if (path === '/api/mine') return await mine(req, res);
    if (path === '/api/plus/pay') return await payment(req, res);
    if (path === '/api/admin') return await adminPanel(req, res);
    if (req.method !== 'GET') return json(req, res, 405, { error: 'GET' });
    if (path.startsWith('/head/') || path.startsWith('/item/')) {
      const id = decodeURIComponent(path.slice(6)).replace(/\.png$/, '');
      // Köpfe als Item zeigen dasselbe Gesicht wie die Spawner.
      const skull = SKULLS[id];
      const image = await (path.startsWith('/head/') || skull ? head(skull ?? id) : itemImage(id));
      if (!image) return json(req, res, 404, { error: 'Nicht gefunden' });
      res.writeHead(200, { 'content-type': 'image/png', 'x-content-type-options': 'nosniff', 'cache-control': 'public, max-age=86400' });
      return res.end(image);
    }
    if (path === '/api/legal') return json(req, res, 200, { name: process.env.IMPRINT_NAME ?? '', address: process.env.IMPRINT_ADDRESS ?? '', email: process.env.IMPRINT_EMAIL ?? '' });
    if (path === '/api/public') {
      // Für die Mod: Spawner mit geschätztem Gewinn, auch wenn die Marktdaten gerade fehlen.
      const stats = await market().catch(() => null);
      return json(req, res, 200, { ...publicData(), spawners: plus.spawnerInfo(stats?.items ?? []) });
    }
    if (path === '/api/history') return json(req, res, 200, { points: history.points(new URL(req.url, 'http://x').searchParams.get('item') ?? '') });
    if (path === '/api/market') {
        const stats = await market();
        return json(req, res, 200, { ...stats, farm: farmItems(stats), spawners: plus.spawnerInfo(stats.items), rate: plus.rate(), offer: { price: plus.plusPrice(), payTo: plus.payTo() }, invite: link(invite()) });
      }
    if (!Object.hasOwn(FILES, path)) return json(req, res, 404, { error: 'Nicht gefunden' });
    const [file, type] = FILES[path];
    send(req, res, 200, type, await readFile(new URL(`./web/${file}`, import.meta.url)));
  } catch (e) {
    console.error(e.message);
    json(req, res, 502, { error: 'Daten gerade nicht erreichbar.' });
  }
});

export const startApi = port => {
  history.collect(market);
  return server.listen(port);
};
