// Vouches, Ticket-Protokoll, Server-Log, Bewerbungsformular und Server-Einstellungen.
import { ActionRowBuilder, AttachmentBuilder, AutoModerationActionType as Action, AutoModerationRuleEventType as When,
  AutoModerationRuleKeywordPresetType as Preset, AutoModerationRuleTriggerType as Trigger, GuildDefaultMessageNotifications,
  GuildVerificationLevel, ModalBuilder, TextInputBuilder, TextInputStyle } from 'discord.js';
import { data, save } from './store.js';
import { embed } from './setup.js';
import { findRole } from './ranks.js';

const quiet = { parse: [] };

// ---- Vouches ----
const lastVouch = new Map();
export function vouchStats(target) {
  const all = Object.values(data.vouches[target] ?? {});
  return { count: all.length, average: all.length ? all.reduce((s, v) => s + v.stars, 0) / all.length : 0, all };
}
const stars = n => '⭐'.repeat(Math.round(n));
const summary = id => {
  const { count, average } = vouchStats(id);
  return count ? `${average.toFixed(1).replace('.', ',')} von 5 bei ${count} Bewertung${count === 1 ? '' : 'en'}` : 'noch keine Bewertungen';
};

export async function vouch(i) {
  const member = findRole(i.guild, 'member');
  if (member && !i.member.roles.cache.has(member.id)) return 'Akzeptiere zuerst die Regeln.';
  const target = i.options.getUser('haendler');
  if (target.id === i.user.id) return 'Du kannst dich nicht selbst bewerten.';
  if (target.bot) return 'Bots kann man nicht bewerten.';
  if (Date.now() - (lastVouch.get(i.user.id) ?? 0) < 60_000) return 'Warte kurz vor der nächsten Bewertung.';
  const channel = i.guild.channels.cache.get(data.channels.vouches);
  if (!channel) return 'Der Vouch-Kanal fehlt, das Team muss /setup ausführen.';
  lastVouch.set(i.user.id, Date.now());
  // Eine Bewertung pro Paar, eine neue ersetzt die alte.
  const entry = { stars: i.options.getInteger('sterne'), text: i.options.getString('text'), at: Date.now() };
  (data.vouches[target.id] ??= {})[i.user.id] = entry;
  save();
  await channel.send({ allowedMentions: quiet, embeds: [embed(`${stars(entry.stars)} Vouch`,
    `**Händler:** <@${target.id}>\n**Von:** <@${i.user.id}>\n> ${entry.text}\n\n${summary(target.id)}`).setTimestamp()] });
  return 'Danke, deine Bewertung ist gespeichert.';
}

export function ratings(user) {
  const latest = vouchStats(user.id).all.sort((a, b) => b.at - a.at).slice(0, 5)
    .map(v => `${stars(v.stars)} ${v.text}`).join('\n');
  return embed(`Bewertungen für ${user.username}`, `${summary(user.id)}\n\n${latest}`);
}

// ---- Ticket-Protokoll ----
export async function saveTranscript(channel, closedBy) {
  const log = channel.guild.channels.cache.get(data.channels.ticketlogs);
  if (!log) return false;
  const messages = [];
  let before;
  while (messages.length < 1000) {
    const batch = [...(await channel.messages.fetch({ limit: 100, before })).values()];
    messages.push(...batch);
    if (batch.length < 100) break;
    before = batch.at(-1).id;
  }
  const text = messages.reverse().map(m => {
    const extra = [...(m.embeds ?? []).map(e => [e.title, e.description].filter(Boolean).join(': ')),
      ...[...(m.attachments?.values() ?? [])].map(a => `[Anhang] ${a.url}`)];
    return `[${new Date(m.createdTimestamp).toLocaleString('de-DE', { timeZone: 'Europe/Berlin' })}] ${m.author.username}: ${[m.content, ...extra].filter(Boolean).join(' | ') || '(Inhalt nicht lesbar: Message Content Intent aus)'}`;
  }).join('\n');
  await log.send({ allowedMentions: quiet, content: `📁 **${channel.name}** geschlossen von ${closedBy}, ${messages.length} Nachrichten.`,
    files: [new AttachmentBuilder(Buffer.from(text, 'utf8'), { name: `${channel.name}.txt` })] });
  return true;
}

