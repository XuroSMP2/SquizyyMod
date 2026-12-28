// Befehle, Knöpfe, Giveaways, Preise.
import { ActionRowBuilder, ButtonBuilder, ChannelType, MessageFlags, PermissionFlagsBits as P, SlashCommandBuilder, ButtonStyle } from 'discord.js';
import { data, save } from './store.js';
import { CLAN, TICKETS, button, category, embed, plain, setup } from './setup.js';
import { ROLES, findRole } from './ranks.js';
import { amountForm, isOrder, orderSummary, spawnerPicker } from './order.js';
import { KNOWN, removeSpawner, setSpawner, spawnerList, updateSpawnerBoard } from './spawner.js';
import { applySuggestion, newSuggestion, suggestionMessage } from './suggest.js';
import { applicationCard, applicationForm, ratings, saveTranscript, serverSettings, vouch } from './extras.js';
import { allowed, checkCode } from './verify.js';
import { voicePanel } from './voice.js';
import { ingame, joinForm, setIngameNick } from './nick.js';
import { farmCard, farmForm, updateFarmBoard } from './farm.js';
import { market } from './market.js';
import { panel, panelChoices, panelCommand, repostPanels } from './panels.js';
import { itemSuggestions, marketCommand, onMarket, onPlus, plusCommand } from './market-command.js';
import { claim } from './plus.js';

const admin = c => c.setDefaultMemberPermissions(P.ManageGuild);
export const commands = [
  admin(new SlashCommandBuilder().setName('setup').setDescription('Überarbeitet den Server, nichts wird gelöscht')),
  admin(new SlashCommandBuilder().setName('preis').setDescription('Marktpreise, die auch die Mod zeigt')
    .addSubcommand(s => s.setName('setzen').setDescription('Preis setzen oder ändern')
      .addStringOption(o => o.setName('item').setDescription('z. B. Elytra').setMaxLength(40).setRequired(true))
      .addStringOption(o => o.setName('preis').setDescription('z. B. 250k').setMaxLength(20).setRequired(true)))
    .addSubcommand(s => s.setName('entfernen').setDescription('Preis löschen')
      .addStringOption(o => o.setName('item').setDescription('Item').setRequired(true).setAutocomplete(true)))),
  admin(new SlashCommandBuilder().setName('spawner').setDescription('Spawner-Preise für Ankauf und Verkauf')
    .addSubcommand(s => s.setName('setzen').setDescription('Preise setzen oder ändern')
      .addStringOption(o => o.setName('spawner').setDescription('z. B. Skelett').setMaxLength(30).setRequired(true).setAutocomplete(true))
      .addStringOption(o => o.setName('kaufen').setDescription('Wir kaufen für, z. B. 30m (- löscht)').setMaxLength(20))
      .addStringOption(o => o.setName('verkaufen').setDescription('Wir verkaufen für, z. B. 35m (- löscht)').setMaxLength(20)))
    .addSubcommand(s => s.setName('vorschlag').setDescription('Preisvorschläge nach den aktuellen Marktpreisen'))
    .addSubcommand(s => s.setName('entfernen').setDescription('Spawner von der Tafel nehmen')
      .addStringOption(o => o.setName('spawner').setDescription('Spawner').setRequired(true).setAutocomplete(true)))),
  admin(new SlashCommandBuilder().setName('rang').setDescription('Ränge vergeben')
    .addSubcommand(s => s.setName('geben').setDescription('Rang geben')
      .addUserOption(o => o.setName('spieler').setDescription('Wer?').setRequired(true))
      .addStringOption(o => o.setName('rang').setDescription('Welcher Rang?').setRequired(true).addChoices(...ROLES.filter(r => r.rank).map(r => ({ name: r.name, value: r.key })))))
    .addSubcommand(s => s.setName('entfernen').setDescription('Rang wegnehmen')
      .addUserOption(o => o.setName('spieler').setDescription('Wer?').setRequired(true))
      .addStringOption(o => o.setName('rang').setDescription('Welcher Rang?').setRequired(true).addChoices(...ROLES.filter(r => r.rank).map(r => ({ name: r.name, value: r.key })))))),
  admin(panelCommand),
  new SlashCommandBuilder().setName('verify').setDescription('Mit deinem Code aus der Mod verifizieren')
    .addStringOption(o => o.setName('name').setDescription('Dein Minecraft-Name').setMaxLength(16).setRequired(true))
    .addStringOption(o => o.setName('code').setDescription('Code aus dem Mod-Menü, Seite „Profil“').setMaxLength(8).setRequired(true)),
  marketCommand,
  admin(plusCommand),
  new SlashCommandBuilder().setName('preise').setDescription('Zeigt die Marktpreise'),
  new SlashCommandBuilder().setName('vouch').setDescription('Bewerte einen Händler nach einem Handel')
    .addUserOption(o => o.setName('haendler').setDescription('Mit wem hast du gehandelt?').setRequired(true))
    .addIntegerOption(o => o.setName('sterne').setDescription('1 bis 5').setMinValue(1).setMaxValue(5).setRequired(true))
    .addStringOption(o => o.setName('text').setDescription('Wie lief der Handel?').setMaxLength(200).setRequired(true)),
  new SlashCommandBuilder().setName('bewertungen').setDescription('Zeigt die Vouches einer Person')
    .addUserOption(o => o.setName('haendler').setDescription('Wer?').setRequired(true)),
  admin(new SlashCommandBuilder().setName('giveaway').setDescription('Startet ein Giveaway')
    .addStringOption(o => o.setName('preis').setDescription('Was wird verlost?').setMaxLength(100).setRequired(true))
    .addIntegerOption(o => o.setName('minuten').setDescription('Dauer').setMinValue(1).setMaxValue(43200).setRequired(true))
    .addIntegerOption(o => o.setName('gewinner').setDescription('Anzahl').setMinValue(1).setMaxValue(20))),
  ...[['ankuendigung', 'Ankündigung'], ['changelog', 'Changelog-Eintrag'], ['tiktok', 'TikTok-Meldung']].map(([name, label]) =>
    admin(new SlashCommandBuilder().setName(name).setDescription(`${label} posten`)
      .addStringOption(o => o.setName('text').setDescription('Text oder Link').setMaxLength(2000).setRequired(true))))
].map(c => c.toJSON());

