// Voice to Create: Wer "Talk erstellen" betritt, bekommt einen eigenen Talk mit Bedienfeld in dessen Chat.
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, MessageFlags, ModalBuilder, PermissionFlagsBits as P,
  TextInputBuilder, TextInputStyle, UserSelectMenuBuilder } from 'discord.js';
import { data, save } from './store.js';
import { bold, embed } from './setup.js';
import { findRole } from './ranks.js';

const whisper = (i, content) => i.reply({ content, flags: MessageFlags.Ephemeral });
const talkName = text => `🔊︱${bold(text)}`.slice(0, 100);
const inside = (guild, id) => [...guild.voiceStates.cache.values()].filter(v => v.channelId === id);

// Rechte aus der Grundlage des Talks und dem, was der Besitzer eingestellt hat.
export function rulesFor(guild, talk) {
  const bot = guild.client.user.id, team = findRole(guild, 'team')?.id;
  const rules = new Map(talk.base.map(r => [r.id, { id: r.id, type: r.type, allow: BigInt(r.allow), deny: BigInt(r.deny) }]));
  const rule = (id, type) => rules.get(id) ?? rules.set(id, { id, type, allow: 0n, deny: 0n }).get(id);
  const change = (entry, allow, deny) => {
    entry.allow = (entry.allow | allow) & ~deny;
    entry.deny = (entry.deny | deny) & ~allow;
  };
  rule(guild.roles.everyone.id, 0);
  const closed = (talk.locked ? P.Connect : 0n) | (talk.hidden ? P.ViewChannel : 0n);
  for (const entry of rules.values()) if (entry.id !== bot && entry.id !== team) change(entry, 0n, closed);
  change(rule(bot, 1), P.ViewChannel | P.Connect | P.SendMessages | P.EmbedLinks | P.ReadMessageHistory, 0n);
  for (const id of [talk.owner, ...talk.invited]) change(rule(id, 1), P.ViewChannel | P.Connect, 0n);
  for (const id of talk.blocked) change(rule(id, 1), 0n, P.Connect);
  return [...rules.values()];
}

export function panelMessage(talk) {
  const button = (id, label, style = ButtonStyle.Secondary) => new ButtonBuilder().setCustomId(`voice:${id}`).setLabel(label).setStyle(style);
  const users = (id, text) => new ActionRowBuilder().addComponents(new UserSelectMenuBuilder().setCustomId(`voice:${id}`).setPlaceholder(text));
  return {
    embeds: [embed('🎛️ Voice-Panel', `Besitzer: <@${talk.owner}>\n${talk.locked ? '🔒 Gesperrt' : '🔓 Offen'} · ${talk.hidden ? '🙈 Versteckt' : '👀 Sichtbar'}`)],
    components: [
      new ActionRowBuilder().addComponents(button('rename', '✏️ Name', ButtonStyle.Primary), button('limit', '👥 Limit', ButtonStyle.Primary),
        button('lock', talk.locked ? '🔓 Öffnen' : '🔒 Sperren'), button('hide', talk.hidden ? '👀 Zeigen' : '🙈 Verstecken'), button('claim', '👑 Übernehmen')),
      users('invite', '➕ Jemanden reinlassen'), users('kick', '🚫 Jemanden rauswerfen')],
    allowedMentions: { parse: [] }
  };
}

const busy = new Set();
async function create(state) {
  const { guild, member } = state;
  if (!member || member.user.bot || busy.has(member.id)) return;
  busy.add(member.id);
  try {
    // Wer schon einen Talk hat, landet wieder dort.
    const own = Object.entries(data.voices).find(([id, t]) => t.owner === member.id && guild.channels.cache.has(id));
    if (own) return await state.setChannel(own[0]);
    const lobby = state.channel;
    const talk = { owner: member.id, locked: false, hidden: false, invited: [], blocked: [],
      base: [...lobby.permissionOverwrites.cache.values()].map(o => ({ id: o.id, type: o.type, allow: String(o.allow.bitfield), deny: String(o.deny.bitfield) })) };
    const channel = await guild.channels.create({ name: talkName(`Talk von ${member.displayName}`), type: ChannelType.GuildVoice,
      parent: lobby.parentId, permissionOverwrites: rulesFor(guild, talk) });
    data.voices[channel.id] = talk;
    save();
    try {
      await state.setChannel(channel);
    } catch (e) {
      // Schon wieder weg: den leeren Talk gleich entfernen.
      await remove(guild, channel.id);
      throw e;
    }
    await channel.send(panelMessage(talk)).catch(e => console.warn(`Voice-Panel: ${e.message}`));
  } finally { busy.delete(member.id); }
}

