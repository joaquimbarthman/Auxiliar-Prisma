import { fetchWithTimeout } from "./http.js";

export function createGameMetadataService({ clientId, clientSecret }) {
  const jogoCache = new Map();
  const consultasPendentes = new Map();
  let twitchTokenCache = null;

  function escapeIgdb(value) {
    return String(value).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  }

  async function gerarTokenTwitch() {
    const agora = Date.now();
    if (twitchTokenCache && twitchTokenCache.expiresAt > agora) {
      return twitchTokenCache.accessToken;
    }
    if (!clientId || !clientSecret) {
      throw new Error("Credenciais da Twitch nao configuradas");
    }
    const res = await fetchWithTimeout("https://id.twitch.tv/oauth2/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        grant_type: "client_credentials",
      }),
    });
    if (!res.ok) {
      throw new Error(`Twitch OAuth respondeu com status ${res.status}`);
    }
    const json = await res.json();
    if (!json.access_token) {
      throw new Error("Twitch OAuth nao retornou um token");
    }
    twitchTokenCache = {
      accessToken: json.access_token,
      expiresAt: agora + Math.max((json.expires_in || 3600) - 60, 60) * 1000,
    };
    return twitchTokenCache.accessToken;
  }

  async function buscarDadosDoJogo(nomeDoJogo, accessToken) {
    const nomeSeguro = escapeIgdb(nomeDoJogo);
    async function buscar(query) {
      const res = await fetchWithTimeout("https://api.igdb.com/v4/games", {
        method: "POST",
        headers: {
          "Client-ID": clientId,
          Authorization: `Bearer ${accessToken}`,
          Accept: "application/json",
        },
        body: query,
      });
      if (!res.ok) {
        throw new Error(`IGDB respondeu com status ${res.status}`);
      }
      return await res.json();
    }
    let resultados = await buscar(`
        fields
          name,
          cover.url,
          involved_companies.developer,
          involved_companies.company.name,
          first_release_date;
        where name = "${nomeSeguro}";
        sort first_release_date desc;
        limit 1;
      `);
    if (!resultados.length) {
      resultados = await buscar(`
          search "${nomeSeguro}";
          fields
            name,
            cover.url,
            involved_companies.developer,
            involved_companies.company.name,
            first_release_date;
          where name ~ *"${nomeSeguro}"*;
          limit 1;
        `);
    }
    return resultados[0] || null;
  }

  async function consultarJogo(nomeDoJogo, agora) {
    let dados;
    try {
      const token = await gerarTokenTwitch();
      dados = await buscarDadosDoJogo(nomeDoJogo, token);
    } catch (err) {
      console.error(`Erro ao consultar o jogo "${nomeDoJogo}":`, err.message);
      return null;
    }
    if (!dados) {
      return null;
    }
    const capa = dados.cover?.url
      ? `https:${dados.cover.url.replace("t_thumb", "t_cover_big")}`
      : null;
    const desenvolvedor = dados.involved_companies
      ?.find((company) => company.developer === true)?.company.name;
    const resultado = {
      capa,
      desenvolvedor,
      timestamp: agora,
    };
    jogoCache.set(nomeDoJogo, resultado);
    if (jogoCache.size > 100) {
      const primeiroItem = jogoCache.keys().next().value;
      jogoCache.delete(primeiroItem);
    }
    return resultado;
  }

  function obterJogo(nomeDoJogo) {
    const agora = Date.now();
    const cache = jogoCache.get(nomeDoJogo);
    if (cache && agora - cache.timestamp < 600000) {
      return cache;
    }

    const consultaPendente = consultasPendentes.get(nomeDoJogo);
    if (consultaPendente) return consultaPendente;

    const consulta = consultarJogo(nomeDoJogo, agora)
      .finally(() => consultasPendentes.delete(nomeDoJogo));
    consultasPendentes.set(nomeDoJogo, consulta);
    return consulta;
  }

  return obterJogo;
}