const whisper = (i, content) => i.reply({ content, flags: MessageFlags.Ephemeral });

export const priceList = () => Object.values(data.prices).sort((a, b) => a.item.localeCompare(b.item));
const priceEmbed = () => embed('💰 Marktpreise',
  priceList().map(p => `**${p.item}**: ${p.price}`).join('\n') || 'Noch keine Preise eingetragen.').setTimestamp();

// Eine Preistafel im Market-Kanal, die bei jeder Änderung aktualisiert wird.
async function updateBoard(guild) {
  const channel = guild.channels.cache.get(data.channels.market);
  if (!channel) return;
  const old = data.board && await channel.messages.fetch(data.board).catch(() => null);
  if (old) return old.edit({ embeds: [priceEmbed()] });
  data.board = (await channel.send({ embeds: [priceEmbed()] })).id;
  save();
}

export function pick(entries, count) {
  const pool = [...entries], winners = [];
  while (pool.length && winners.length < count) winners.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  return winners;
}

const giveawayText = g => `**${g.prize}**\nGewinner: ${g.winners} · Teilnehmer: ${g.entries.length}\nEndet <t:${Math.floor(g.ends / 1000)}:R>`;

export async function endGiveaways(client) {
  for (const [id, g] of Object.entries(data.giveaways)) {
    if (g.ends > Date.now()) continue;
    delete data.giveaways[id];
    save();
    const channel = await client.channels.fetch(g.channel).catch(() => null);
    if (!channel) continue;
    const winners = pick(g.entries, g.winners);
    const message = await channel.messages.fetch(id).catch(() => null);
    await message?.edit({ embeds: [embed('🎁 Giveaway beendet', `**${g.prize}**\nTeilnehmer: ${g.entries.length}`)], components: [] });
    await channel.send({ content: winners.length
      ? `🎉 Glückwunsch ${winners.map(w => `<@${w}>`).join(', ')}! Du gewinnst **${g.prize}**.`
      : `Niemand hat bei **${g.prize}** mitgemacht.`, allowedMentions: { users: winners } });
  }
}

