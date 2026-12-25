// Öffentliche Daten für die Mod: Links, Live-Status, Preise. Keine Geheimnisse.
import { createServer } from 'node:http';
import { priceList } from './bot.js';
import * as twitch from './twitch.js';
import { channels } from './twitch.js';

const link = value => /^https:\/\//.test(value ?? '') ? value : '';

export const publicData = () => ({
  invite: link(process.env.DISCORD_INVITE),
  twitch: channels().length ? `https://twitch.tv/${channels()[0]}` : '',
  tiktok: link(process.env.TIKTOK_URL),
  youtube: link(process.env.YOUTUBE_URL),
  live: twitch.live,
  prices: priceList()
});

export const startApi = port => createServer((req, res) => {
  const found = req.method === 'GET' && req.url === '/api/public';
  res.writeHead(found || req.url === '/' ? 200 : 404, { 'content-type': 'application/json; charset=utf-8' });
  res.end(found ? JSON.stringify(publicData()) : '{"ok":true}');
}).listen(port);
