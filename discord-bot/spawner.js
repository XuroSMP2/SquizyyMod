// Spawner-Ankauf und -Verkauf: Preise setzen und die Tafel im Kanal aktuell halten.
import { ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import { data, save } from './store.js';
import { CLAN, embed } from './setup.js';

export const KNOWN = ['Skelett', 'Creeper', 'Eisengolem', 'Spinne', 'Blaze', 'Kuh', 'Piglin', 'Zombie', 'Zombie-Piglin', 'Schwein', 'Schaf', 'Huhn', 'Enderman', 'Höhlenspinne'];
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

// Startpreise, nur beim allerersten Start und ohne vorhandene Einträge.
const START = [['Skelett', '30m', '35m'], ['Creeper', '18m', ''], ['Eisengolem', '18m', '26m'], ['Spinne', '8m', ''],
  ['Blaze', '10m', '14.3m'], ['Kuh', '10.5m', '12m'], ['Piglin', '8m', '9.2m']];
export function seedSpawners() {
  if (data.seeded) return;
  if (!spawnerList().length) for (const [name, buy, sell] of START) data.spawners[name.toLowerCase()] = { name, buy, sell };
  data.seeded = true;
  save();
}

export function removeSpawner(name) {
  const id = name.trim().toLowerCase();
  if (!data.spawners[id]) return 'Diesen Spawner gibt es nicht auf der Tafel.';
  delete data.spawners[id];
  save();
  return null;
}

export function boardMessage() {
  const text = spawnerList().map(s => [`**${s.name}**`, s.buy && `Wir kaufen: **${s.buy}**`, s.sell && `Wir verkaufen: **${s.sell}**`]
    .filter(Boolean).join('\n')).join('\n\n') || 'Noch keine Preise eingetragen.';
  const title = `${CLAN.toUpperCase()} CLAN · SPAWNER AN- UND VERKAUF`;
  const card = embed(title, text).setFooter({ text: title }).setTimestamp();
  if (/^https:\/\//.test(process.env.SPAWNER_BANNER ?? '')) card.setImage(process.env.SPAWNER_BANNER);
  const ticket = (key, label) => new ButtonBuilder().setCustomId(`ticket:${key}`).setLabel(label).setStyle(ButtonStyle.Danger);
  return { embeds: [card], components: [new ActionRowBuilder().addComponents(ticket('spawnerverkauf', 'Spawner verkaufen'), ticket('spawnerkauf', 'Spawner kaufen'))] };
}

export async function updateSpawnerBoard(guild) {
  const channel = guild.channels.cache.get(data.channels.spawner);
  if (!channel) return false;
  const old = data.spawnerBoard && await channel.messages.fetch(data.spawnerBoard).catch(() => null);
  if (old) await old.edit(boardMessage());
  else {
    data.spawnerBoard = (await channel.send(boardMessage())).id;
    save();
  }
  return true;
}
