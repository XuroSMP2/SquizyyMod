// Website (Nexo Market) und öffentliche Daten für die Mod. Keine Geheimnisse.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { priceList } from './bot.js';
import { spawnerList } from './spawner.js';
import { market } from './market.js';
import * as twitch from './twitch.js';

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
  prices: [...spawnerList().map(s => ({ item: `${s.name}-Spawner`, price: spawnerPrice(s) })), ...priceList()]
});

// Nur diese Dateien werden ausgeliefert.
const FILES = {
  '/': ['index.html', 'text/html; charset=utf-8'],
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

export const startApi = port => createServer(async (req, res) => {
  try {
    const path = req.url.split('?')[0];
    if (req.method !== 'GET') return json(req, res, 405, { error: 'GET' });
    if (path === '/api/public') return json(req, res, 200, publicData());
    if (path === '/api/market') return json(req, res, 200, { ...await market(), spawners: spawnerList(), invite: link(invite()) });
    if (!Object.hasOwn(FILES, path)) return json(req, res, 404, { error: 'Nicht gefunden' });
    const [file, type] = FILES[path];
    send(req, res, 200, type, await readFile(new URL(`./web/${file}`, import.meta.url)));
  } catch (e) {
    console.error(e.message);
    json(req, res, 502, { error: 'Daten gerade nicht erreichbar.' });
  }
}).listen(port);
