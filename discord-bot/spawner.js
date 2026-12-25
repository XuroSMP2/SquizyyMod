// Spawner-Ankauf und -Verkauf: Preise setzen und die Tafel im Kanal aktuell halten.
import { ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import { data, save } from './store.js';
import { CLAN, embed } from './setup.js';

// Alle Spawner, die es auf dem Server gibt.
export const KNOWN = ['Skelett', 'Wither-Skelett', 'Zombie', 'Zombifizierter Piglin', 'Ertrunkener', 'Creeper', 'Spinne', 'Blaze', 'Böe',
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

// Startpreise, höchstens 5m.
const START = [['Skelett', '4.3m', '5m'], ['Creeper', '2.6m', ''], ['Eisengolem', '2.6m', '3.7m'], ['Spinne', '1.1m', ''],
  ['Blaze', '1.4m', '2m'], ['Kuh', '1.5m', '1.7m'], ['Zombifizierter Piglin', '1.1m', '1.3m']];
// Frühere Startpreise: Wer sie noch unverändert hat, bekommt einmalig die neuen.
const OLD = { skelett: ['30m', '35m'], creeper: ['18m', ''], eisengolem: ['18m', '26m'], spinne: ['8m', ''],
  blaze: ['10m', '14.3m'], kuh: ['10.5m', '12m'], 'zombifizierter piglin': ['8m', '9.2m'] };

export function seedSpawners() {
  const empty = !data.seeded && !spawnerList().length;
  // "Piglin" heißt jetzt wie im Spiel, die Preise bleiben.
  if (data.spawners.piglin) {
    data.spawners['zombifizierter piglin'] = { ...data.spawners.piglin, name: 'Zombifizierter Piglin' };
    delete data.spawners.piglin;
  }
  for (const [name, buy, sell] of START) {
    const id = name.toLowerCase(), now = data.spawners[id];
    if (empty || (now && now.buy === OLD[id][0] && now.sell === OLD[id][1])) data.spawners[id] = { name, buy, sell };
  }
  data.seeded = true;
  // Einmalig alle übrigen Spawner ohne Preis auf die Tafel.
  if (!data.allListed) {
    for (const name of KNOWN) data.spawners[name.toLowerCase()] ??= { name, buy: '', sell: '' };
    data.allListed = true;
  }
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
  const text = spawnerList().map(s => [`**${s.name}**`, s.buy && `Wir kaufen: **${s.buy}**`, s.sell && `Wir verkaufen: **${s.sell}**`, !s.buy && !s.sell && 'Preis auf Anfrage']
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
