import { isSafeImageUrl } from '../game-rules';

export interface PinterestPhotoResult {
  url: string;
  source: 'pinterest' | 'web';
}

export interface CuratedScenePin {
  universe: 'harry-potter' | 'celebrity' | 'twilight' | 'idol' | 'esports';
  tags: string[];
  url: string;
}

/**
 * Visually verified Pinterest aesthetic scene pool organized by universe and thematic tags.
 * Every URL has been verified to render cleanly and accurately depict its scene tags.
 */
export const CURATED_SCENE_PINS: CuratedScenePin[] = [
  // Harry Potter Universe
  {
    universe: 'harry-potter',
    tags: ['night', 'astronomy', 'tower', 'stars', 'sky', 'moon', 'midnight', 'castle', 'umbridge', 'decree', 'owlery', 'roof'],
    url: 'https://i.pinimg.com/originals/c2/f7/c6/c2f7c6a82f34bb3f3c9c96682e992687.jpg',
  },
  {
    universe: 'harry-potter',
    tags: ['astronomy', 'orrery', 'stars', 'planet', 'telescope', 'night', 'divination'],
    url: 'https://i.pinimg.com/originals/d1/44/8a/d1448a5ae68a3e22fbe9881c7439c029.jpg',
  },
  {
    universe: 'harry-potter',
    tags: ['slytherin', 'dungeon', 'common', 'green', 'emerald', 'draco', 'dorm'],
    url: 'https://i.pinimg.com/originals/2c/76/f6/2c76f65fc480108b8f09833807b722fb.jpg',
  },
  {
    universe: 'harry-potter',
    tags: ['slytherin', 'chandelier', 'dungeon', 'common', 'night', 'green'],
    url: 'https://i.pinimg.com/736x/76/80/0b/76800b969f7facd93377f5cd1c499b40.jpg',
  },
  {
    universe: 'harry-potter',
    tags: ['potions', 'apothecary', 'cauldron', 'bottles', 'snape', 'ingredients', 'brew', 'alchemy'],
    url: 'https://i.pinimg.com/736x/77/03/6c/77036c43c54f0fe9d6e5f39390775ee6.jpg',
  },
  {
    universe: 'harry-potter',
    tags: ['library', 'parchment', 'books', 'study', 'thunder', 'rain', 'window', 'homework', 'essay', 'exam', 'owl', 'charms', 'transfiguration'],
    url: 'https://i.pinimg.com/736x/48/a6/9e/48a69e3a2bb373e86aa21370fa83ed84.jpg',
  },
  {
    universe: 'harry-potter',
    tags: ['owl', 'hedwig', 'letter', 'mail', 'post', 'owlery', 'wax', 'seal', 'envelope'],
    url: 'https://i.pinimg.com/originals/0f/f5/34/0ff5344837b10e9bb821a0cdb6afad7c.jpg',
  },
  {
    universe: 'harry-potter',
    tags: ['quidditch', 'pitch', 'broom', 'practice', 'drills', 'training', 'match', 'seeker', 'hoops', 'morning', 'mist'],
    url: 'https://i.pinimg.com/736x/7c/34/49/7c34491a3250a393813b5d42c6583ad8.jpg',
  },
  {
    universe: 'harry-potter',
    tags: ['greathall', 'great hall', 'candles', 'feast', 'dinner', 'breakfast', 'ceiling', 'banquet', 'treacle'],
    url: 'https://i.pinimg.com/736x/f5/37/64/f537641d4ef73df08eefb55aaad6fede.jpg',
  },
  {
    universe: 'harry-potter',
    tags: ['lake', 'black lake', 'water', 'mist', 'fog', 'highlands', 'grounds', 'shore'],
    url: 'https://i.pinimg.com/736x/79/4d/6b/794d6b00ec2c736eb10159d45f84536c.jpg',
  },
  {
    universe: 'harry-potter',
    tags: ['butterbeer', 'hogsmeade', 'broomsticks', 'drink', 'pub', 'mug', 'weekend', 'cafe'],
    url: 'https://i.pinimg.com/originals/63/4b/7c/634b7ca7d85d25b0949aa34a68a9c7e6.jpg',
  },

  // Celebrity Universe
  {
    universe: 'celebrity',
    tags: ['rooftop', 'skyline', 'night', 'la', 'sunset', 'party', 'afterparty', 'penthouse', 'city'],
    url: 'https://i.pinimg.com/736x/1b/5d/81/1b5d8185d714ae804afc28e9cf15f9e0.jpg',
  },
  {
    universe: 'celebrity',
    tags: ['studio', 'camera', 'film', 'set', 'movie', 'clapperboard', 'shoot', 'premiere', 'carpet', 'director'],
    url: 'https://i.pinimg.com/736x/0a/a7/22/0aa722323e7d2a55a1c718332fcb6585.jpg',
  },
  {
    universe: 'celebrity',
    tags: ['script', 'scene', 'coffee', 'desk', 'rehearsal', 'lines', 'midnight', 'awake', 'reading'],
    url: 'https://i.pinimg.com/736x/d0/cf/0a/d0cf0a396a42b8f46cc8e800c6d10deb.jpg',
  },

  // Twilight Universe
  {
    universe: 'twilight',
    tags: ['forest', 'pines', 'fog', 'mist', 'woods', 'trees', 'rain', 'forks', 'olympic'],
    url: 'https://i.pinimg.com/736x/d8/f3/20/d8f320bbde267413affd45b6f947fbed.jpg',
  },
  {
    universe: 'twilight',
    tags: ['beach', 'driftwood', 'coast', 'ocean', 'la push', 'bonfire', 'waves', 'grey'],
    url: 'https://i.pinimg.com/736x/b1/c4/4f/b1c44ff1539ff0bdf447c903a3cf45ca.jpg',
  },
  {
    universe: 'twilight',
    tags: ['house', 'cabin', 'cullen', 'glass', 'rain', 'pour', 'window', 'home'],
    url: 'https://i.pinimg.com/736x/42/15/ed/4215ed15df24fb1b360323a7c7a52377.jpg',
  },

  // Neon Idol Academy
  {
    universe: 'idol',
    tags: ['dance', 'practice', 'mirror', 'choreo', 'studio', 'rehearsal', '4am', 'trainee', 'stage'],
    url: 'https://i.pinimg.com/736x/55/1f/9e/551f9e7f7018b9b4bc306e30a4d3520d.jpg',
  },
  {
    universe: 'idol',
    tags: ['vocal', 'booth', 'mic', 'microphone', 'recording', 'bridge', 'track', 'music', 'neon', 'demo'],
    url: 'https://i.pinimg.com/736x/e9/8f/88/e98f887815876243432174d9f7bfe418.jpg',
  },

  // Esports & Stream Hype
  {
    universe: 'esports',
    tags: ['arena', 'stage', 'lan', 'crowd', 'tournament', 'major', 'berlin', 'championship'],
    url: 'https://i.pinimg.com/736x/f2/ef/2b/f2ef2b8150164dd4ba71a367d41411fe.jpg',
  },
  {
    universe: 'esports',
    tags: ['stream', 'setup', 'gaming', 'desk', 'monitor', 'pc', 'chat', 'ranked', 'scrim', 'controller'],
    url: 'https://i.pinimg.com/originals/db/27/c4/db27c478ba498816495650ffd7e0b5f5.jpg',
  },
  {
    universe: 'esports',
    tags: ['neon', 'purple', 'dual', 'monitor', 'pc', 'stream', 'keyboard'],
    url: 'https://i.pinimg.com/736x/39/b3/1a/39b31a476efced3bdf9b4dbbe7277175.jpg',
  },
];

