// Baut den Server auf. Vorhandene Kanäle und Rollen bleiben, /setup kann beliebig oft laufen.
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, EmbedBuilder, PermissionFlagsBits as P } from 'discord.js';
import { restoreAll } from './keep.js';
import { data, save } from './store.js';
import { ensureRoles, rankText } from './ranks.js';

export const CLAN = process.env.CLAN_NAME || 'mrket';
export const COLOR = 0x9b5cff;

// Lila Rahmen für alle Kategorien.
export function category(title) { return `╭・${title}・╮`; }

// Name ohne Verzierung, damit /setup Kanäle aus früheren Designs wiederfindet und umbenennt.
export const plain = name => name.toLowerCase().replace(/[╭╮]/g, '').replace(/^.*?[・┃](?=.)/u, '').replace(/・$/, '')
  .replace(/^[^\p{L}\p{N}]+/u, '').trim().replace(/\s+/g, '-');

// [Schlüssel, Emoji, Name, Art, Zusatz]
export const LAYOUT = [
  [null, [
    ['regeln', '🟣', 'regeln', 'text', 'readonly'],
    ['welcome', '💜', 'welcome', 'text', 'readonly'],
    ['ranks', '👑', 'ränge', 'text', 'readonly']]],
  [category('💜 INFORMATION'), [
    ['changelog', '🔮', 'changelog', 'news', 'readonly'],
    ['ankuendigung', '🟪', 'ankündigung', 'news', 'readonly'],
    ['tiktok', '🪻', 'tiktok', 'news', 'readonly'],
    ['twitch', '👾', 'twitch', 'news', 'readonly'],
    ['giveaways', '🍇', 'giveaways', 'news', 'readonly'],
    ['cctop', '🌌', 'cc-top', 'text', 'readonly'],
    ['clan', '😈', `${CLAN}-clan`, 'text', 'readonly'],
    ['faq', '☂️', 'faq', 'forum']]],
  [category('🔮 CHATS'), [
    ['chat', '💜', 'chat', 'text'],
    ['ideen', '🔮', 'ideen', 'forum'],
    ['market', '🟪', 'market', 'text'],
    ['trusted', '🟣', 'trusted-market', 'text', 'trusted'],
    ['vouches', '🪻', 'vouches', 'text', 'readonly']]],
  [category('🟣 TEAM'), [
    ['suggestions', '🔮', 'preis-vorschläge', 'text', 'team'],
    ['ticketlogs', '🟪', 'ticket-logs', 'text', 'team'],
    ['serverlog', '🟣', 'server-log', 'text', 'team']]],
  [category('🟪 TICKETS'), [
    ['support', '💜', 'ticket-support', 'text', 'readonly'],
    ['spawner', '👾', 'spawner-handel', 'text', 'readonly'],
    ['berry', '🍇', 'berry-farm-ankauf', 'text', 'readonly'],
    ['maparts', '🌌', 'maparts', 'forum'],
    ['bewerbung', '😈', `${CLAN}-clan-bewerbung`, 'text', 'readonly'],
    ['mapartticket', '🪻', 'mapart-tickets', 'text', 'readonly']]],
  [category('🪻 VOICE'), [
    ['voice1', '🟣', 'Talk 1', 'voice'],
    ['voice2', '🟣', 'Talk 2', 'voice'],
    ['voiceclan', '😈', 'Clan Talk', 'voice', 'clan']]]
];

export const TICKETS = {
  support: ['Support', 'Du brauchst Hilfe? Öffne ein Ticket.'],
  spawner: ['Spawner-Handel', 'Spawner kaufen oder verkaufen.'],
  spawnerverkauf: ['Spawner verkaufen', 'Welche Spawner und wie viele willst du uns verkaufen?'],
  spawnerkauf: ['Spawner kaufen', 'Welche Spawner und wie viele willst du kaufen?'],
  berry: ['Berry-Farm-Ankauf', 'Verkaufe deine Berry-Farm-Erträge.'],
  bewerbung: ['Clan-Bewerbung', `Bewirb dich beim ${CLAN}-Clan: Ingame-Name, Alter, Spielzeit.`],
  mapartticket: ['Mapart', 'Mapart bestellen oder anbieten.']
};

