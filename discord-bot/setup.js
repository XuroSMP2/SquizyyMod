// Baut den Server auf. Vorhandene Kanäle und Rollen bleiben, /setup kann beliebig oft laufen.
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, EmbedBuilder, PermissionFlagsBits as P } from 'discord.js';
import { data, save } from './store.js';
import { ensureRoles, rankText } from './ranks.js';

export const CLAN = process.env.CLAN_NAME || 'mrket';
export const COLOR = 0x9b5cff;

// [Schlüssel, Emoji, Name, Art, Zusatz]
export const LAYOUT = [
  [null, [
    ['regeln', '🎴', 'regeln', 'text', 'readonly'],
    ['welcome', '❤️', 'welcome', 'text', 'readonly'],
    ['ranks', '🏅', 'ränge', 'text', 'readonly']]],
  ['Information', [
    ['changelog', '📍', 'changelog', 'news', 'readonly'],
    ['ankuendigung', '🚩', 'ankündigung', 'news', 'readonly'],
    ['tiktok', '🌷', 'tiktok', 'news', 'readonly'],
    ['twitch', '🔴', 'twitch', 'news', 'readonly'],
    ['giveaways', '🎁', 'giveaways', 'news', 'readonly'],
    ['cctop', '❤️', 'cc-top', 'text', 'readonly'],
    ['clan', '❗', `${CLAN}-clan`, 'text', 'readonly'],
    ['faq', '❓', 'faq', 'forum']]],
  ['Chats', [
    ['chat', '🟥', 'chat', 'text'],
    ['ideen', '♦️', 'ideen', 'forum'],
    ['market', '⭕', 'market', 'text'],
    ['trusted', '🔺', 'trusted-market', 'text', 'trusted'],
    ['suggestions', '🔒', 'preis-vorschläge', 'text', 'team']]],
  ['Tickets', [
    ['support', '🎴', 'ticket-support', 'text', 'readonly'],
    ['spawner', '💵', 'spawner-handel', 'text', 'readonly'],
    ['berry', '🍓', 'berry-farm-ankauf', 'text', 'readonly'],
    ['maparts', '🌷', 'maparts', 'forum'],
    ['bewerbung', '⛩️', `${CLAN}-clan-bewerbung`, 'text', 'readonly'],
    ['mapartticket', '🌷', 'mapart-tickets', 'text', 'readonly']]],
  ['Voice', [
    ['voice1', '🔊', 'Talk 1', 'voice'],
    ['voice2', '🔊', 'Talk 2', 'voice'],
    ['voiceclan', '🛡️', 'Clan Talk', 'voice', 'clan']]]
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
  'Keine privaten Daten von anderen posten.', 'Die Anweisungen des Teams gelten.'];

export const button = (id, label, style = ButtonStyle.Primary) =>
  new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style));
export const embed = (title, text) => new EmbedBuilder().setColor(COLOR).setTitle(title).setDescription(text);

export const channelName = (emoji, name, type) => type === 'voice' ? `${emoji} ${name}` : `${emoji}・${name}`;

export function overwrites(guild, mode, roles) {
  const everyone = guild.roles.everyone.id;
  const bot = { id: guild.client.user.id, allow: [P.ViewChannel, P.SendMessages, P.EmbedLinks, P.ReadMessageHistory] };
  const writing = [P.SendMessages, P.SendMessagesInThreads, P.CreatePublicThreads, P.CreatePrivateThreads];
  if (mode === 'readonly') return [{ id: everyone, deny: writing }, { id: roles.team.id, allow: writing }, bot];
  if (mode === 'team') return [{ id: everyone, deny: [P.ViewChannel] }, { id: roles.team.id, allow: [P.ViewChannel, ...writing] }, bot];
  if (mode === 'trusted') return [{ id: everyone, deny: writing }, { id: roles.trusted.id, allow: writing }, { id: roles.team.id, allow: writing }, bot];
  if (mode === 'clan') return [{ id: everyone, deny: [P.Connect] }, { id: roles.clan.id, allow: [P.Connect] }, { id: roles.team.id, allow: [P.Connect] },
    { id: guild.client.user.id, allow: [P.ViewChannel, P.Connect] }];
  return [];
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
  Object.assign(data, { channels: {}, giveaways: {}, board: null, spawnerBoard: null, rankBoard: null, lastSuggestion: '' });
  save();
  return { deleted, kept };
}

export async function setup(guild) {
  await guild.channels.fetch();
  await guild.roles.fetch();
  const roles = await ensureRoles(guild);
  // Forum- und Ankündigungskanäle gibt es nur auf Community-Servern.
  const community = guild.features.includes('COMMUNITY');
  const types = { text: ChannelType.GuildText, voice: ChannelType.GuildVoice,
    news: community ? ChannelType.GuildAnnouncement : ChannelType.GuildText,
    forum: community ? ChannelType.GuildForum : ChannelType.GuildText };
  let created = 0;
  const made = {};
  for (const [category, channels] of LAYOUT) {
    let parent = null;
    if (category) {
      parent = guild.channels.cache.find(c => c.type === ChannelType.GuildCategory && c.name === category)
        ?? await guild.channels.create({ name: category, type: ChannelType.GuildCategory });
    }
    for (const [key, emoji, name, type, mode] of channels) {
      const full = channelName(emoji, name, type);
      let channel = guild.channels.cache.get(data.channels[key]) ?? guild.channels.cache.find(c => c.name === full);
      if (!channel) {
        channel = await guild.channels.create({ name: full, type: types[type], parent: parent?.id,
          permissionOverwrites: overwrites(guild, mode, roles) });
        created++;
        made[key] = channel;
      }
      data.channels[key] = channel.id;
      save();
    }
  }
  // Startnachrichten nur in neu angelegte Kanäle.
  if (made.regeln) await made.regeln.send({ embeds: [embed('📜 Regeln', RULES.map((r, i) => `**${i + 1}.** ${r}`).join('\n'))] });
  if (made.welcome) await made.welcome.send({ embeds: [embed(`Willkommen bei ${CLAN}!`, 'Lies zuerst die Regeln und schau dich um.')] });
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
  return { created, community };
}
