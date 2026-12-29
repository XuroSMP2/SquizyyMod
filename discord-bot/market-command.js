// /market: Item-Info, Trends, Spawner-Gewinn, Preisalarm und Portfolio im Discord.
import { MessageFlags, SlashCommandBuilder } from 'discord.js';
import * as plus from './plus.js';
import { market } from './market.js';
import { data } from './store.js';
import { short } from './order.js';
import { embed } from './setup.js';

const item = (o, required = true) => o.setName('item').setDescription('Item oder Spawner, z. B. Elytra oder Skelett-Spawner')
  .setMaxLength(60).setRequired(required).setAutocomplete(true);

export const marketCommand = new SlashCommandBuilder().setName('market').setDescription('Market+: Preise, Gewinne, Alarme und Portfolio')
  .addSubcommand(s => s.setName('info').setDescription('Alles zu einem Item oder Spawner').addStringOption(o => item(o))
    .addIntegerOption(o => o.setName('anzahl').setDescription('Für wie viele Stück?').setMinValue(1).setMaxValue(1_000_000)))
  .addSubcommand(s => s.setName('trends').setDescription('Gewinner, Verlierer und Schnäppchen'))
  .addSubcommand(s => s.setName('spawner').setDescription('Welcher Spawner bringt am meisten?'))
  .addSubcommand(s => s.setName('alarm').setDescription('Sag mir per DM Bescheid, wenn ein Preis erreicht ist').addStringOption(o => item(o))
    .addStringOption(o => o.setName('preis').setDescription('Zielpreis, z. B. 250k').setMaxLength(20).setRequired(true)))
  .addSubcommand(s => s.setName('alarme').setDescription('Deine Preisalarme'))
  .addSubcommand(s => s.setName('alarm-weg').setDescription('Preisalarm löschen').addStringOption(o => item(o)))
  .addSubcommand(s => s.setName('besitz').setDescription('Ins Portfolio eintragen (0 entfernt)').addStringOption(o => item(o))
    .addIntegerOption(o => o.setName('anzahl').setDescription('Wie viele hast du?').setMinValue(0).setMaxValue(1_000_000_000).setRequired(true)))
  .addSubcommand(s => s.setName('portfolio').setDescription('Was ist dein Besitz gerade wert?'));

export const plusCommand = new SlashCommandBuilder().setName('plus').setDescription('Market+-Abos verwalten')
  .addSubcommand(s => s.setName('geben').setDescription('Market+ freischalten oder verlängern')
    .addUserOption(o => o.setName('spieler').setDescription('Wer hat bezahlt?').setRequired(true))
    .addIntegerOption(o => o.setName('monate').setDescription('Standard: 1').setMinValue(1).setMaxValue(24)))
  .addSubcommand(s => s.setName('weg').setDescription('Market+ beenden').addUserOption(o => o.setName('spieler').setDescription('Wer?').setRequired(true)))
  .addSubcommand(s => s.setName('liste').setDescription('Alle laufenden Abos'));

const date = time => `<t:${Math.floor(time / 1000)}:D>`;
const offer = () => `Market+ kostet **${plus.plusPrice()}** (Spielgeld) pro Monat.\n${plus.payTo() ? `Zahle im Spiel an **${plus.payTo().replaceAll('_', '\\_')}**, du wirst automatisch freigeschaltet. Klappt das nicht, mach` : 'Mach'} ein Ticket auf, dann schaltet das Team dich frei.`
  + `\nDu bekommst Trends, Schnäppchen und mehr Preisalarme. Mit /verify gilt es auch auf der Website.`;

