import { Client, Events, GatewayIntentBits } from 'discord.js';
import { commands, endGiveaways, handle } from './bot.js';
import { embed } from './setup.js';
import { data } from './store.js';
import { checkTwitch } from './twitch.js';
import { startApi } from './api.js';
import { seedSpawners, updateSpawnerBoard } from './spawner.js';
import { postSuggestion } from './suggest.js';

const { DISCORD_TOKEN, GUILD_ID, PORT = 3000 } = process.env;
if (!DISCORD_TOKEN || !GUILD_ID) {
  console.error('Bitte die Variablen DISCORD_TOKEN und GUILD_ID setzen.');
  process.exit(1);
}
startApi(PORT);

async function start(welcome) {
  const client = new Client({ intents: [GatewayIntentBits.Guilds, ...(welcome ? [GatewayIntentBits.GuildMembers] : [])] });
  client.on(Events.InteractionCreate, handle);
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
    console.log(`Online als ${client.user.tag} auf ${guild.name}`);
    const every = (ms, task) => { const run = () => task().catch(e => console.error(e.message)); run(); setInterval(run, ms); };
    seedSpawners();
    await updateSpawnerBoard(guild).catch(e => console.error(e.message));
    every(3_600_000, () => postSuggestion(guild));
    every(15_000, () => endGiveaways(client));
    every(60_000, () => checkTwitch(guild));
  });
  try {
    await client.login(DISCORD_TOKEN);
  } catch (e) {
    await client.destroy();
    if (!welcome || !/disallowed intents/i.test(e.message)) throw e;
    console.warn('„Server Members Intent“ ist im Discord Developer Portal aus: keine Willkommensnachrichten.');
    await start(false);
  }
}

// Die Meldung zu fehlenden Intents kommt auch als Verbindungsabbruch.
start(true).catch(e => { console.error(e.message); process.exit(1); });
