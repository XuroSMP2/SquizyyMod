// Farm-Ankauf: Der Clan kauft fertige automatische Farmen. Die Tafel zeigt, welche laut Meta gerade gesucht sind.
import { ActionRowBuilder, ModalBuilder, TextInputBuilder, TextInputStyle } from 'discord.js';
import { data, save } from './store.js';
import { embed } from './setup.js';
import { market } from './market.js';
import { coins, short } from './order.js';

// Was sich vollautomatisch in großen Mengen farmen lässt: Item -> deutscher Name.
const FARM = { sugar_cane: 'Zuckerrohr', cactus: 'Kaktus', bamboo: 'Bambus', kelp: 'Seetang', melon_slice: 'Melone', pumpkin: 'Kürbis',
  wheat: 'Weizen', carrot: 'Karotte', potato: 'Kartoffel', sweet_berries: 'Süßbeeren', nether_wart: 'Netherwarze', iron_ingot: 'Eisen',
  gold_ingot: 'Gold', copper_ingot: 'Kupfer', slime_ball: 'Schleim', gunpowder: 'Schießpulver', bone: 'Knochen', arrow: 'Pfeil',
  string: 'Faden', rotten_flesh: 'Verrottetes Fleisch', blaze_rod: 'Lohenrute', breeze_rod: 'Böenrute', ender_pearl: 'Enderperle',
  honeycomb: 'Honigwabe', egg: 'Ei', cooked_chicken: 'Hühnchen', cooked_beef: 'Steak', cooked_porkchop: 'Schweinefleisch',
  leather: 'Leder', ink_sac: 'Tintenbeutel', redstone: 'Redstone', glowstone_dust: 'Glowstone', cobblestone: 'Bruchstein' };

/** Farm-Items der aktuellen Meta. */
export const farmItems = ({ meta } = {}) => (meta?.items ?? []).filter(m => Object.hasOwn(FARM, m.item))
  .map(m => ({ item: m.item, name: FARM[m.item], mult: m.mult, price: m.price }));

export function farmText(stats) {
  const hot = farmItems(stats).map(f => `🔥 **${f.name}-Farm** (×${f.mult.toLocaleString('de-DE')})`);
  const next = stats.meta?.next ? `\nNächste Meta am <t:${Math.floor(stats.meta.next / 1000)}:D> (<t:${Math.floor(stats.meta.next / 1000)}:R>)` : '';
  return 'Wir kaufen **automatische Farmen**, die pro Stunde große Mengen herstellen.\n\n'
    + (hot.length ? `**Gerade besonders gesucht**\n${hot.join('\n')}${next}\n\n` : '')
    + 'Du willst deine Farm verkaufen? Öffne unten ein Ticket und fülle das Formular aus.';
}

const QUESTIONS = [['item', 'Was stellt deine Farm her?', 'z. B. Zuckerrohr', 60],
  ['menge', 'Wie viele Items pro Stunde?', 'z. B. 20000 oder 20k', 20],
  ['preis', 'Dein Wunschpreis für die Farm', 'z. B. 5m', 30],
  ['info', 'Wo steht sie? Sonstiges', 'Koordinaten sagst du besser erst im Ticket', 300, true]];

export const farmForm = () => new ModalBuilder().setCustomId('farm').setTitle('Farm verkaufen')
  .addComponents(...QUESTIONS.map(([id, label, example, max, optional]) => new ActionRowBuilder().addComponents(new TextInputBuilder()
    .setCustomId(id).setLabel(label).setPlaceholder(example).setMaxLength(max).setRequired(!optional)
    .setStyle(optional ? TextInputStyle.Paragraph : TextInputStyle.Short))));

// Erkennt "Zuckerrohr-Farm", "sugar cane" oder "Eisen".
const find = text => {
  const simple = s => s.toLowerCase().replace(/farm|[^a-zäöüß]/g, '');
  const typed = simple(text);
  return Object.keys(FARM).find(item => typed === simple(item) || typed === simple(FARM[item]));
};

/** Zusammenfassung fürs Ticket, mit dem Wert pro Stunde, wenn Item und Menge erkannt werden. */
export function farmCard(value, stats) {
  const item = find(value('item'));
  const perHour = coins(value('menge').replace(/\s*(\/\s*h|pro stunde|stück|stk\.?)$/i, ''));
  const price = item && stats?.items?.find(i => i.item === item)?.price;
  const lines = [`**Farm:** ${item ? `${FARM[item]}-Farm` : value('item')}`,
    `**Leistung:** ${perHour ? `${perHour.toLocaleString('de-DE')} Items pro Stunde` : value('menge')}`,
    `**Wunschpreis:** ${value('preis')}`];
  if (perHour && price > 0) {
    lines.push(`**Wert pro Stunde:** ca. $${short(perHour * price)} (Serverpreis)`);
    const wish = coins(value('preis').replace(/^\$/, ''));
    if (wish) lines.push(`**Rechnet sich nach:** ca. ${(wish / (perHour * price)).toLocaleString('de-DE', { maximumFractionDigits: 1 })} Stunden`);
  }
  if (value('info').trim()) lines.push(`**Sonstiges:** ${value('info').trim()}`);
  return embed('🌾 Farm-Angebot', lines.join('\n'));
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