export async function onPlus(i) {
  const sub = i.options.getSubcommand();
  const say = content => i.editReply({ content, allowedMentions: { parse: [] } });
  if (sub === 'liste') return say(plus.plusList().map(p => `**${p.name.replaceAll('_', '\\_')}** bis ${date(p.until)}`).join('\n').slice(0, 1900) || 'Keine laufenden Abos.');
  const user = i.options.getUser('spieler'), owner = plus.ownerOfDiscord(user.id);
  if (sub === 'weg') return say(plus.removePlus(owner) ? `Market+ für ${user} beendet.` : `${user} hat kein Abo.`);
  const until = plus.grantPlus(owner, i.options.getInteger('monate') ?? 1, data.links[user.id] ?? user.username);
  return say(`✅ Market+ für ${user} bis ${date(until)}.`);
}

const money = v => v === null || v === undefined ? '–' : '$' + short(v);
const hours = h => h === null ? '–' : h < 48 ? `${Math.round(h)} Std` : `${Math.round(h / 24)} Tage`;
const lines = (list, empty) => list.join('\n').slice(0, 1000) || empty;

export async function itemSuggestions(typed) {
  const stats = await market();
  const spawners = plus.spawnerInfo(stats.items).map(s => `${s.name}-Spawner`);
  const t = typed.toLowerCase().replace(/\s+/g, '_');
  const names = [...spawners.filter(n => n.toLowerCase().includes(typed.toLowerCase())), ...stats.items.map(i => i.item).filter(i => i.includes(t))];
  return names.slice(0, 25).map(n => ({ name: n, value: n }));
}

function info(key, amount, stats) {
  if (key.startsWith('spawner:')) {
    const s = plus.spawnerInfo(stats.items).find(x => x.id === key.slice(8));
    const total = v => v === null ? '–' : money(v * amount);
    return embed(`🌀 ${s.name}-Spawner`, [
      `**Wir kaufen:** ${money(s.buyValue)} pro Stück${amount > 1 ? `, ${amount} Stück = **${total(s.buyValue)}**` : ''}`,
      `**Wir verkaufen:** ${money(s.sellValue)} pro Stück${amount > 1 ? `, ${amount} Stück = **${total(s.sellValue)}**` : ''}`,
      s.perHour === null ? 'Gewinn: keine Daten' : `**Gewinn ca.:** ${money(s.perHour * amount)} pro Stunde, ${money(s.perDay * amount)} pro Tag`,
      `**Bezahlt sich nach:** ${hours(s.paybackHours)}`,
      `-# Gewinn geschätzt mit ${plus.rate()} Mobs pro Stunde und Spawner, ohne Looting, Drops zum Marktpreis.`
    ].join('\n'));
  }
  const i = stats.items.find(x => x.item === key);
  const offers = stats.auctions.filter(a => a.item === key && a.buyNow).sort((a, b) => a.buyNow / a.amount - b.buyNow / b.amount).slice(0, 5);
  const orders = stats.orders.filter(o => o.item === key).sort((a, b) => b.price - a.price).slice(0, 5);
  return embed(`📦 ${plus.label(key)}`, `**Marktpreis:** ${money(i.price)}${amount > 1 ? `, ${amount} Stück = **${money(i.price * amount)}**` : ''}\n**Grundpreis:** ${money(i.base)}`)
    .addFields({ name: 'Günstigste Angebote (pro Stück)', value: lines(offers.map(a => `${money(a.buyNow / a.amount)} · ${a.amount}x von ${a.seller}`), 'Keine') },
      { name: 'Höchste Kaufaufträge', value: lines(orders.map(o => `${money(o.price)} · ${o.open}x von ${o.owner}`), 'Keine') });
}