async function remove(guild, id) {
  const channel = guild.channels.cache.get(id);
  // Nur vergessen, wenn er wirklich weg ist, sonst wird später noch einmal aufgeräumt.
  if (channel) await channel.delete('Talk ist leer');
  delete data.voices[id];
  save();
}

export async function voiceUpdate(before, after) {
  if (before.channelId === after.channelId) return;
  if (data.voices[before.channelId] && !inside(before.guild, before.channelId).length) await remove(before.guild, before.channelId);
  if (after.channelId && after.channelId === data.channels.create) await create(after);
}

// Nach einem Neustart: leere Talks löschen.
export async function cleanVoices(guild) {
  for (const id of Object.keys(data.voices)) {
    if (!guild.channels.cache.has(id) || !inside(guild, id).length) await remove(guild, id).catch(e => console.warn(`Talk löschen: ${e.message}`));
  }
}

const form = (id, title, label, max) => new ModalBuilder().setCustomId(`voice:${id}`).setTitle(title)
  .addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('value').setLabel(label)
    .setMaxLength(max).setRequired(true).setStyle(TextInputStyle.Short)));

/** Knöpfe, Auswahllisten und Formulare des Voice-Panels. */
export async function voicePanel(i) {
  const action = i.customId.split(':')[1];
  const talk = data.voices[i.channelId];
  if (!talk) return whisper(i, 'Diesen Talk gibt es nicht mehr.');
  const here = i.guild.voiceStates.cache.get(i.user.id)?.channelId === i.channelId;
  if (action === 'claim') {
    if (talk.owner === i.user.id) return whisper(i, 'Der Talk gehört dir schon.');
    if (!here) return whisper(i, 'Du musst in diesem Talk sein.');
    if (inside(i.guild, i.channelId).some(v => v.id === talk.owner)) return whisper(i, 'Der Besitzer ist noch da.');
    talk.owner = i.user.id;
  } else if (talk.owner !== i.user.id) return whisper(i, `Das darf nur <@${talk.owner}>.`);
  else if (action === 'rename' && i.isButton()) return i.showModal(form('rename', 'Talk umbenennen', 'Neuer Name', 40));
  else if (action === 'limit' && i.isButton()) return i.showModal(form('limit', 'Wie viele dürfen rein?', '0 bis 99 (0 = kein Limit)', 2));

  await i.deferReply({ flags: MessageFlags.Ephemeral });
  const channel = i.channel;
  let answer;
  if (action === 'rename') {
    // Discord erlaubt nur zwei Umbenennungen in zehn Minuten.
    let timer;
    const done = await Promise.race([channel.setName(talkName(i.fields.getTextInputValue('value').trim() || 'Talk')).then(() => true),
      new Promise(wait => { timer = setTimeout(wait, 5000, false); })]);
    clearTimeout(timer);
    answer = done ? 'Umbenannt.' : 'Discord bremst gerade. Der neue Name kommt in ein paar Minuten.';
  } else if (action === 'limit') {
    const limit = Number(i.fields.getTextInputValue('value').trim());
    if (!Number.isInteger(limit) || limit < 0 || limit > 99) return i.editReply('Bitte eine Zahl von 0 bis 99.');
    await channel.setUserLimit(limit);
    answer = limit ? `Limit: ${limit}` : 'Kein Limit.';
  } else {
    const target = i.values?.[0];
    if (target === i.user.id) return i.editReply('Das bist du selbst.');
    if (action === 'lock') talk.locked = !talk.locked;
    if (action === 'hide') talk.hidden = !talk.hidden;
    if (action === 'invite' || action === 'kick') {
      talk.invited = talk.invited.filter(id => id !== target);
      talk.blocked = talk.blocked.filter(id => id !== target);
      (action === 'invite' ? talk.invited : talk.blocked).push(target);
    }
    await channel.permissionOverwrites.set(rulesFor(i.guild, talk));
    if (action === 'kick') {
      const state = i.guild.voiceStates.cache.get(target);
      if (state?.channelId === channel.id) await state.disconnect('Vom Besitzer rausgeworfen');
    }
    answer = { claim: 'Der Talk gehört jetzt dir.', lock: talk.locked ? 'Gesperrt.' : 'Offen.', hide: talk.hidden ? 'Versteckt.' : 'Sichtbar.',
      invite: `<@${target}> darf rein.`, kick: `<@${target}> ist draußen.` }[action];
    save();
    // Das Panel zeigt den aktuellen Stand.
    const message = i.message ?? null;
    await message?.edit(panelMessage(talk)).catch(() => {});
  }
  save();
  return i.editReply(answer);
}
