// Eigene Ticket-Panels: eine Nachricht mit Knopf, die das Team per /panel verwaltet.
import { ButtonStyle, ChannelType, SlashCommandBuilder } from 'discord.js';
import { data, save } from './store.js';
import { button, embed, plain } from './setup.js';

const panelOption = o => o.setName('panel').setDescription('Welches Panel?').setRequired(true).setAutocomplete(true);
const fields = (sub, required) => sub
  .addStringOption(o => o.setName('titel').setDescription('Überschrift, z. B. Mapart bestellen').setMaxLength(80).setRequired(required))
  .addStringOption(o => o.setName('knopf').setDescription('Beschriftung des Knopfs').setMaxLength(60))
  .addStringOption(o => o.setName('text').setDescription('Text im Panel, \\n macht eine neue Zeile').setMaxLength(1500))
  .addRoleOption(o => o.setName('rolle').setDescription('Diese Rolle sieht die Tickets zusätzlich zum Team'));

export const panelCommand = new SlashCommandBuilder().setName('panel').setDescription('Ticket-Panels verwalten')
  .addSubcommand(s => fields(s.setName('erstellen').setDescription('Neues Ticket-Panel posten')
    .addChannelOption(o => o.setName('kanal').setDescription('Wohin?').setRequired(true)
      .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)), true))
  .addSubcommand(s => fields(s.setName('bearbeiten').setDescription('Panel ändern').addStringOption(panelOption), false))
  .addSubcommand(s => s.setName('entfernen').setDescription('Panel löschen').addStringOption(panelOption))
  .addSubcommand(s => s.setName('liste').setDescription('Alle eigenen Panels anzeigen'));

const card = (id, p) => ({ embeds: [embed(`🎫 ${p.title}`, p.text)], components: [button(`panel:${id}`, p.label, ButtonStyle.Primary)] });

const messageOf = async (guild, p) => guild.channels.cache.get(p.channel)?.messages.fetch(p.message).catch(() => null);

export const panelChoices = guild => Object.entries(data.panels).map(([id, p]) =>
  ({ name: `${p.title} (#${guild.channels.cache.get(p.channel)?.name ?? 'Kanal fehlt'})`.slice(0, 100), value: id }));

export async function panel(i) {
  const action = i.options.getSubcommand();
  if (action === 'liste') {
    const list = Object.values(data.panels).map(p => `**${p.title}** in <#${p.channel}>${p.role ? `, auch für <@&${p.role}>` : ''}`);
    return { embeds: [embed('🎫 Ticket-Panels', list.join('\n') || 'Noch keine. Mit `/panel erstellen` legst du eins an.')] };
  }
  const id = action === 'erstellen' ? `p${data.panelCount + 1}` : i.options.getString('panel');
  const old = data.panels[id];
  if (action !== 'erstellen' && !old) return 'Dieses Panel gibt es nicht. Wähle eins aus der Vorschlagsliste.';
  if (action === 'entfernen') {
    await (await messageOf(i.guild, old))?.delete();
    delete data.panels[id];
    save();
    return `Panel „${old.title}“ entfernt. Offene Tickets bleiben bestehen.`;
  }
  if (action === 'erstellen' && Object.keys(data.panels).length >= 25) return 'Mehr als 25 Panels gehen nicht.';
  const role = i.options.getRole('rolle');
  if (role?.id === i.guild.roles.everyone.id) return '@everyone geht nicht, sonst sieht jeder alle Tickets.';
  const p = { ...(old ?? { text: 'Klick den Knopf, um ein Ticket zu öffnen.', label: 'Ticket öffnen' }) };
  p.title = i.options.getString('titel') ?? p.title;
  p.label = i.options.getString('knopf') ?? p.label;
  p.text = i.options.getString('text')?.replaceAll('\\n', '\n') ?? p.text;
  if (role) p.role = role.id;
  if (action === 'erstellen') {
    const channel = i.options.getChannel('kanal');
    p.channel = channel.id;
    p.channelName = channel.name;
    p.message = (await channel.send(card(id, p))).id;
    data.panelCount++;
  } else {
    const message = await messageOf(i.guild, p);
    if (message) await message.edit(card(id, p));
    else {
      const channel = i.guild.channels.cache.get(p.channel);
      if (!channel) return 'Der Kanal dieses Panels fehlt. Entferne es und erstelle es neu.';
      p.message = (await channel.send(card(id, p))).id;
    }
  }
  data.panels[id] = p;
  save();
  return `Panel „${p.title}“ ${action === 'erstellen' ? 'gepostet' : 'aktualisiert'} in <#${p.channel}>.`;
}

// Bei /setup: jedes Panel frisch posten und die alte Nachricht entfernen.
export async function repostPanels(guild) {
  for (const [id, p] of Object.entries(data.panels)) {
    const channel = guild.channels.cache.get(p.channel)
      ?? guild.channels.cache.find(c => c.type !== ChannelType.GuildCategory && plain(c.name) === plain(p.channelName));
    if (!channel) continue;
    p.channel = channel.id;
    p.channelName = channel.name;
    const old = await messageOf(guild, p);
    // Erst neu posten, dann löschen: Klappt das Posten nicht, bleibt das alte Panel stehen.
    try {
      p.message = (await channel.send(card(id, p))).id;
      await old?.delete();
    } catch (e) { console.warn(`Panel ${p.title}: ${e.message}`); }
    save();
  }
}
