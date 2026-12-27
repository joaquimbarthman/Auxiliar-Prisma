import fetch from "node-fetch";
import sharp from "sharp";

const IMAGE_HOSTS = new Set([
  "cdn.steamgriddb.com",
  "cdn2.steamgriddb.com",
  "images.igdb.com",
  "i.scdn.co",
]);
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_CACHE_ENTRIES = 100;
const SUCCESS_TTL = 24 * 60 * 60 * 1000;
const FAILURE_TTL = 60 * 1000;

function dominantColor(pixels) {
  const buckets = new Map();
  let dominant;
  for (let i = 0; i < pixels.length; i += 4) {
    const [r, g, b, alpha] = pixels.subarray(i, i + 4);
    if (alpha === 0) continue;

    // Group nearby RGB values so minor variations do not split the dominant color.
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { weight: 0, r: 0, g: 0, b: 0 };
      buckets.set(key, bucket);
    }
    bucket.weight += alpha;
    bucket.r += r * alpha;
    bucket.g += g * alpha;
    bucket.b += b * alpha;
    if (!dominant || bucket.weight > dominant.weight) dominant = bucket;
  }
  if (!dominant) return null;

  const hex = [dominant.r, dominant.g, dominant.b]
    .map((sum) => Math.round(sum / dominant.weight).toString(16).padStart(2, "0"))
    .join("");
  return `#${hex.toUpperCase()}`;
}

export function createImageColorService({ request = fetch } = {}) {
  const cache = new Map();
  const pending = new Map();

  async function extract(url) {
    const response = await request(url, {
      redirect: "error",
      signal: AbortSignal.timeout(2500),
      size: MAX_BYTES,
    });
    if (!response.ok || Number(response.headers.get("content-length")) > MAX_BYTES) {
      response.body?.destroy();
      return null;
    }

    const image = sharp(Buffer.from(await response.arrayBuffer()), {
      limitInputPixels: 16_000_000,
    });
    const { format } = await image.metadata();
    if (!["jpeg", "png", "webp", "avif", "heif", "gif"].includes(format)) return null;

    const pixels = await image
      .resize(96, 96, { fit: "inside", withoutEnlargement: true, kernel: "nearest" })
      .toColourspace("srgb")
      .ensureAlpha()
      .raw()
      .toBuffer();
    return dominantColor(pixels);
  }

  return async function getImageColor(imageUrl) {
    const url = URL.parse(imageUrl);
    if (!url || !IMAGE_HOSTS.has(url.hostname) || url.protocol !== "https:" ||
        url.port || url.username || url.password) {
      return null;
    }

    const cached = cache.get(imageUrl);
    if (cached && cached.expires > Date.now()) return cached.color;
    if (pending.has(imageUrl)) return pending.get(imageUrl);

    const lookup = extract(url)
      .catch(() => null)
      .then((color) => {
        cache.delete(imageUrl);
        cache.set(imageUrl, {
          color,
          expires: Date.now() + (color ? SUCCESS_TTL : FAILURE_TTL),
        });
        if (cache.size > MAX_CACHE_ENTRIES) cache.delete(cache.keys().next().value);
        return color;
      })
      .finally(() => pending.delete(imageUrl));
    pending.set(imageUrl, lookup);
    return lookup;
  };
}
