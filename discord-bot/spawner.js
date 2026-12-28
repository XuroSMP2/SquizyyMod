// Spawner-Ankauf und -Verkauf: Preise setzen und die Tafel im Kanal aktuell halten.
import { market } from './market.js';
import { spawnerInfo } from './plus.js';
import { ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import { data, save } from './store.js';
import { CLAN, embed } from './setup.js';
import { short } from './order.js';
import { headEmojis } from './heads.js';

// Alle Spawner, die es auf dem Server gibt.
export const KNOWN = ['Skelett', 'Wither-Skelett', 'Zombie', 'Ertrunkener', 'Creeper', 'Spinne', 'Blaze', 'Böe',
  'Hexe', 'Diener', 'Plünderer', 'Schleim', 'Shulker', 'Eisengolem', 'Kuh', 'Schwein', 'Schaf', 'Skelettpferd'];
export const spawnerList = () => Object.values(data.spawners);

/** Ändert nur die angegebenen Preise, "-" löscht einen. Liefert einen Fehlertext oder null. */
export function setSpawner(name, buy, sell) {
  const title = name.trim(), id = title.toLowerCase();
  if (!title) return 'Welcher Spawner?';
  if (!buy && !sell) return 'Gib mindestens einen Preis an (kaufen oder verkaufen).';
  if (!data.spawners[id] && spawnerList().length >= 25) return 'Mehr als 25 Spawner passen nicht auf die Tafel.';
  const entry = data.spawners[id] ?? { name: title, buy: '', sell: '' };
  if (buy) entry.buy = buy.trim() === '-' ? '' : buy.trim();
  if (sell) entry.sell = sell.trim() === '-' ? '' : sell.trim();
  // Neuer Preis, neuer Vergleichswert für die Vorschläge.
  delete entry.ref;
  data.spawners[id] = entry;
  save();
  return null;
}

// Was ein Spawner in Gems kostet (in Tausend). Die Geld-Preise stehen im selben Verhältnis zueinander.
const GEMS = [['Shulker', 120], ['Eisengolem', 100], ['Diener', 90], ['Hexe', 90], ['Böe', 86], ['Plünderer', 75], ['Wither-Skelett', 70],
  ['Creeper', 70], ['Ertrunkener', 69], ['Schleim', 60], ['Kuh', 60], ['Skelettpferd', 60], ['Skelett', 55], ['Blaze', 55],
  ['Spinne', 50], ['Schwein', 50], ['Zombie', 50], ['Schaf', 50]];
// Der teuerste Spawner kostet beim Clan 5m, angekauft wird für 80 % des Verkaufspreises.
const PER_GEM = 5_000_000 / 120, BUY_SHARE = 0.8;

export function seedSpawners() {
  if (data.priceVersion >= 5) return;
  // Den Piglin-Spawner handelt der Clan nicht.
  delete data.spawners.piglin;
  delete data.spawners['zombifizierter piglin'];
  for (const [name, gems] of GEMS) {
    const sell = gems * PER_GEM;
    data.spawners[name.toLowerCase()] = { name, buy: short(sell * BUY_SHARE), sell: short(sell) };
  }
  Object.assign(data, { priceVersion: 5, pending: [], lastSuggestion: '' });
  save();
}

// Skelli-Inflation ab 1.1.2027, 0 Uhr deutscher Zeit: Verkauf 5,5m, Ankauf wie immer 80 % davon.
const INFLATION = Date.parse('2027-01-01T00:00:00+01:00');

/** Setzt den neuen Preis genau einmal. true, wenn sich gerade etwas geändert hat. */
export function applyInflation(now = Date.now()) {
  const spawner = data.spawners.skelett;
  if (data.inflation || now < INFLATION || !spawner) return false;
  Object.assign(spawner, { buy: short(5_500_000 * BUY_SHARE), sell: short(5_500_000) });
  data.inflation = true;
  save();
  return true;
}

export function removeSpawner(name) {
  const id = name.trim().toLowerCase();
  if (!data.spawners[id]) return 'Diesen Spawner gibt es nicht auf der Tafel.';
  delete data.spawners[id];
  save();
  return null;
}

export function boardMessage(emojis = {}, profit = {}) {
  const text = spawnerList().map(s => [`${emojis[s.name.toLowerCase()] ? `${emojis[s.name.toLowerCase()]} ` : ''}**${s.name}**`, s.buy && `Wir kaufen: **${s.buy}**`, s.sell && `Wir verkaufen: **${s.sell}**`, !s.buy && !s.sell && 'Preis auf Anfrage', profit[s.name.toLowerCase()] && `Gewinn ca. ${profit[s.name.toLowerCase()]} pro Stunde`]
    .filter(Boolean).join('\n')).join('\n\n') || 'Noch keine Preise eingetragen.';
  const title = `${CLAN.toUpperCase()} CLAN · SPAWNER AN- UND VERKAUF`;
  const card = embed(title, text).setFooter({ text: title }).setTimestamp();
  if (/^https:\/\//.test(process.env.SPAWNER_BANNER ?? '')) card.setImage(process.env.SPAWNER_BANNER);
  const ticket = (key, label) => new ButtonBuilder().setCustomId(`ticket:${key}`).setLabel(label).setStyle(ButtonStyle.Danger);
  return { embeds: [card], components: [new ActionRowBuilder().addComponents(ticket('spawnerverkauf', 'Spawner verkaufen'), ticket('spawnerkauf', 'Spawner kaufen'))] };
}

export async function updateSpawnerBoard(guild, fresh = false) {
  const channel = guild.channels.cache.get(data.channels.spawner);
  if (!channel) return false;
  // Ohne Marktdaten bleibt die Tafel bei den Preisen.
  const stats = await Promise.race([market().catch(() => null), new Promise(done => setTimeout(done, 3000, null).unref())]);
  const profit = Object.fromEntries((stats ? spawnerInfo(stats.items) : []).filter(s => s.perHour !== null).map(s => [s.id, '$' + short(s.perHour)]));
  const board = boardMessage(await headEmojis(guild, Object.keys(data.spawners)), profit);
  const old = data.spawnerBoard && await channel.messages.fetch(data.spawnerBoard).catch(() => null);
  if (old && !fresh) await old.edit(board);
  else {
    data.spawnerBoard = (await channel.send(board)).id;
    save();
    await old?.delete().catch(e => console.warn(`Alte Spawner-Tafel: ${e.message}`));
  }
  return true;
}