const opening = new Set();
async function openTicket(i, key, details) {
  const own = data.panels[key];
  const title = own?.title ?? TICKETS[key]?.[0];
  if (!title) return whisper(i, 'Dieses Ticket-Panel gibt es nicht mehr.');
  const tag = `ticket:${key}:${i.user.id}`;
  if (opening.has(tag)) return whisper(i, 'Dein Ticket wird gerade erstellt.');
  opening.add(tag);
  try {
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    const all = await i.guild.channels.fetch();
    const existing = all.find(c => c?.topic === tag);
    if (existing) return await i.editReply(`Du hast schon ein Ticket: ${existing}`);
    const parent = all.find(c => c?.type === ChannelType.GuildCategory && plain(c.name) === 'offene-tickets')
      ?? await i.guild.channels.create({ name: category('🎫 Offene Tickets'), type: ChannelType.GuildCategory });
    const team = findRole(i.guild, 'team');
    const access = [P.ViewChannel, P.SendMessages, P.ReadMessageHistory];
    const extra = own?.role && own.role !== team?.id ? i.guild.roles.cache.get(own.role) : null;
    const staff = [team, extra].filter(Boolean);
    const channel = await i.guild.channels.create({
      name: `${own ? plain(own.title) || 'ticket' : key}-${i.user.username}`.slice(0, 90), type: ChannelType.GuildText, parent: parent.id, topic: tag,
      permissionOverwrites: [{ id: i.guild.roles.everyone.id, deny: [P.ViewChannel] }, { id: i.user.id, allow: access },
        { id: i.client.user.id, allow: access }, ...staff.map(role => ({ id: role.id, allow: access }))]
    });
    await channel.send({ content: `${i.user} ${staff.join(' ')}`, allowedMentions: { users: [i.user.id], roles: staff.map(role => role.id) },
      embeds: [embed(`🎫 ${title}`, (isOrder(key) || key === 'berry') && details ? 'Alle Angaben stehen unten. Das Team meldet sich.' : 'Beschreibe dein Anliegen. Das Team meldet sich.'), ...(details ? [details] : [])], components: [button('close', 'Ticket schließen', ButtonStyle.Danger)] });
    await i.editReply(`Dein Ticket: ${channel}`);
  } finally { opening.delete(tag); }
}

let building = false;
async function runSetup(i) {
  if (building) return i.editReply('Die Überarbeitung läuft schon.');
  building = true;
  try {
    await i.editReply('Ich überarbeite den Server, das dauert einen Moment...');
    const r = await setup(i.guild);
    await updateSpawnerBoard(i.guild, true);
    await repostPanels(i.guild);
    await updateFarmBoard(i.guild).catch(e => console.warn(`Farm-Tafel: ${e.message}`));
    const failed = await serverSettings(i.guild);
    if (Object.keys(data.prices).length) await updateBoard(i.guild);
    const text = `Fertig: ${r.created} Kanäle neu angelegt.`
      + (r.restored ? `\n${r.restored} ${r.restored === 1 ? 'Person hat' : 'Personen haben'} fehlende Ränge zurückbekommen.` : '')
      + (r.names.renamed ? `\n${r.names.renamed} Namen neu gestaltet.` : '')
      + (r.names.waiting ? `\n${r.names.waiting} Namen ändert Discord erst in ein paar Minuten.` : '')
      + (r.names.failed.length ? `\nNicht umbenannt (Bot fehlt das Recht): ${r.names.failed.join(', ').slice(0, 800)}` : '')
      + (failed.length ? `\nNicht gesetzt, bitte selbst einstellen: ${failed.join(', ')}.` : '')
      + (r.community ? '' : '\nKein Community-Server, daher sind Ankündigungs- und Forum-Kanäle normale Textkanäle.');
    await i.editReply(text);
  } finally { building = false; }
}

