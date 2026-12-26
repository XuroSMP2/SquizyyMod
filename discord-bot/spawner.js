// Spawner-Ankauf und -Verkauf: Preise setzen und die Tafel im Kanal aktuell halten.
import { ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import { data, save } from './store.js';
import { CLAN, embed } from './setup.js';
import { coins, short } from './order.js';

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

// Grundpreise vor der Erhöhung: [Name, Wir kaufen, Wir verkaufen].
const START = [['Skelett', '2.15m', '2.5m'], ['Shulker', '2m', '2.5m'], ['Wither-Skelett', '1.6m', '2m'], ['Eisengolem', '1.3m', '1.85m'],
  ['Creeper', '1.3m', ''], ['Böe', '1.2m', '1.5m'], ['Diener', '1m', '1.3m'], ['Plünderer', '0.9m', '1.15m'], ['Hexe', '0.9m', '1.15m'],
  ['Schleim', '0.8m', '1m'], ['Kuh', '0.75m', '0.85m'], ['Blaze', '0.7m', '1m'], ['Ertrunkener', '0.6m', '0.75m'],
  ['Zombifizierter Piglin', '0.55m', '0.65m'], ['Spinne', '0.55m', ''], ['Schwein', '0.5m', '0.6m'], ['Zombie', '0.45m', '0.55m'],
  ['Schaf', '0.4m', '0.5m'], ['Skelettpferd', '0.4m', '0.5m']];
// Frühere Startpreise als "Ankauf/Verkauf": Wer sie noch unverändert hat, bekommt einmalig die neuen.
const OLD = { skelett: ['30m/35m', '4.3m/5m'], creeper: ['18m/', '2.6m/'], eisengolem: ['18m/26m', '2.6m/3.7m'], spinne: ['8m/', '1.1m/'],
  blaze: ['10m/14.3m', '1.4m/2m'], kuh: ['10.5m/12m', '1.5m/1.7m'], 'zombifizierter piglin': ['8m/9.2m', '1.1m/1.3m'] };

export function seedSpawners() {
  // "Piglin" heißt jetzt wie im Spiel.
  if (data.spawners.piglin) {
    data.spawners['zombifizierter piglin'] = { ...data.spawners.piglin, name: 'Zombifizierter Piglin' };
    delete data.spawners.piglin;
  }
  if (!(data.priceVersion >= 2)) listStart();
  if (!(data.priceVersion >= 3)) raise();
  save();
}

function listStart() {
  const first = !data.seeded && !spawnerList().length;
  for (const [name, buy, sell] of START) {
    const id = name.toLowerCase(), now = data.spawners[id];
    // Fehlende nur ergänzen, solange noch nie alle auf der Tafel waren (sonst wurden sie entfernt).
    const replace = now ? (!now.buy && !now.sell) || OLD[id]?.includes(`${now.buy}/${now.sell}`) : first || !data.allListed;
    if (replace) data.spawners[id] = { name, buy, sell };
  }
  Object.assign(data, { seeded: true, allListed: true, priceVersion: 2 });
}

// Alle Preise einmalig verdoppeln, damit sind es höchstens 5m. Was schon über 2,5m liegt, bleibt.
function raise() {
  for (const spawner of spawnerList()) {
    for (const side of ['buy', 'sell']) {
      const value = coins(spawner[side]);
      if (value && value <= 2_500_000) spawner[side] = short(value * 2);
    }
    // Neuer Preis, neuer Vergleichswert für die Vorschläge.
    delete spawner.ref;
  }
  Object.assign(data, { priceVersion: 3, pending: [], lastSuggestion: '' });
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
