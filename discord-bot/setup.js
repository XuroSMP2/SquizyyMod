// Baut den Server auf. Vorhandene Kanäle und Rollen bleiben, /setup kann beliebig oft laufen.
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, EmbedBuilder, PermissionFlagsBits as P } from 'discord.js';
import { restoreAll } from './keep.js';
import { data, save } from './store.js';
import { ensureRoles, rankText } from './ranks.js';

export const CLAN = process.env.CLAN_NAME || 'MRKET';
export const COLOR = 0x9b5cff;

// Fette Unicode-Buchstaben: Discord erlaubt sie auch dort, wo normale Namen klein geschrieben werden.
export const bold = text => [...text.normalize('NFC')].map(c => {
  const n = c.codePointAt(0);
  const base = n >= 65 && n <= 90 ? 0x1D5D4 - 65 : n >= 97 && n <= 122 ? 0x1D5EE - 97 : n >= 48 && n <= 57 ? 0x1D7EC - 48 : 0;
  return base ? String.fromCodePoint(base + n) : c;
}).join('');

// Galaxy-Rahmen für alle Kategorien.
export function category(title) {
  const [, emoji = '✨', words = title] = /^(\p{Extended_Pictographic}\uFE0F?)\s*(.*)$/u.exec(title) ?? [];
  return `✦ ━ ${emoji} ${bold(words.toUpperCase())} ━ ✦`;
}

// Frühere Namen, damit ein alter Kanal nicht doppelt angelegt wird.
const FORMER = { berry: 'berry-farm-ankauf' };

// Name ohne Verzierung, damit Kanäle aus früheren Designs wiedergefunden werden.
export const bare = name => name.replace(/\uFE0F/g, '').replace(/^.*?[・┃︱](?=.)/u, '').normalize('NFKC')
  .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
export const plain = name => bare(name).toLowerCase().replace(/\s+/g, '-');

// [Schlüssel, Emoji, Name, Art, Zusatz]
export const LAYOUT = [
  [null, [
    ['regeln', '🪐', 'regeln', 'text', 'readonly'],
    ['welcome', '🌠', 'welcome', 'text', 'readonly'],
    ['ranks', '💫', 'ränge', 'text', 'readonly']]],
  [category('🌌 Information'), [
    ['changelog', '☄️', 'changelog', 'news', 'readonly'],
    ['ankuendigung', '🔮', 'ankündigung', 'news', 'readonly'],
    ['tiktok', '🪻', 'tiktok', 'news', 'readonly'],
    ['twitch', '👾', 'twitch', 'news', 'readonly'],
    ['giveaways', '✨', 'giveaways', 'news', 'readonly'],
    ['cctop', '🌌', 'cc-top', 'text', 'readonly'],
    ['clan', '🛸', `${CLAN}-clan`, 'text', 'readonly'],
    ['faq', '🌙', 'faq', 'forum']]],
  [category('🪐 Chats'), [
    ['chat', '💜', 'chat', 'text'],
    ['ideen', '🔮', 'ideen', 'forum'],
    ['market', '🟪', 'market', 'text'],
    ['trusted', '💎', 'trusted-market', 'text', 'trusted'],
    ['vouches', '🌟', 'vouches', 'text', 'readonly']]],
  [category('🛰️ Team'), [
    ['suggestions', '🔭', 'preis-vorschläge', 'text', 'team'],
    ['ticketlogs', '🗂️', 'ticket-logs', 'text', 'team'],
    ['serverlog', '🛰️', 'server-log', 'text', 'team']]],
  [category('☄️ Tickets'), [
    ['support', '💜', 'ticket-support', 'text', 'readonly'],
    ['spawner', '👾', 'spawner-handel', 'text', 'readonly'],
    ['berry', '🌾', 'farm-ankauf', 'text', 'readonly'],
    ['maparts', '🌌', 'maparts', 'forum'],
    ['bewerbung', '🛸', `${CLAN}-clan-bewerbung`, 'text', 'readonly'],
    ['mapartticket', '🪐', 'mapart-tickets', 'text', 'readonly']]],
  [category('🌙 Voice'), [
    ['create', '➕', 'Talk erstellen', 'voice'],
    ['voice1', '🌙', 'Talk 1', 'voice'],
    ['voice2', '🌙', 'Talk 2', 'voice'],
    ['voiceclan', '🛸', 'Clan Talk', 'voice', 'clan']]]
];