async function onButton(i) {
  const [kind, key] = i.customId.split(':');
  if (kind === 'voice') return voicePanel(i);
  // Das Formular muss die erste Antwort auf den Klick sein.
  if (kind === 'ticket') {
    if (isOrder(key) || key === 'berry') {
      // Wer schon ein Ticket hat, soll das Formular nicht umsonst ausfüllen.
      const existing = i.guild.channels.cache.find(c => c.topic === `ticket:${key}:${i.user.id}`);
      if (existing) return whisper(i, `Du hast schon ein Ticket: ${existing}`);
      if (key === 'berry') return i.showModal(farmForm());
      const picker = spawnerPicker(key);
      if (picker) return i.reply(picker);
    }
    return key === 'bewerbung' ? i.showModal(applicationForm()) : openTicket(i, key);
  }
  if (kind === 'panel') return openTicket(i, key);
  if (kind === 'verify') {
    if (!findRole(i.guild, 'member')) return whisper(i, 'Die Rolle fehlt, das Team muss /setup ausführen.');
    // Auch schon Freigeschaltete dürfen so ihren Namen eintragen oder ändern.
    return i.showModal(joinForm());
  }
  if (kind === 'close') {
    const owner = i.channel.topic?.split(':')[2];
    const team = i.member.roles.cache.has(findRole(i.guild, 'team')?.id)
      || i.member.roles.cache.has(data.panels[i.channel.topic?.split(':')[1]]?.role);
    if (!i.channel.topic?.startsWith('ticket:') || (i.user.id !== owner && !team && !i.memberPermissions.has(P.ManageChannels)))
      return whisper(i, 'Das darfst du nicht.');
    await whisper(i, 'Verlauf wird gespeichert...');
    // Ohne gespeicherten Verlauf wird nichts gelöscht.
    if (!await saveTranscript(i.channel, `<@${i.user.id}>`)) return i.editReply('Der Kanal ticket-logs fehlt, das Team muss /setup ausführen.');
    return i.channel.delete();
  }
  if (kind === 'vorschlag') {
    if (!i.memberPermissions.has(P.ManageGuild)) return whisper(i, 'Nur für das Team mit „Server verwalten“.');
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    const count = applySuggestion();
    if (!count) return i.editReply('Dieser Vorschlag ist nicht mehr aktuell.');
    await updateSpawnerBoard(i.guild);
    return i.editReply(`${count} Preise übernommen, die Tafel ist aktualisiert.`);
  }
  if (kind === 'liveping') {
    const role = findRole(i.guild, 'live');
    if (!role) return whisper(i, 'Die Rolle fehlt, bitte /setup ausführen.');
    const has = i.member.roles.cache.has(role.id);
    await (has ? i.member.roles.remove(role) : i.member.roles.add(role));
    return whisper(i, has ? 'Live-Ping ist aus.' : 'Live-Ping ist an.');
  }
  if (kind === 'gw') {
    const g = data.giveaways[i.message.id];
    if (!g || g.ends <= Date.now()) return whisper(i, 'Dieses Giveaway ist vorbei.');
    const joined = g.entries.includes(i.user.id);
    g.entries = joined ? g.entries.filter(e => e !== i.user.id) : [...g.entries, i.user.id];
    save();
    await i.update({ embeds: [embed('🎁 Giveaway', giveawayText(g))] });
    return i.followUp({ content: joined ? 'Du bist raus.' : 'Du bist dabei!', flags: MessageFlags.Ephemeral });
  }
}

async function join(i) {
  const name = ingame(i.fields.getTextInputValue('name'));
  if (!name) return whisper(i, 'Das ist kein Minecraft-Name. Erlaubt sind 3 bis 16 Buchstaben, Zahlen und _. Drück den Knopf noch einmal.');
  await i.deferReply({ flags: MessageFlags.Ephemeral });
  const role = findRole(i.guild, 'member');
  if (!role) return i.editReply('Die Rolle fehlt, das Team muss /setup ausführen.');
  if (!i.member.roles.cache.has(role.id)) await i.member.roles.add(role);
  const renamed = await setIngameNick(i.member, name);
  return i.editReply(`Willkommen! Jetzt siehst du alle Kanäle.${renamed ? ` Dein Nickname ist jetzt **${name.replaceAll('_', '\\_')}**.` : ' Deinen Nickname kann ich nicht ändern.'}`);
}