const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'over', 'before',
  'after', 'just', 'like', 'beats', 'still', 'aesthetic', 'pinterest', 'photo',
  'image', 'scene', 'hogwarts', 'harry', 'potter', 'universe', 'twilight',
  'celebrity', 'neon', 'idol', 'academy', 'esports', 'stream', 'hype',
]);

const BLOCKED_DOMAINS_OR_TERMS =
  /alamy|getty|shutterstock|istock|vecteezy|freepik|dreamstime|123rf|depositphotos|amazon\.|ebay\.|etsy\.|pinterest\.com\/_\/|clipart|vector|diagram|coloring.?page|merch|t-shirt|hoodie|sticker|logo/i;

function resolveUniverseKey(universeName = ''): CuratedScenePin['universe'] {
  const lower = universeName.toLowerCase();
  if (/celebrity|hollywood|actor|sunset|cannes/.test(lower)) return 'celebrity';
  if (/twilight|forks|cullen|push/.test(lower)) return 'twilight';
  if (/idol|seoul|kpop|gangnam/.test(lower)) return 'idol';
  if (/esport|lan|gaming|stream/.test(lower)) return 'esports';
  return 'harry-potter';
}

function tokenizeKeywords(text: string): string[] {
  return [...new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !STOPWORDS.has(w)),
  )];
}

