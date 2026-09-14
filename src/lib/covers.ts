/**
 * Generated artwork: deterministic, dependency-free SVG covers.
 * Same id always renders the same image (stable across reloads, no network).
 */

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

const PALETTES: [string, string, string][] = [
  ['#2b2416', '#6b5416', '#e8b73a'], // amber night
  ['#1d2530', '#2f4a5e', '#7fb4c9'], // steel blue
  ['#26211d', '#54453a', '#c9a37f'], // warm taupe
  ['#20241f', '#3c5240', '#8fbd93'], // sage
  ['#2a1e22', '#5d3b47', '#d492a8'], // plum
  ['#22242c', '#454a63', '#9aa3d1'], // indigo
];

/** Abstract building-skyline cover for a property. */
export function propertyCover(seed: string): string {
  const h = hash(seed);
  const [bg1, bg2, accent] = PALETTES[h % PALETTES.length];
  const w = 640;
  const height = 320;

  // Pseudo-random building strip from the seed
  let x = 0;
  const buildings: string[] = [];
  let i = 0;
  while (x < w) {
    const bw = 34 + ((h >> (i * 3)) % 52);
    const bh = 70 + ((h >> (i * 5 + 2)) % 150);
    const shade = 0.25 + (((h >> (i * 2)) % 5) / 10);
    buildings.push(
      `<rect x="${x}" y="${height - bh}" width="${bw}" height="${bh}" fill="#000" opacity="${shade.toFixed(2)}"/>`,
    );
    // windows
    for (let wy = height - bh + 12; wy < height - 14; wy += 18) {
      for (let wx = x + 6; wx < x + bw - 8; wx += 14) {
        if (((h >> (wx + wy)) & 3) === 0) {
          buildings.push(`<rect x="${wx}" y="${wy}" width="6" height="9" fill="${accent}" opacity="0.55"/>`);
        }
      }
    }
    x += bw + 6;
    i += 1;
    if (i > 24) break;
  }

  const sunX = 80 + (h % (w - 160));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${height}" viewBox="0 0 ${w} ${height}">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${bg1}"/>
      <stop offset="100%" stop-color="${bg2}"/>
    </linearGradient>
    <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
      <stop offset="55%" stop-color="#000" stop-opacity="0"/>
      <stop offset="100%" stop-color="#000" stop-opacity="0.55"/>
    </linearGradient>
  </defs>
  <rect width="${w}" height="${height}" fill="url(#g)"/>
  <circle cx="${sunX}" cy="${86 + (h % 40)}" r="34" fill="${accent}" opacity="0.85"/>
  <circle cx="${sunX}" cy="${86 + (h % 40)}" r="52" fill="${accent}" opacity="0.18"/>
  ${buildings.join('\n  ')}
  <rect width="${w}" height="${height}" fill="url(#fade)"/>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/** Soft avatar gradient with initials baked in (used when no photo). */
export function avatarArt(seed: string, initials: string): string {
  const h = hash(seed);
  const [bg1, bg2, accent] = PALETTES[h % PALETTES.length];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0%" stop-color="${bg2}"/><stop offset="100%" stop-color="${bg1}"/>
  </linearGradient></defs>
  <rect width="96" height="96" rx="48" fill="url(#g)"/>
  <circle cx="70" cy="24" r="20" fill="${accent}" opacity="0.25"/>
  <text x="48" y="60" text-anchor="middle" font-family="Inter,sans-serif" font-size="34" font-weight="700" fill="${accent}">${initials}</text>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/** Wide brand banner for dashboards/settings headers. */
export function bannerArt(seed: string): string {
  const h = hash(seed);
  const [bg1, bg2, accent] = PALETTES[(h + 3) % PALETTES.length];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="240" viewBox="0 0 1200 240">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0%" stop-color="${bg1}"/><stop offset="60%" stop-color="${bg2}"/><stop offset="100%" stop-color="${bg1}"/>
  </linearGradient></defs>
  <rect width="1200" height="240" fill="url(#g)"/>
  <path d="M0 240 L0 170 L90 170 L90 120 L180 120 L180 160 L280 160 L280 90 L330 90 L330 60 L380 60 L380 90 L430 90 L430 150 L560 150 L560 110 L660 110 L660 140 L780 140 L780 80 L850 80 L850 120 L960 120 L960 150 L1080 150 L1080 110 L1200 110 L1200 240 Z" fill="#000" opacity="0.35"/>
  <circle cx="${180 + (h % 800)}" cy="70" r="26" fill="${accent}" opacity="0.8"/>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
