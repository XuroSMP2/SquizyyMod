// Spawner-Bestellung: Spawner aussuchen, Anzahl eintragen, der Bot rechnet alles zusammen.
import { ActionRowBuilder, MessageFlags, ModalBuilder, StringSelectMenuBuilder, TextInputBuilder, TextInputStyle } from 'discord.js';
import { data } from './store.js';
import { embed } from './setup.js';

// Aus Sicht des Spielers: Beim Verkaufen gilt "Wir kaufen", beim Kaufen "Wir verkaufen".
const KINDS = {
  spawnerverkauf: { price: 'buy', ask: 'Welche Spawner willst du uns verkaufen?', title: '📦 Spawner-Verkauf an den Clan', total: 'Du bekommst' },
  spawnerkauf: { price: 'sell', ask: 'Welche Spawner willst du kaufen?', title: '🛒 Spawner-Kauf beim Clan', total: 'Du bezahlst' }
};
export const isOrder = kind => Object.hasOwn(KINDS, kind);

/** "2.5m" -> 2500000, "750k" -> 750000. null, wenn es keine Zahl ist. */
export function coins(text) {
  const m = /^(\d+(?:[.,]\d+)*)\s*([kmb])?$/i.exec(String(text ?? '').trim());
  if (!m) return null;
  // Ohne Kürzel sind Punkte Tausendertrennzeichen: 250.000.
  const number = !m[2] && /^\d{1,3}([.,]\d{3})+$/.test(m[1]) ? m[1].replace(/[.,]/g, '') : m[1].replace(',', '.');
  const value = Number(number) * ({ k: 1e3, m: 1e6, b: 1e9 }[m[2]?.toLowerCase()] ?? 1);
  return Number.isFinite(value) ? Math.round(value) : null;
}

export function short(value) {
  const [size, unit] = value >= 1e9 ? [1e9, 'b'] : value >= 1e6 ? [1e6, 'm'] : value >= 1e3 ? [1e3, 'k'] : [1, ''];
  return `${Number((value / size).toFixed(2))}${unit}`;
}

/** Auswahlliste aller Spawner auf der Tafel. null, solange dort keine stehen. */
export function spawnerPicker(kind) {
  const entries = Object.entries(data.spawners).slice(0, 25);
  if (!entries.length) return null;
  const { price, ask } = KINDS[kind];
  const menu = new StringSelectMenuBuilder().setCustomId(`order:${kind}`).setPlaceholder('Spawner aussuchen (bis zu 5)')
    .setMinValues(1).setMaxValues(Math.min(5, entries.length))
    .addOptions(entries.map(([id, s]) => ({ label: s.name.slice(0, 100), value: id.slice(0, 100),
      description: (s[price] ? `${s[price]} pro Stück` : 'Preis auf Anfrage').slice(0, 100) })));
  return { content: `**${ask}**`, components: [new ActionRowBuilder().addComponents(menu)], flags: MessageFlags.Ephemeral };
}

// Ein Formular mit einem Feld "Wie viele?" je ausgesuchtem Spawner.
export function amountForm(kind, ids) {
  return new ModalBuilder().setCustomId(`order:${kind}`).setTitle('Wie viele Spawner?')
    .addComponents(...ids.filter(id => data.spawners[id]).slice(0, 5).map(id => new ActionRowBuilder().addComponents(
      new TextInputBuilder().setCustomId(id).setLabel(`Wie viele ${data.spawners[id].name}?`.slice(0, 45))
        .setPlaceholder('z. B. 10').setStyle(TextInputStyle.Short).setMaxLength(7).setRequired(true))));
}

/** Fasst das ausgefüllte Formular zusammen: { card } oder { error }. */
export function orderSummary(kind, fields) {
  const { price, title, total } = KINDS[kind];
  const lines = [];
  let count = 0, sum = 0, open = false;
  for (const [id, field] of fields) {
    const spawner = data.spawners[id];
    if (!spawner) continue;
    const typed = field.value.trim();
    const amount = Number(typed.replace(/\s*(x|stk\.?|stück)$/i, '').replace(/^(\d{1,3})\.(\d{3})$/, '$1$2'));
    if (!Number.isInteger(amount) || amount < 1 || amount > 100000)
      return { error: `„${typed}“ ist keine gültige Anzahl für ${spawner.name}. Bitte nur eine Zahl wie 10 eintragen und noch einmal auf den Knopf drücken.` };
    const each = coins(spawner[price]);
    count += amount;
    if (each === null) open = true;
    else sum += each * amount;
    lines.push(`**${amount}× ${spawner.name}**\n` + (each === null ? 'Preis auf Anfrage' : `je ${short(each)} = **${short(each * amount)}**`));
  }
  if (!lines.length) return { error: 'Diese Spawner stehen nicht mehr auf der Tafel. Bitte noch einmal auswählen.' };
  const end = !sum && open ? 'Preis auf Anfrage' : `**${short(sum)}**${open ? ' (ohne die Spawner auf Anfrage)' : ''}`;
  return { card: embed(title, `${lines.join('\n\n')}\n\n━━━━━━━━━━\nSpawner insgesamt: **${count}**\n${total}: ${end}`) };
}
