// Farm-Ankauf: Erträge aus automatischen Farmen, die pro Stunde riesige Mengen liefern. Die Tafel aktualisiert sich selbst.
import { data, save } from './store.js';
import { embed } from './setup.js';
import { market } from './market.js';

// Nur was sich vollautomatisch in großen Mengen farmen lässt. Abgebautes (z. B. Lapis) gehört nicht dazu.
const FARM = new Set(['sugar_cane', 'cactus', 'bamboo', 'kelp', 'melon_slice', 'pumpkin', 'wheat', 'carrot', 'potato', 'sweet_berries',
  'nether_wart', 'iron_ingot', 'gold_ingot', 'copper_ingot', 'slime_ball', 'gunpowder', 'bone', 'arrow', 'string', 'rotten_flesh',
  'blaze_rod', 'breeze_rod', 'ender_pearl', 'honeycomb', 'egg', 'cooked_chicken', 'cooked_beef', 'cooked_porkchop', 'leather', 'ink_sac',
  'redstone', 'glowstone_dust', 'cobblestone']);

export const percent = () => data.farmPercent ?? 80;
const money = n => '$' + Math.round(n).toLocaleString('de-DE');
const title = item => item.split('_').map(w => w[0].toUpperCase() + w.slice(1)).join(' ');

/** Alle Farm-Items mit Serverpreis, die aktuelle Meta zuerst, danach die wertvollsten. */
export function farmItems({ items = [], meta } = {}) {
  const boost = new Map((meta?.items ?? []).map(m => [m.item, m]));
  return items.filter(i => FARM.has(i.item) && i.price > 0)
    .map(i => ({ item: i.item, price: boost.get(i.item)?.price ?? i.price, mult: boost.get(i.item)?.mult ?? null }))
    .sort((a, b) => Boolean(b.mult) - Boolean(a.mult) || b.price - a.price);
}

export function farmText(stats, share = percent()) {
  const list = farmItems(stats);
  if (!list.length) return 'Gerade gibt es keine Preise. Sobald der Server welche hat, stehen sie hier.';
  const pays = f => money(f.price * share / 100 * 1000);
  const hot = list.filter(f => f.mult).map(f => `🔥 **${title(f.item)}** (×${f.mult.toLocaleString('de-DE')}): **${pays(f)}**`);
  const rest = list.filter(f => !f.mult).map(f => `${title(f.item)}: ${pays(f)}`);
  const next = stats.meta?.next ? `\nNächste Meta <t:${Math.floor(stats.meta.next / 1000)}:R>` : '';
  return 'Wir kaufen die Erträge eurer automatischen Farmen. Preise je **1.000 Stück**.\n\n'
    + (hot.length ? `**Aktuelle Meta**\n${hot.join('\n')}${next}\n\n` : '')
    + `**Weitere Farm-Items**\n${rest.join('\n')}\n\nZum Verkaufen unten ein Ticket öffnen.`;
}

export async function updateFarmBoard(guild) {
  const channel = guild.channels.cache.get(data.channels.berry);
  if (!channel) return;
  const text = farmText(await market());
  const old = data.farmBoard?.channel === channel.id && await channel.messages.fetch(data.farmBoard.message).catch(() => null);
  if (old && data.farmBoard.text === text) return;
  const card = { embeds: [embed('🌾 Farm-Ankauf', text)] };
  const message = old ? await old.edit(card) : await channel.send(card);
  data.farmBoard = { channel: channel.id, message: message.id, text };
  save();
}