const RULES = ['Sei respektvoll. Keine Beleidigungen, kein Hass.', 'Kein Spam und keine Werbung.',
  'Handeln nur in den Market-Kanälen oder per Ticket.', 'Kein Scamming. Verstöße führen zum Bann.',
  'Keine privaten Daten von anderen posten.', 'Die Anweisungen des Teams gelten.',
  'Das Team speichert Ticket-Verläufe, gelöschte Nachrichten, Beitritte und Rollenänderungen.'];

export const button = (id, label, style = ButtonStyle.Primary) =>
  new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style));
export const embed = (title, text) => new EmbedBuilder().setColor(COLOR).setTitle(title).setDescription(text);

export const channelName = (emoji, name, type) => `${emoji}┃${name}`;

// Diese Kanäle sieht man auch, bevor man die Regeln akzeptiert hat.
const OPEN = ['regeln', 'welcome'];

export function overwrites(guild, mode, roles, key) {
  const everyone = guild.roles.everyone.id;
  const writing = [P.SendMessages, P.SendMessagesInThreads, P.CreatePublicThreads, P.CreatePrivateThreads];
  const rules = new Map();
  const add = (id, kind, list) => {
    const entry = rules.get(id) ?? rules.set(id, { id, allow: [], deny: [] }).get(id);
    entry[kind].push(...list);
  };
  add(guild.client.user.id, 'allow', [P.ViewChannel, P.SendMessages, P.EmbedLinks, P.AttachFiles, P.ReadMessageHistory, P.Connect]);
  if (mode === 'team') {
    add(everyone, 'deny', [P.ViewChannel]);
    add(roles.team.id, 'allow', [P.ViewChannel, ...writing]);
    return [...rules.values()];
  }
  if (!OPEN.includes(key)) {
    add(everyone, 'deny', [P.ViewChannel]);
    add(roles.member.id, 'allow', [P.ViewChannel]);
    add(roles.team.id, 'allow', [P.ViewChannel]);
  }
  if (mode === 'readonly' || mode === 'trusted') {
    add(everyone, 'deny', writing);
    add(roles.team.id, 'allow', writing);
  }
  if (mode === 'trusted') add(roles.trusted.id, 'allow', writing);
  if (mode === 'clan') {
    add(everyone, 'deny', [P.Connect]);
    add(roles.clan.id, 'allow', [P.Connect]);
    add(roles.team.id, 'allow', [P.Connect]);
  }
  return [...rules.values()];
}

/** Löscht ALLE Kanäle und Kategorien. Rollen, Ränge und Preise bleiben. */
export async function wipe(guild) {
  const all = [...(await guild.channels.fetch()).values()].filter(Boolean);
  // Kategorien zuletzt.
  all.sort((a, b) => (a.type === ChannelType.GuildCategory) - (b.type === ChannelType.GuildCategory));
  let deleted = 0, kept = 0;
  for (const channel of all) {
    // Manche Kanäle eines Community-Servers lässt Discord nicht löschen.
    try { await channel.delete('Neuaufbau mit /setup'); deleted++; }
    catch (e) { console.warn(`Nicht gelöscht: ${channel.name}: ${e.message}`); kept++; }
  }
  // Alles, was auf gelöschte Kanäle und Nachrichten zeigt, vergessen.
  Object.assign(data, { channels: {}, giveaways: {}, board: null, spawnerBoard: null, rankBoard: null, rulesMessage: null, lastSuggestion: '' });
  save();
  return { deleted, kept };
}

// Discord kann Text-Kanäle klein schreiben, das zählt nicht als Änderung.
async function rename(channel, name) {
  if (channel.name.toLowerCase() === name.toLowerCase()) return;
  await channel.setName?.(name, 'Neues Design').catch(e => console.warn(`Umbenennen ${name}: ${e.message}`));
}

