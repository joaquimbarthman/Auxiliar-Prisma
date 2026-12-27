import { statusLimiter } from "../security.js";
import { createImageColorService } from "../services/image-color.js";

export function registerStatusRoute(
  app,
  {
    client,
    serverId,
    userId,
    obterJogo,
    getGameIcon,
    getImageColor = createImageColorService(),
  },
) {
  let ultimoJogo = "";
  let tempoInicioJogo = "";
  let ultimaMusica = "";

  let ultimaAtividadeGenero = "";

  let ultimaAtividadeImagem = "";

  let ultimaAtividadeNome = "";

  let ultimaAtividadeProdutor = "";

  let ultimaAtividadeHora = "";

  let ultimaAtividadeLink = "";

  app.get("/api/status", statusLimiter, async (req, res) => {
    const requestTimestamp = Date.now();
    async function respondWithColor(activity) {
      return res.json({ ...activity, cor: await getImageColor(activity.img) });
    }

    try {
      if (!client.isReady()) {
        return res.status(503).json({
          error: "Bot ainda não está conectado ao Discord",
          timestamp: requestTimestamp,
        });
      }

      const guild = await client.guilds.fetch(serverId);
      const member = await guild.members.fetch(userId).catch(() => null);
      if (!member || !member.user) {
        return res.status(503).json({
          error: "Usuário não encontrado ou bot não tem acesso.",
          timestamp: requestTimestamp,
        });
      }

      const user = member.user;
      const presence = member.presence || {};
      const activities = presence.activities || [];
      const status = presence.status || "offline";
      const avatar = user.displayAvatarURL({
        format: "png",
        size: 256,
      });

      let decoration = null;
      if (user.avatarDecorationData) {
        const asset = user.avatarDecorationData.asset;
        const params = asset.startsWith("a_")
          ? "size=240"
          : "size=240&passthrough=false";
        decoration = `https://cdn.discordapp.com/avatar-decoration-presets/${asset}.png?${params}`;
      }

      const jogo = activities.find((a) => a.type === 0);
      const spotify = activities.find((a) => a.name === "Spotify");
      const base = {
        timestamp: requestTimestamp,
        avatar,
        decoration,
        status,
        additional: jogo && spotify ? 1 : 0,
      };

      if (jogo) {
        const initialIcon = getGameIcon(jogo);
        const detalhes = await obterJogo(jogo.name);
        const icon = initialIcon === undefined ? getGameIcon(jogo) : initialIcon;
        const imagem = icon ?? detalhes?.capa ?? null;
        if (jogo.name !== ultimoJogo) {
          ultimoJogo = jogo.name;
          tempoInicioJogo = jogo.timestamps?.start || Date.now();
        }
        ultimaAtividadeGenero = "jogo";
        ultimaAtividadeImagem = imagem;
        ultimaAtividadeNome = jogo.name;
        ultimaAtividadeProdutor = detalhes?.desenvolvedor || null;
        ultimaAtividadeLink = null;
        return await respondWithColor({
          ...base,
          type: 1,
          name: jogo.name,
          time: tempoInicioJogo,
          developers: detalhes?.desenvolvedor || [],
          img: imagem,
        });
      }

      if (ultimoJogo) {
        ultimaAtividadeHora = Date.now();
      }
      ultimoJogo = "";
      tempoInicioJogo = "";

      if (spotify) {
        const comecoMusica = spotify.timestamps?.start
          ? typeof spotify.timestamps.start === "number"
            ? spotify.timestamps.start
            : new Date(spotify.timestamps.start).getTime()
          : Date.now();
        const nomeMusica = spotify.details;
        const artistaMusica = spotify.state;
        const imagemMusica = spotify.assets?.largeImage
          ? `https://i.scdn.co/image/${spotify.assets.largeImage.replace(
              "spotify:",
              "",
            )}`
          : null;
        const linkMusica = `https://open.spotify.com/track/${spotify.syncId}`;
        ultimaMusica = nomeMusica;
        ultimaAtividadeGenero = "musica";
        ultimaAtividadeImagem = imagemMusica;
        ultimaAtividadeNome = nomeMusica;
        ultimaAtividadeProdutor = artistaMusica;
        ultimaAtividadeLink = linkMusica;
        return await respondWithColor({
          ...base,
          type: 2,
          name: nomeMusica,
          artist: artistaMusica,
          time:
            spotify.timestamps?.end && spotify.timestamps?.start
              ? spotify.timestamps.end - spotify.timestamps.start
              : null,
          startTime: comecoMusica,
          img: imagemMusica,
          link: linkMusica,
        });
      }

      if (ultimaMusica) {
        ultimaAtividadeHora = Date.now();
      }
      ultimaMusica = "";

      return await respondWithColor({
        ...base,
        type: 0,
        genre: ultimaAtividadeGenero,
        img: ultimaAtividadeImagem,
        name: ultimaAtividadeNome,
        producer: ultimaAtividadeProdutor,
        time: ultimaAtividadeHora,
        link: ultimaAtividadeLink,
      });
    } catch (err) {
      console.error("Erro na rota /api/status:", err);
      return res.status(500).json({
        error: "Erro interno ao buscar status",
        timestamp: requestTimestamp,
      });
    }
  });
}
