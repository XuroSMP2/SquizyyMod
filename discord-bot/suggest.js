// Preisvorschläge: Ändert sich der Marktwert der Drops, ändern sich Ankauf und Verkauf im gleichen Verhältnis.
// Übernommen wird nur per Knopf durch das Team.
import { data, save } from './store.js';
import { market } from './market.js';
import { button, embed } from './setup.js';

// Durchschnittliche Drops pro Mob ohne Looting.
const DROPS = {
  skelett: { bone: 1, arrow: 1 }, 'wither-skelett': { bone: 1, coal: 0.33 }, skelettpferd: { bone: 1 }, zombie: { rotten_flesh: 1 },
  ertrunkener: { rotten_flesh: 1, copper_ingot: 0.11 },
  creeper: { gunpowder: 1 }, spinne: { string: 1, spider_eye: 0.33 }, blaze: { blaze_rod: 0.5 }, 'böe': { breeze_rod: 1.5 },
  schleim: { slime_ball: 1 }, shulker: { shulker_shell: 0.5 }, eisengolem: { iron_ingot: 4 }, kuh: { leather: 1, beef: 2 },
  schwein: { porkchop: 2 }, schaf: { white_wool: 1, mutton: 1.5 },
  diener: { totem_of_undying: 1 }, 'plünderer': { arrow: 1 },
  hexe: { glowstone_dust: 0.19, redstone: 0.19, sugar: 0.19, gunpowder: 0.19, spider_eye: 0.19, glass_bottle: 0.19, stick: 0.38 }
};

export function dropValue(id, items) {
  if (!DROPS[id]) return null;
  let sum = 0;
  for (const [item, amount] of Object.entries(DROPS[id])) {
    const price = items.find(i => i.item === item)?.price;
    if (!(price > 0)) return null;
    sum += price * amount;
  }
  return sum;
}

/** "10.5m" mal Faktor, auf zwei Nachkommastellen. Freitext bleibt unverändert. */
export function scale(price, factor) {
  const m = /^(\d+(?:[.,]\d+)?)\s*([kmb]?)$/i.exec(price ?? '');
  if (!m) return price;
  const value = Math.round(Number(m[1].replace(',', '.')) * factor * 100) / 100;
  return value > 0 ? `${value}${m[2].toLowerCase()}` : price;
}

const amount = price => parseFloat(String(price).replace(',', '.'));

/** Alle Spawner, deren Vorschlag um mindestens `min` vom aktuellen Preis abweicht. */
export function suggestions(items, min = 0.05) {
  const out = [];
  let changed = false;
  for (const [id, s] of Object.entries(data.spawners)) {
    const value = dropValue(id, items);
    if (value === null) continue;
    // Vergleichswert: Marktlage zu dem Zeitpunkt, an dem der Preis gesetzt wurde.
    if (!s.ref) { s.ref = value; changed = true; continue; }
    const buy = scale(s.buy, value / s.ref), sell = scale(s.sell, value / s.ref);
    const moved = [[s.buy, buy], [s.sell, sell]].some(([a, b]) => a !== b && Math.abs(amount(b) / amount(a) - 1) >= min - 1e-9);
    if (moved) out.push({ id, name: s.name, buy, sell, ref: value, percent: Math.round((value / s.ref - 1) * 100) });
  }
  if (changed) save();
  return out;
}

export const commandLines = list => list.map(s =>
  `/spawner setzen spawner:${s.name}${s.buy ? ` kaufen:${s.buy}` : ''}${s.sell ? ` verkaufen:${s.sell}` : ''}`).join('\n');

export function suggestionMessage(list) {
  const changes = list.map(s => `${s.name}: Drops ${s.percent > 0 ? '+' : ''}${s.percent} %`).join('\n');
  return { embeds: [embed('📈 Preisvorschlag', `${changes}\n\`\`\`\n${commandLines(list)}\n\`\`\``)],
    components: [button('vorschlag', 'Vorschlag übernehmen')] };
}

export async function newSuggestion() {
  const list = suggestions((await market()).items);
  data.pending = list;
  save();
  return list;
}

export function applySuggestion() {
  const list = (data.pending ?? []).filter(p => data.spawners[p.id]);
  for (const p of list) Object.assign(data.spawners[p.id], { buy: p.buy, sell: p.sell, ref: p.ref });
  data.pending = [];
  save();
  return list.length;
}

// Stündlich: meldet sich im Team-Kanal, aber nur, wenn sich der Vorschlag geändert hat.
export async function postSuggestion(guild) {
  const list = await newSuggestion();
  const text = commandLines(list);
  if (text === data.lastSuggestion) return;
  const channel = guild.channels.cache.get(data.channels.suggestions);
  if (!channel) return;
  if (list.length) await channel.send(suggestionMessage(list));
  data.lastSuggestion = text;
  save();
}
