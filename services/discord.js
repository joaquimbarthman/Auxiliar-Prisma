import { Client, Events, GatewayIntentBits, Partials } from "discord.js";

export function createDiscordClient() {
  const client = new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMembers,
      GatewayIntentBits.GuildPresences,
    ],
    partials: [Partials.Channel],
  });

  client.once(Events.ClientReady, () => {
    console.log(`🤖 Bot online como ${client.user.tag}!`);
  });

  return client;
}