export async function onMarket(i) {
  const sub = i.options.getSubcommand(), owner = plus.ownerOfDiscord(i.user.id);
  await i.deferReply({ flags: MessageFlags.Ephemeral });
  const stats = await market();
  const reply = card => i.editReply({ embeds: [card], allowedMentions: { parse: [] } });
  const say = content => i.editReply({ content, allowedMentions: { parse: [] } });
  if (sub === 'info') {
    const key = plus.resolve(i.options.getString('item'), stats);
    return key ? reply(info(key, i.options.getInteger('anzahl') ?? 1, stats)) : say('Dieses Item kenne ich nicht.');
  }
  if (sub === 'trends') {
    if (!plus.isPlus(owner)) return reply(embed('✨ Market+', offer()));
    const t = plus.trends(stats, 8), name = x => plus.label(x.item);
    return reply(embed('📈 Market+ Trends', 'Verglichen mit dem Grundpreis.').addFields(
      { name: 'Gewinner', value: lines(t.up.map(m => `${name(m)}: ${money(m.price)} (+${m.percent} %)`), 'Keine') },
      { name: 'Verlierer', value: lines(t.down.map(m => `${name(m)}: ${money(m.price)} (${m.percent} %)`), 'Keine') },
      { name: 'Schnäppchen', value: lines(t.deals.map(d => `${d.amount}x ${name(d)} für ${money(d.buyNow)} (-${d.percent} %), ${d.seller}`), 'Gerade keine') }));
  }
  if (sub === 'spawner') {
    const list = plus.spawnerInfo(stats.items).filter(s => s.perHour !== null).sort((a, b) => b.perHour - a.perHour);
    return reply(embed('🌀 Spawner-Gewinn', (list.map(s => `**${s.name}**: ${money(s.perHour)}/Std · bezahlt nach ${hours(s.paybackHours)}`).join('\n') || 'Keine Daten.')
      + `\n-# Geschätzt mit ${plus.rate()} Mobs pro Stunde, ohne Looting.`));
  }
  if (sub === 'alarm') {
    const { alarm, now, error } = plus.addAlarm(owner, i.options.getString('item'), i.options.getString('preis'), stats);
    return say(error ?? `🔔 Ich schreibe dir per DM, sobald **${plus.label(alarm.item)}** ${alarm.below ? 'auf höchstens' : 'auf mindestens'} ${money(alarm.target)} steht. Gerade: ${money(now)}.`);
  }
  if (sub === 'alarme') return reply(embed('🔔 Deine Preisalarme', plus.alarmList(owner, stats).map(a =>
    `**${a.name}** ${a.below ? '≤' : '≥'} ${money(a.target)} · jetzt ${money(a.now)}${a.fired ? ' ✅ ausgelöst' : ''}`).join('\n') || 'Keine. Mit `/market alarm` legst du einen an.'));
  if (sub === 'alarm-weg') return say(plus.removeAlarm(owner, i.options.getString('item'), stats) ? 'Alarm gelöscht.' : 'Dafür hattest du keinen Alarm.');
  if (sub === 'besitz') {
    const r = plus.setHolding(owner, i.options.getString('item'), i.options.getInteger('anzahl'), stats);
    return say(r.error ?? (r.count ? `Gespeichert: ${r.count}x ${plus.label(r.key)}.` : `${plus.label(r.key)} entfernt.`));
  }
  const p = plus.portfolio(owner, stats);
  return reply(embed('💼 Dein Portfolio', (p.rows.map(r => `${r.amount}x **${r.name}**: ${money(r.total)}`).join('\n').slice(0, 3500) || 'Noch leer. Mit `/market besitz` trägst du etwas ein.')
    + (p.rows.length ? `\n\n**Gesamt: ${money(p.total)}**${p.perHour ? `\nSpawner-Gewinn ca. ${money(p.perHour)} pro Stunde` : ''}` : '')));
}

/** Schickt ausgelöste Alarme per DM. Wer DMs zu hat, sieht sie unter /market alarme und auf der Website. */
export async function sendAlarms(client) {
  for (const f of plus.checkAlarms(await market())) {
    if (!f.discord) continue;
    await client.users.send(f.discord, `🔔 Preisalarm: **${f.name}** steht bei ${money(f.price)} (dein Ziel: ${f.below ? '≤' : '≥'} ${money(f.target)}).`)
      .catch(e => console.warn(`Preisalarm-DM: ${e.message}`));
  }
}