/**
 * Picks the best visually verified Pinterest pin strictly within the active universe
 * by matching thematic tags against both the search query and caption text.
 */
export function pickBestCuratedScene(
  query: string,
  universeName = '',
  caption = '',
): string {
  const targetUniverse = resolveUniverseKey(universeName || query);
  const pool = CURATED_SCENE_PINS.filter((p) => p.universe === targetUniverse);
  const candidates = pool.length > 0 ? pool : CURATED_SCENE_PINS;

  const tokens = tokenizeKeywords(`${query} ${caption}`);
  let best = candidates[0];
  let bestScore = -1;

  for (const pin of candidates) {
    let score = 0;
    for (const token of tokens) {
      for (const tag of pin.tags) {
        if (tag === token) score += 3;
        else if (tag.includes(token) || token.includes(tag)) score += 1;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      best = pin;
    }
  }

  return best.url;
}

function scoreLiveResultMatch(
  title: string,
  imageUrl: string,
  tokens: string[],
  universeName: string,
): number {
  if (!isSafeImageUrl(imageUrl) || !imageUrl.startsWith('https://')) return -1;
  if (!/\.(jpe?g|png|webp)(\?|$)/i.test(imageUrl)) return -1;
  if (BLOCKED_DOMAINS_OR_TERMS.test(`${title} ${imageUrl}`)) return -1;

  const titleLower = title.toLowerCase();
  let score = 0;
  for (const t of tokens) {
    if (titleLower.includes(t)) score += 2;
  }

  // Universe alignment check so e.g. Hogwarts queries don't return modern office pics
  const uKey = resolveUniverseKey(universeName);
  if (uKey === 'harry-potter' && /modern|iphone|suv|office|fork|dairy|barn|wrestling|wwe/i.test(titleLower)) {
    return -1;
  }
  if (uKey === 'esports' && /wwe|wrestling|smackdown/i.test(titleLower)) {
    return -1;
  }
  if (imageUrl.includes('i.pinimg.com')) {
    score += 1;
  }
  return score;
}

async function queryDuckDuckGoImages(
  searchTerm: string,
  tokens: string[],
  universeName: string,
): Promise<PinterestPhotoResult[]> {
  try {
    const ua =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36';
    const pageRes = await fetch(
      `https://duckduckgo.com/?q=${encodeURIComponent(searchTerm)}&iax=images&ia=images`,
      { headers: { 'User-Agent': ua }, signal: AbortSignal.timeout(4000) },
    );
    if (!pageRes.ok) return [];
    const pageHtml = await pageRes.text();
    const vqd = pageHtml.match(/vqd=["']?([^"'&;]+)/)?.[1];
    if (!vqd) return [];

    const jsonRes = await fetch(
      `https://duckduckgo.com/i.js?l=us-en&o=json&q=${encodeURIComponent(searchTerm)}&vqd=${encodeURIComponent(vqd)}&f=,,,,,&p=1`,
      {
        headers: { 'User-Agent': ua, Referer: 'https://duckduckgo.com/' },
        signal: AbortSignal.timeout(4500),
      },
    );
    if (!jsonRes.ok || jsonRes.status === 202) return [];
    const data = (await jsonRes.json()) as {
      results?: Array<{ title?: string; image?: string }>;
    };
    const minScore = tokens.length > 0 ? 2 : 0;

    return (data.results ?? [])
      .map((r) => ({
        url: r.image ?? '',
        title: r.title ?? '',
        score: scoreLiveResultMatch(r.title ?? '', r.image ?? '', tokens, universeName),
      }))
      .filter((r) => r.score >= minScore)
      .sort((a, b) => b.score - a.score)
      .map((r) => ({
        url: r.url,
        source: r.url.includes('i.pinimg.com') ? ('pinterest' as const) : ('web' as const),
      }));
  } catch {
    return [];
  }
}

async function queryBingImagesStrict(
  searchTerm: string,
  tokens: string[],
  universeName: string,
): Promise<PinterestPhotoResult[]> {
  try {
    const searchUrl = `https://www.bing.com/images/search?q=${encodeURIComponent(searchTerm)}&first=1`;
    const res = await fetch(searchUrl, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) return [];
    const html = await res.text();
    const minRequiredScore = tokens.length >= 2 ? 4 : tokens.length === 1 ? 2 : 0;

    const scored: Array<{ url: string; score: number }> = [];
    for (const m of html.matchAll(/m="(\{[^"]+\})"/g)) {
      try {
        const obj = JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&')) as {
          murl?: string;
          t?: string;
          purl?: string;
        };
        const url = obj.murl ?? '';
        const title = `${obj.t ?? ''} ${obj.purl ?? ''}`;
        const score = scoreLiveResultMatch(title, url, tokens, universeName);
        if (score >= minRequiredScore) {
          scored.push({ url, score });
        }
      } catch {
        // Ignore malformed card JSON
      }
    }

    scored.sort((a, b) => b.score - a.score);
    const seen = new Set<string>();
    const results: PinterestPhotoResult[] = [];
    for (const item of scored) {
      if (seen.has(item.url)) continue;
      seen.add(item.url);
      results.push({
        url: item.url,
        source: item.url.includes('i.pinimg.com') ? 'pinterest' : 'web',
      });
    }
    return results;
  } catch {
    return [];
  }
}