async function verifyPlayer(i) {
  if (!allowed(i.user.id)) return 'Zu viele Versuche. Warte eine Minute.';
  const mc = i.options.getString('name').trim(), id = mc.toLowerCase();
  const ok = await checkCode(mc, i.options.getString('code').trim().toUpperCase());
  if (ok === null) return 'Der Mod-Server ist gerade nicht erreichbar. Versuch es gleich nochmal.';
  if (!ok) return 'Name oder Code ist falsch. Den Code findest du im Mod-Menü unter „Profil“.';
  // Ein Minecraft-Konto gehört immer nur zu einer Person.
  for (const [user, other] of Object.entries(data.links)) if (other.toLowerCase() === id) delete data.links[user];
  data.links[i.user.id] = mc;
  save();
  claim(i.user.id);
  const role = findRole(i.guild, 'member');
  if (role) await i.member.roles.add(role);
  const renamed = await setIngameNick(i.member, mc);
  return `✅ Verifiziert als **${mc.replaceAll('_', '\\_')}**.${renamed ? '' : ' Deinen Nickname kann ich nicht ändern.'}${role ? '' : ' Die Mitglied-Rolle fehlt, das Team muss /setup ausführen.'}`;
}

async function onCommand(i) {
  const name = i.commandName;
  if (name === 'market') return onMarket(i);
  if (name === 'preise') return i.reply({ embeds: [priceEmbed()], flags: MessageFlags.Ephemeral });
  if (name === 'bewertungen') return i.reply({ embeds: [ratings(i.options.getUser('haendler'))], flags: MessageFlags.Ephemeral });
  if (name === 'verify') {
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    return i.editReply(await verifyPlayer(i));
  }
  if (name === 'vouch') {
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    return i.editReply(await vouch(i));
  }
  if (!i.memberPermissions.has(P.ManageGuild)) return whisper(i, 'Nur für das Team mit „Server verwalten“.');
  await i.deferReply({ flags: MessageFlags.Ephemeral });
  if (name === 'setup') {
    if (!i.memberPermissions.has(P.Administrator)) return i.editReply('/setup darf nur ein Administrator ausführen.');
    return runSetup(i);
  }
  if (name === 'plus') return onPlus(i);
  if (name === 'panel') {
    const result = await panel(i);
    return i.editReply(typeof result === 'string' ? { content: result, allowedMentions: { parse: [] } } : result);
  }
  if (name === 'rang') {
    const key = i.options.getString('rang'), give = i.options.getSubcommand() === 'geben';
    if (['owner', 'admin'].includes(key) && !i.memberPermissions.has(P.Administrator)) return i.editReply('OWNER und ADMIN darf nur ein Administrator vergeben.');
    const role = findRole(i.guild, key);
    const member = i.options.getMember('spieler');
    if (!role) return i.editReply('Die Rolle fehlt, führe zuerst /setup aus.');
    if (!member) return i.editReply('Diese Person ist nicht auf dem Server.');
    await (give ? member.roles.add(role) : member.roles.remove(role));
    // Die Leitung gehört automatisch zum Team und sieht damit die Tickets.
    const team = findRole(i.guild, 'team');
    if (give && team && ['owner', 'admin', 'mod'].includes(key)) await member.roles.add(team);
    return i.editReply({ content: `${member} ${give ? 'hat jetzt' : 'hat nicht mehr'} ${role}.`, allowedMentions: { parse: [] } });
  }
  if (name === 'spawner' && i.options.getSubcommand() === 'vorschlag') {
    const list = await newSuggestion();
    return i.editReply(list.length ? suggestionMessage(list) : 'Kein Vorschlag: Die Drop-Preise haben sich seit dem letzten Setzen kaum geändert.');
  }
  if (name === 'spawner') {
    const spawner = i.options.getString('spawner');
    const error = i.options.getSubcommand() === 'entfernen' ? removeSpawner(spawner)
      : setSpawner(spawner, i.options.getString('kaufen'), i.options.getString('verkaufen'));
    if (error) return i.editReply(error);
    const posted = await updateSpawnerBoard(i.guild);
    return i.editReply(posted ? 'Gespeichert, die Tafel ist aktualisiert.' : 'Gespeichert. Führe /setup aus, damit die Tafel erscheint.');
  }
  if (name === 'preis') {
    const item = i.options.getString('item').trim(), id = item.toLowerCase();
    if (i.options.getSubcommand() === 'entfernen') {
      if (!data.prices[id]) return i.editReply('Dieses Item hat keinen Preis.');
      delete data.prices[id];
    } else {
      if (!data.prices[id] && priceList().length >= 60) return i.editReply('Mehr als 60 Preise passen nicht auf die Tafel.');
      data.prices[id] = { item, price: i.options.getString('preis').trim() };
    }
    save();
    await updateBoard(i.guild);
    return i.editReply('Gespeichert. Die Mod zeigt es beim nächsten Laden.');
  }
  const key = name === 'giveaway' ? 'giveaways' : name;
  const channel = i.guild.channels.cache.get(data.channels[key]);
  if (!channel) return i.editReply('Der Kanal fehlt. Führe zuerst /setup aus.');
  if (name === 'giveaway') {
    const minutes = i.options.getInteger('minuten');
    const g = { prize: i.options.getString('preis'), winners: i.options.getInteger('gewinner') ?? 1,
      ends: Date.now() + minutes * 60_000, entries: [], channel: channel.id };
    const message = await channel.send({ embeds: [embed('🎁 Giveaway', giveawayText(g))], components: [button('gw:join', 'Mitmachen / Raus')] });
    data.giveaways[message.id] = g;
    save();
  } else {
    const text = i.options.getString('text');
    // Links als normalen Text senden, damit Discord eine Vorschau zeigt.
    await channel.send(name === 'tiktok' ? { content: text, allowedMentions: { parse: [] } }
      : { embeds: [embed(name === 'changelog' ? '📍 Changelog' : `🚩 ${CLAN} Ankündigung`, text).setTimestamp()] });
  }
  return i.editReply(`Gepostet in ${channel}.`);
}