export async function setup(guild) {
  await guild.channels.fetch();
  await guild.roles.fetch();
  const roles = await ensureRoles(guild);
  const restored = await restoreAll(guild);
  // Forum- und Ankündigungskanäle gibt es nur auf Community-Servern.
  const community = guild.features.includes('COMMUNITY');
  const types = { text: ChannelType.GuildText, voice: ChannelType.GuildVoice,
    news: community ? ChannelType.GuildAnnouncement : ChannelType.GuildText,
    forum: community ? ChannelType.GuildForum : ChannelType.GuildText };
  let created = 0;
  const made = {};
  for (const [title, channels] of LAYOUT) {
    let parent = null;
    if (title) {
      parent = guild.channels.cache.find(c => c.type === ChannelType.GuildCategory && plain(c.name) === plain(title))
        ?? await guild.channels.create({ name: title, type: ChannelType.GuildCategory });
      await rename(parent, title);
    }
    for (const [key, emoji, name, type, mode] of channels) {
      const full = channelName(emoji, name, type);
      let channel = guild.channels.cache.get(data.channels[key]) ?? guild.channels.cache.find(c => c.type !== ChannelType.GuildCategory && plain(c.name) === plain(name));
      if (!channel) {
        channel = await guild.channels.create({ name: full, type: types[type], parent: parent?.id,
          permissionOverwrites: overwrites(guild, mode, roles, key) });
        created++;
        made[key] = channel;
      } else {
        // Auch vorhandene Kanäle bekommen das aktuelle Design und die aktuellen Rechte.
        await rename(channel, full);
        await channel.permissionOverwrites?.set(overwrites(guild, mode, roles, key)).catch(e => console.warn(`Rechte ${full}: ${e.message}`));
      }
      data.channels[key] = channel.id;
      save();
    }
  }
  // Startnachrichten nur in neu angelegte Kanäle.
  // Regeln samt Knopf werden bei jedem /setup aktualisiert.
  const rulesChannel = guild.channels.cache.get(data.channels.regeln);
  if (rulesChannel) {
    const card = { embeds: [embed('📜 Regeln', RULES.map((r, i) => `**${i + 1}.** ${r}`).join('\n\n'))],
      components: [button('verify', '✅ Regeln akzeptieren', ButtonStyle.Success)] };
    const old = data.rulesMessage && await rulesChannel.messages.fetch(data.rulesMessage).catch(() => null);
    if (old) await old.edit(card);
    else { data.rulesMessage = (await rulesChannel.send(card)).id; save(); }
  }
  if (made.welcome) await made.welcome.send({ embeds: [embed(`Willkommen bei ${CLAN}!`, 'Lies die Regeln und klick dort auf „Regeln akzeptieren“, dann siehst du alle Kanäle.')] });
  if (made.vouches) await made.vouches.send({ embeds: [embed('⭐ Vouches', 'Nach einem Handel: `/vouch` und den Händler bewerten. Mit `/bewertungen` prüfst du jemanden vor dem Handel.')] });
  if (made.twitch) await made.twitch.send({ embeds: [embed('🔴 Live-Meldungen', 'Klick den Knopf, um bei jedem Stream gepingt zu werden.')], components: [button('liveping', 'Live-Ping an/aus')] });
  for (const [key, [title, text]] of Object.entries(TICKETS)) {
    if (made[key] && !key.startsWith('spawner')) await made[key].send({ embeds: [embed(`🎫 ${title}`, text)], components: [button(`ticket:${key}`, 'Ticket öffnen')] });
  }
  // Die Rang-Übersicht wird bei jedem /setup aktualisiert.
  const channel = guild.channels.cache.get(data.channels.ranks) ?? made.ranks;
  if (channel) {
    const card = { embeds: [embed(`🏅 Ränge bei ${CLAN}`, rankText(roles))], allowedMentions: { parse: [] } };
    const old = data.rankBoard && await channel.messages.fetch(data.rankBoard).catch(() => null);
    if (old) await old.edit(card);
    else { data.rankBoard = (await channel.send(card)).id; save(); }
  }
  return { created, community, restored };
}
