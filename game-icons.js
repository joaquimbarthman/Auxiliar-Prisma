import { setTimeout as delay } from "node:timers/promises";

const API_BASE = "https://www.steamgriddb.com/api/v2";
const ICON_FILTERS = "?types=static&nsfw=false&humor=false";
const FOUND_TTL = 24 * 60 * 60 * 1000;
const MISSING_TTL = 10 * 60 * 1000;
const MAX_ENTRIES = 100;

function normalizeName(name) {
  return name
    .replace(/[™®©℠]/gu, "")
    .normalize("NFKC")
    .toLowerCase()
    .trim()
    .replace(/\s+/gu, " ");
}

function httpsUrl(value) {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password
      ? url.href
      : null;
  } catch {
    return null;
  }
}

function selectIcon(icons) {
  let bestUrl = null;
  let bestRank = -1;
  for (const icon of icons) {
    if (!icon || !(icon.width > 0) || icon.width !== icon.height ||
        icon.animated || icon.type === "animated" || icon.mime === "image/gif") {
      continue;
    }
    const url = httpsUrl(icon.url);
    if (!url) continue;

    const preferredFormat = ["image/png", "image/webp"].includes(icon.mime);
    const rank = Number(preferredFormat) + 2 * Number(icon.transparent === true);
    if (rank > bestRank) {
      bestUrl = url;
      bestRank = rank;
    }
  }
  return bestUrl;
}

export function createGameIconResolver({ apiKey, request = fetch, now = Date.now }) {
  const cache = new Map();
  const pending = new Map();

  async function query(path) {
    const response = await request(`${API_BASE}${path}`, {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(3000),
      redirect: "error",
    });
    if (response.status === 429 || response.status >= 500) {
      throw new Error(`SteamGridDB returned HTTP ${response.status}`);
    }
    if (!response.ok) return [];
    const { success, data } = await response.json();
    return success && Array.isArray(data) ? data : [];
  }

  async function findIconWithRetries(name, normalized, steamId) {
    for (let attempt = 1; attempt <= 3; attempt++) {
      const url = await findIcon(name, normalized, steamId).catch(() => null);
      if (url || attempt === 3) return url;
      await delay(250 * attempt);
    }
  }

  async function findIcon(name, normalized, steamId) {
    if (steamId) {
      return selectIcon(await query(`/icons/steam/${steamId}${ICON_FILTERS}`));
    }

    const results = await query(`/search/autocomplete/${encodeURIComponent(name)}`);
    const matches = results.filter((game) =>
      typeof game?.name === "string" && normalizeName(game.name) === normalized
    );
    const [match] = matches;
    if (matches.length !== 1 || !Number.isSafeInteger(match.id) || match.id < 1) {
      return null;
    }
    return selectIcon(await query(`/icons/game/${match.id}${ICON_FILTERS}`));
  }

  return function getGameIcon(game) {
    if (!apiKey) return null;

    // Discord applicationId belongs to Discord, not Steam.
    const steamAppId = String(game.steamAppId ?? "");
    const steamId = /^[1-9]\d*$/.test(steamAppId) ? steamAppId : null;
    const normalized = normalizeName(game.name);
    if (!steamId && !normalized) return null;
    const key = steamId ? `steam:${steamId}` : `name:${normalized}`;
    const cached = cache.get(key);
    if (cached && cached.expires > now()) return cached.url;
    if (pending.has(key)) return pending.get(key);

    const lookup = findIconWithRetries(game.name, normalized, steamId)
      .then((url) => {
        cache.delete(key);
        cache.set(key, { url, expires: now() + (url ? FOUND_TTL : MISSING_TTL) });
        if (cache.size > MAX_ENTRIES) cache.delete(cache.keys().next().value);
        return url;
      })
      .finally(() => pending.delete(key));
    pending.set(key, lookup);
    return lookup;
  };
}