export async function searchInternetPhotos(
  query: string,
  limit = 9,
  universeName = '',
  caption = '',
): Promise<PinterestPhotoResult[]> {
  const clean = query.trim().slice(0, 120);
  if (!clean) {
    const fallbackPool = CURATED_SCENE_PINS.filter(
      (p) => !universeName || p.universe === resolveUniverseKey(universeName),
    );
    return fallbackPool.slice(0, limit).map((p) => ({
      url: p.url,
      source: 'pinterest',
    }));
  }

  const tokens = tokenizeKeywords(`${clean} ${caption}`);
  const ddgTerm = `${clean} aesthetic pinterest`;

  // 1. Try DuckDuckGo first (strictly scored against topic tokens + universe)
  const ddgMatches = await queryDuckDuckGoImages(ddgTerm, tokens, universeName);
  if (ddgMatches.length > 0) {
    return ddgMatches.slice(0, limit);
  }

  // 2. Fallback to Bing strict title-matched query (rejecting off-topic SEO spam)
  const bingMatches = await queryBingImagesStrict(clean, tokens, universeName);
  if (bingMatches.length > 0) {
    return bingMatches.slice(0, limit);
  }

  // 3. Deterministic topic- and universe-matched curated Pinterest aesthetic fallback
  const bestCurated = pickBestCuratedScene(clean, universeName, caption);
  return [{ url: bestCurated, source: 'pinterest' }];
}

export async function fetchSingleInternetPhoto(
  query: string,
  universeName = '',
  caption = '',
): Promise<string> {
  const results = await searchInternetPhotos(query, 6, universeName, caption);
  const pin = results.find((r) => r.source === 'pinterest');
  if (pin) return pin.url;
  if (results[0]?.url) return results[0].url;
  return pickBestCuratedScene(query, universeName, caption);
}

export async function fetchMultipleInternetPhotos(
  query: string,
  count = 5,
  universeName = '',
  caption = '',
): Promise<string[]> {
  const results = await searchInternetPhotos(query, Math.max(count * 2, 12), universeName, caption);
  const urls: string[] = results.map((r) => r.url);
  while (urls.length < count) {
    urls.push(pickBestCuratedScene(query, universeName, caption));
  }
  return urls.slice(0, count);
}

