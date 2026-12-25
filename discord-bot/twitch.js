// Fragt Twitch jede Minute, wer live ist, und meldet jeden Stream genau einmal.
import { data, save } from './store.js';
import { embed } from './setup.js';
import { findRole } from './ranks.js';

export const channels = () => (process.env.TWITCH_CHANNELS || '').split(',').map(s => s.trim().toLowerCase()).filter(s => /^\w{2,25}$/.test(s));
export let live = [];
let token = null, expires = 0;

async function streams(logins) {
  const { TWITCH_CLIENT_ID: id, TWITCH_CLIENT_SECRET: secret } = process.env;
  if (Date.now() > expires) {
    const r = await fetch('https://id.twitch.tv/oauth2/token', { method: 'POST',
      body: new URLSearchParams({ client_id: id, client_secret: secret, grant_type: 'client_credentials' }) });
    if (!r.ok) throw new Error(`Twitch-Anmeldung fehlgeschlagen (${r.status})`);
    const t = await r.json();
    token = t.access_token;
    expires = Date.now() + (t.expires_in - 60) * 1000;
  }
  const r = await fetch('https://api.twitch.tv/helix/streams?' + logins.map(l => `user_login=${l}`).join('&'),
    { headers: { 'Client-Id': id, Authorization: `Bearer ${token}` } });
  if (r.status === 401) expires = 0;
  if (!r.ok) throw new Error(`Twitch antwortet mit ${r.status}`);
  return (await r.json()).data;
}

export async function checkTwitch(guild) {
  const logins = channels();
  if (!logins.length || !process.env.TWITCH_CLIENT_ID || !process.env.TWITCH_CLIENT_SECRET) return;
  const now = await streams(logins);
  live = now.map(s => ({ name: s.user_name, title: s.title, url: `https://twitch.tv/${s.user_login}` }));
  const channel = guild.channels.cache.get(data.channels.twitch);
  if (!channel) return;
  const ping = findRole(guild, 'live');
  for (const s of now) {
    if (data.announced[s.user_login] === s.id) continue;
    await channel.send({
      content: `${ping ? `<@&${ping.id}> ` : ''}**${s.user_name}** ist jetzt live!`,
      allowedMentions: { roles: ping ? [ping.id] : [] },
      embeds: [embed(s.title || 'Live auf Twitch', `${s.game_name || ''}\nhttps://twitch.tv/${s.user_login}`)
        .setURL(`https://twitch.tv/${s.user_login}`).setImage(s.thumbnail_url.replace('{width}', '640').replace('{height}', '360') + `?t=${Date.now()}`)]
    });
    data.announced[s.user_login] = s.id;
    save();
  }
}