export const TICKETS = {
  support: ['Support', 'Du brauchst Hilfe? Öffne ein Ticket.'],
  spawner: ['Spawner-Handel', 'Spawner kaufen oder verkaufen.'],
  spawnerverkauf: ['Spawner verkaufen', 'Welche Spawner und wie viele willst du uns verkaufen?'],
  spawnerkauf: ['Spawner kaufen', 'Welche Spawner und wie viele willst du kaufen?'],
  berry: ['Farm-Ankauf', 'Verkaufe uns deine automatische Farm.'],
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

export const channelName = (emoji, name) => `${emoji}︱${bold(name)}`;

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

// Gewünschter Name für einen beliebigen Kanal oder eine Kategorie. null = in Ruhe lassen.
export function styled(channel) {
  // Offene Tickets und Threads behalten ihren Namen.
  // Eigene Talks benennen ihre Besitzer.
  if (channel.isThread?.() || channel.topic?.startsWith('ticket:') || data.voices[channel.id]) return null;
  const core = bare(channel.name);
  if (!core) return null;
  const emoji = /\p{Extended_Pictographic}\uFE0F?/u.exec(channel.name)?.[0];
  if (channel.type === ChannelType.GuildCategory) {
    const known = [...LAYOUT.map(([title]) => title).filter(Boolean), category('🎫 Offene Tickets')].find(t => plain(t) === plain(channel.name));
    return known ?? category(`${emoji ?? '✨'} ${core}`);
  }
  const all = LAYOUT.flatMap(([, channels]) => channels);
  const known = all.find(([key]) => data.channels[key] === channel.id) ?? all.find(([key, , name]) => [name, FORMER[key] ?? name].some(n => plain(n) === plain(channel.name)));
  return known ? channelName(known[1], known[2]) : channelName(emoji ?? '✨', core);
}

// Benennt jeden Kanal und jede Kategorie des Servers ins aktuelle Design um.
export async function restyle(guild) {
  const result = { renamed: 0, waiting: 0, failed: [] };
  const same = name => name.replace(/\uFE0F/g, '').toLowerCase();
  for (const channel of [...(await guild.channels.fetch()).values()]) {
    const name = channel && styled(channel);
    if (!name || same(name) === same(channel.name)) continue;
    // Discord bremst häufiges Umbenennen. Dann nicht warten, die Änderung läuft im Hintergrund weiter.
    let timer;
    const outcome = await Promise.race([
      Promise.resolve(channel.setName?.(name, 'Neues Design')).then(() => 'renamed', e => (console.warn(`Umbenennen ${channel.name}: ${e.message}`), 'failed')),
      new Promise(done => { timer = setTimeout(done, 6000, 'waiting'); })]);
    clearTimeout(timer);
    if (outcome === 'failed') result.failed.push(channel.name);
    else result[outcome]++;
  }
  return result;
}

// Neue Nachricht posten und die früheren des Bots mit demselben Knopf löschen.
async function repost(channel, buttonId, payload) {
  const recent = await channel.messages.fetch({ limit: 50 }).catch(() => null);
  const old = [...(recent?.values?.() ?? [])].filter(m => m.author?.id === channel.client?.user.id
    && m.components?.some(row => row.components.some(c => c.customId === buttonId)));
  await channel.send(payload);
  for (const message of old) await message.delete().catch(e => console.warn(`Altes Panel: ${e.message}`));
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
    }
    for (const [key, emoji, name, type, mode] of channels) {
      const full = channelName(emoji, name, type);
      let channel = guild.channels.cache.get(data.channels[key]) ?? guild.channels.cache.find(c => c.type !== ChannelType.GuildCategory && [name, FORMER[key] ?? name].some(n => plain(c.name) === plain(n)));
      if (!channel) {
        channel = await guild.channels.create({ name: full, type: types[type], parent: parent?.id,
          permissionOverwrites: overwrites(guild, mode, roles, key) });
        created++;
        made[key] = channel;
      } else {
        // Auch vorhandene Kanäle bekommen das aktuelle Design und die aktuellen Rechte.
        await channel.permissionOverwrites?.set(overwrites(guild, mode, roles, key)).catch(e => console.warn(`Rechte ${full}: ${e.message}`));
      }
      data.channels[key] = channel.id;
      save();
    }
  }
  const names = await restyle(guild);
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
  // Ticket-Panels werden bei jedem /setup neu gepostet.
  for (const [key, [title, text]] of Object.entries(TICKETS)) {
    const target = !key.startsWith('spawner') && (guild.channels.cache.get(data.channels[key]) ?? made[key]);
    if (!target?.send) continue;
    await repost(target, `ticket:${key}`, { embeds: [embed(`🎫 ${title}`, text)], components: [button(`ticket:${key}`, 'Ticket öffnen')] })
      .catch(e => console.warn(`Panel ${title}: ${e.message}`));
  }
  // Die Rang-Übersicht wird bei jedem /setup aktualisiert.
  const channel = guild.channels.cache.get(data.channels.ranks) ?? made.ranks;
  if (channel) {
    const card = { embeds: [embed(`🏅 Ränge bei ${CLAN}`, rankText(roles))], allowedMentions: { parse: [] } };
    const old = data.rankBoard && await channel.messages.fetch(data.rankBoard).catch(() => null);
    if (old) await old.edit(card);
    else { data.rankBoard = (await channel.send(card)).id; save(); }
  }
  return { created, community, restored, names };
}
