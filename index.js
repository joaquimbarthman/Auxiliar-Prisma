import "dotenv/config";
import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { createGameIconResolver } from "./game-icons.js";
import { createDiscordClient } from "./services/discord.js";
import { createGameMetadataService } from "./services/igdb.js";
import { initializeInstallationId } from "./storage/installation-id.js";
import { createVisitorStore } from "./storage/visitors.js";

const config = loadConfig();
const client = createDiscordClient();
const uidGeral = initializeInstallationId();
console.log("🔑 uidGeral ativo:", uidGeral);

const visitors = createVisitorStore({
  url: config.supabaseUrl,
  serviceRoleKey: config.supabaseServiceRoleKey,
  table: config.supabaseTable,
});
if (!visitors.enabled) {
  console.warn("⚠️ Supabase não configurado. Sistema de views indisponível.");
}

const app = createApp({
  config,
  uidGeral,
  visitors,
  activity: {
    client,
    serverId: config.discordServer,
    userId: config.discordUser,
    obterJogo: createGameMetadataService({
      clientId: config.twitchClient,
      clientSecret: config.twitchSecret,
    }),
    getGameIcon: createGameIconResolver({ apiKey: config.steamGridDbKey }),
  },
});

const PORT = config.port;

const server = app.listen(PORT, () => {
  console.log(`🌐 API online na porta ${PORT}!`);
});

server.on("error", (err) => {
  console.error(`Erro ao iniciar a API na porta ${PORT}:`, err.message);
  process.exitCode = 1;
});

function shutdown(signal) {
  console.log(`${signal} recebido. Encerrando o Auxiliar Prisma...`);
  client.destroy();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 5000).unref();
}

process.once("SIGINT", () => shutdown("SIGINT"));

process.once("SIGTERM", () => shutdown("SIGTERM"));

client.login(config.discordToken).catch((err) => {
  console.error("Erro ao conectar o bot ao Discord:", err.message);
  server.close();
  process.exitCode = 1;
});
