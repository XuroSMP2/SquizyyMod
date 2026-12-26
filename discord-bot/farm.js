// Farm-Ankauf: Tafel mit den Items der aktuellen Server-Meta, aktualisiert sich selbst.
import { data, save } from './store.js';
import { embed } from './setup.js';
import { market } from './market.js';

export const percent = () => data.farmPercent ?? 80;
const money = n => '$' + n.toLocaleString('de-DE', { maximumFractionDigits: 2 });
const title = item => item.split('_').map(w => w[0].toUpperCase() + w.slice(1)).join(' ');

export function farmText(meta, share = percent()) {
  if (!meta?.items.length) return 'Gerade gibt es keine Meta. Sobald der Server eine hat, steht sie hier.';
  const rows = meta.items.map(m => `**${title(m.item)}** (×${m.mult.toLocaleString('de-DE')})\nWir kaufen für **${money(m.price * share / 100)}** pro Stück, Serverpreis ${money(m.price)}`);
  const next = meta.next ? `\n\nNächste Meta <t:${Math.floor(meta.next / 1000)}:R>` : '';
  return rows.join('\n\n') + next + '\n\nZum Verkaufen unten ein Ticket öffnen.';
}

export async function updateFarmBoard(guild) {
  const channel = guild.channels.cache.get(data.channels.berry);
  if (!channel) return;
  const { meta } = await market();
  const text = farmText(meta);
  const old = data.farmBoard?.channel === channel.id && await channel.messages.fetch(data.farmBoard.message).catch(() => null);
  if (old && data.farmBoard.text === text) return;
  const card = { embeds: [embed('🌾 Farm-Ankauf: aktuelle Meta', text)] };
  const message = old ? await old.edit(card) : await channel.send(card);
  data.farmBoard = { channel: channel.id, message: message.id, text };
  save();
}