// ---- Server-Log ----
export async function serverLog(guild, title, text) {
  if (guild.id !== process.env.GUILD_ID) return;
  await guild.channels.cache.get(data.channels.serverlog)
    ?.send({ allowedMentions: quiet, embeds: [embed(title, text.slice(0, 4000)).setTimestamp()] })
    .catch(e => console.warn(`Server-Log: ${e.message}`));
}

export function watch(client, Events) {
  client.on(Events.MessageDelete, m => {
    // Ältere, nicht zwischengespeicherte Nachrichten haben keinen Autor mehr.
    if (!m.guild || m.partial || m.author.bot) return;
    serverLog(m.guild, '🗑️ Nachricht gelöscht', `Von <@${m.author.id}> in <#${m.channelId}>\n> ${m.content || '(kein Text)'}`);
  });
  client.on(Events.GuildMemberAdd, m => serverLog(m.guild, '📥 Beigetreten', `<@${m.id}> (${m.user.username})\nAccount erstellt <t:${Math.floor(m.user.createdTimestamp / 1000)}:R>`));
  client.on(Events.GuildMemberRemove, m => serverLog(m.guild, '📤 Verlassen', `<@${m.id}> (${m.user?.username ?? 'unbekannt'})`));
  client.on(Events.GuildMemberUpdate, (before, after) => {
    if (before.partial) return;
    const added = after.roles.cache.filter(r => !before.roles.cache.has(r.id)).map(r => `+ <@&${r.id}>`);
    const removed = before.roles.cache.filter(r => !after.roles.cache.has(r.id)).map(r => `- <@&${r.id}>`);
    if (added.length || removed.length) serverLog(after.guild, '🏅 Rollen geändert', `<@${after.id}>\n${[...added, ...removed].join('\n')}`);
  });
}

// ---- Bewerbung ----
const QUESTIONS = [['name', 'Dein Ingame-Name', 20], ['alter', 'Wie alt bist du?', 3], ['zeit', 'Spielzeit auf NexoSMP und pro Woche', 100],
  ['warum', 'Warum möchtest du in den Clan?', 500, true], ['koennen', 'Was kannst du gut? (PvP, Farmen, Bauen...)', 300, true]];

export const applicationForm = () => new ModalBuilder().setCustomId('bewerbung').setTitle('Clan-Bewerbung')
  .addComponents(...QUESTIONS.map(([id, label, max, long]) => new ActionRowBuilder().addComponents(new TextInputBuilder()
    .setCustomId(id).setLabel(label).setMaxLength(max).setRequired(true).setStyle(long ? TextInputStyle.Paragraph : TextInputStyle.Short))));

export const applicationCard = i => embed('⛩️ Bewerbung', QUESTIONS.map(([id, label]) => `**${label}**\n${i.fields.getTextInputValue(id)}`).join('\n\n'));

// ---- Server-Einstellungen ----
/** Setzt, was ein Bot setzen darf. Liefert die Liste dessen, was nicht geklappt hat. */
export async function serverSettings(guild) {
  const failed = [];
  const attempt = async (what, task) => { try { await task(); } catch (e) { console.warn(`${what}: ${e.message}`); failed.push(what); } };
  await attempt('Verifizierungsstufe', () => guild.setVerificationLevel(GuildVerificationLevel.Medium));
  await attempt('Benachrichtigungen', () => guild.setDefaultMessageNotifications(GuildDefaultMessageNotifications.OnlyMentions));
  await attempt('AutoMod', async () => {
    const existing = [...(await guild.autoModerationRules.fetch()).values()].map(r => r.triggerType);
    const rules = [['Beleidigungen', Trigger.KeywordPreset, { presets: [Preset.Profanity, Preset.SexualContent, Preset.Slurs] }],
      ['Spam', Trigger.Spam], ['Massen-Pings', Trigger.MentionSpam, { mentionTotalLimit: 5 }]];
    for (const [name, triggerType, triggerMetadata] of rules) {
      if (existing.includes(triggerType)) continue;
      await guild.autoModerationRules.create({ name, eventType: When.MessageSend, triggerType, triggerMetadata,
        actions: [{ type: Action.BlockMessage }], enabled: true });
    }
  });
  return failed;
}