export async function handle(i) {
  // Nur der eigene Server, sonst könnte ein fremder Server die Preise ändern.
  if (i.guildId !== process.env.GUILD_ID) return;
  try {
    if (i.isAutocomplete()) {
      const typed = i.options.getFocused().toLowerCase();
      if (i.commandName === 'market') return await i.respond(await itemSuggestions(typed));
      if (i.commandName === 'panel') return await i.respond(panelChoices(i.guild).filter(c => c.name.toLowerCase().includes(typed)).slice(0, 25));
      const names = i.commandName !== 'spawner' ? priceList().map(p => p.item)
        : [...new Set([...spawnerList().map(s => s.name), ...(i.options.getSubcommand() === 'entfernen' ? [] : KNOWN)])];
      return await i.respond(names.filter(n => n.toLowerCase().includes(typed)).slice(0, 25).map(n => ({ name: n, value: n })));
    }
    if (i.isChatInputCommand()) return await onCommand(i);
    if (i.isButton()) return await onButton(i);
    if (i.isStringSelectMenu?.() && i.customId.startsWith('order:')) return await i.showModal(amountForm(i.customId.split(':')[1], i.values));
    if ((i.isModalSubmit() || i.isUserSelectMenu?.()) && i.customId.startsWith('voice:')) return await voicePanel(i);
    if (i.isModalSubmit() && i.customId === 'join') return await join(i);
    if (i.isModalSubmit() && i.customId === 'farm') {
      // Ohne Marktdaten geht das Ticket trotzdem auf, nur ohne den Wert pro Stunde.
      const stats = await Promise.race([market().catch(() => null), new Promise(done => setTimeout(done, 1500, null))]);
      return await openTicket(i, 'berry', farmCard(id => i.fields.getTextInputValue(id), stats));
    }
    if (i.isModalSubmit() && i.customId === 'bewerbung') {
      const mc = ingame(i.fields.getTextInputValue('name'));
      await openTicket(i, 'bewerbung', applicationCard(i));
      if (mc) await setIngameNick(i.member, mc);
      return;
    }
    if (i.isModalSubmit() && i.customId.startsWith('order:')) {
      const kind = i.customId.split(':')[1];
      const { card, error } = orderSummary(kind, i.fields.fields);
      return error ? await whisper(i, error) : await openTicket(i, kind, card);
    }
  } catch (e) {
    console.error(e);
    const content = e.code === 50013 ? 'Mir fehlen Rechte. Zieh die Bot-Rolle in den Server-Einstellungen nach oben.' : 'Das hat nicht geklappt. Details stehen im Railway-Log.';
    if (i.isRepliable()) await (i.deferred || i.replied ? i.editReply(content) : whisper(i, content)).catch(() => i.user.send(content).catch(() => {}));
  }
}
