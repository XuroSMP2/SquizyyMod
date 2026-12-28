import { sendAlarms } from './market-command.js';
import { Client, Events, GatewayIntentBits, Partials } from 'discord.js';
import { watch } from './extras.js';
import { forget, remember, restore } from './keep.js';
import { commands, endGiveaways, handle } from './bot.js';
import { embed, restyle } from './setup.js';
import { data, save } from './store.js';
import { checkTwitch } from './twitch.js';
import { startApi } from './api.js';
import { applyInflation, seedSpawners, updateSpawnerBoard } from './spawner.js';
import { updateFarmBoard } from './farm.js';
import { postSuggestion } from './suggest.js';
import { cleanVoices, voiceUpdate } from './voice.js';

const { DISCORD_TOKEN, GUILD_ID, PORT = 3000 } = process.env;
if (!DISCORD_TOKEN || !GUILD_ID) {
  console.error('Bitte die Variablen DISCORD_TOKEN und GUILD_ID setzen.');
  process.exit(1);
}
startApi(PORT);

// Privilegierte Intents müssen im Developer Portal an sein. Fehlt einer, läuft der Bot mit weniger weiter.
async function start(members = true, content = true) {
  const client = new Client({
    intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.GuildModeration,
      GatewayIntentBits.GuildVoiceStates,
      ...(members ? [GatewayIntentBits.GuildMembers] : []), ...(content ? [GatewayIntentBits.MessageContent] : [])],
    partials: [Partials.GuildMember]
  });
  watch(client, Events);
  client.on(Events.GuildMemberUpdate, (before, after) => remember(after));
  client.on(Events.GuildMemberRemove, remember);
  client.on(Events.GuildMemberAdd, restore);
  // Gebannte fangen von vorn an.
  client.on(Events.GuildBanAdd, ban => { if (ban.guild.id === GUILD_ID) forget(ban.user.id); });
  client.on(Events.InteractionCreate, handle);
  client.on(Events.VoiceStateUpdate, (before, after) => {
    if (after.guild.id === GUILD_ID) voiceUpdate(before, after).catch(e => console.warn(`Voice: ${e.message}`));
  });
  client.on(Events.Error, console.error);
  client.on(Events.GuildMemberAdd, member => {
    if (member.guild.id !== GUILD_ID) return;
    member.guild.channels.cache.get(data.channels.welcome)
      ?.send({ content: `${member}`, allowedMentions: { users: [member.id] }, embeds: [embed('Willkommen!', `Schön, dass du da bist. Du bist Mitglied Nr. ${member.guild.memberCount}.`)] })
      .catch(console.error);
  });
  client.once(Events.ClientReady, async () => {
    const guild = await client.guilds.fetch(GUILD_ID);
    await guild.commands.set(commands);
    await guild.channels.fetch();
    // Mitglieder zwischenspeichern, damit das Log Rollenänderungen erkennt.
    if (members) await guild.members.fetch().then(async all => {
      await guild.roles.fetch();
      all.forEach(remember);
    }).catch(e => console.warn(e.message));
    console.log(`Online als ${client.user.tag} auf ${guild.name}`);
    const every = (ms, task) => { const run = () => task().catch(e => console.error(e.message)); run(); setInterval(run, ms); };
    seedSpawners();
    applyInflation();
    await cleanVoices(guild).catch(e => console.warn(`Voice: ${e.message}`));
    // Ein neues Design einmal von selbst übernehmen, ohne auf /setup zu warten.
    if (data.design !== 2) restyle(guild).then(r => {
      console.log(`Design: ${r.renamed} umbenannt, ${r.waiting} warten, nicht möglich: ${r.failed.join(', ') || 'keine'}`);
      data.design = 2;
      save();
    }).catch(e => console.error(e.message));
    await updateSpawnerBoard(guild).catch(e => console.error(e.message));
    every(5 * 60_000, () => updateFarmBoard(guild));
    every(30_000, async () => { if (applyInflation()) await updateSpawnerBoard(guild); });
    every(3_600_000, () => postSuggestion(guild));
    every(15_000, () => endGiveaways(client));
    every(60_000, () => checkTwitch(guild));
    every(60_000, () => sendAlarms(client));
    // Der Spawner-Gewinn auf der Tafel folgt den Marktpreisen.
    every(3_600_000, () => updateSpawnerBoard(guild));
  });
  try {
    await client.login(DISCORD_TOKEN);
  } catch (e) {
    await client.destroy();
    if (!/disallowed intents/i.test(e.message) || (!members && !content)) throw e;
    if (content) {
      console.warn('„Message Content Intent“ ist aus: Ticket-Protokolle und Server-Log ohne Nachrichtentext.');
      return start(members, false);
    }
    console.warn('„Server Members Intent“ ist aus: keine Willkommensnachrichten und kein Mitglieder-Log.');
    return start(false, true);
  }
}

// Die Meldung zu fehlenden Intents kommt auch als Verbindungsabbruch.
start().catch(e => { console.error(e.message); process.exit(1); });
