/**
 * Deterministic editorial monogram & scenic SVG data URI generators.
 * Zero external image host dependencies (never breaks in sandboxed environments).
 */

export function makePortraitSvg(
  initials: string,
  bgStart: string,
  bgEnd: string,
  accent: string,
): string {
  const safeInitials = initials.slice(0, 2).toUpperCase();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="240" height="240">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${bgStart}"/>
        <stop offset="100%" stop-color="${bgEnd}"/>
      </linearGradient>
    </defs>
    <rect width="240" height="240" fill="url(#g)"/>
    <circle cx="120" cy="96" r="42" fill="${accent}" fill-opacity="0.22"/>
    <path d="M52 220 C52 168 188 168 188 220" fill="${accent}" fill-opacity="0.18"/>
    <circle cx="120" cy="120" r="96" fill="none" stroke="${accent}" stroke-opacity="0.25" stroke-width="1.5"/>
    <text x="120" y="132" text-anchor="middle" font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-weight="700" font-size="56" letter-spacing="2" fill="#FFFFFF">${safeInitials}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function makeSceneSvg(
  title: string,
  subtitle: string,
  c1: string,
  c2: string,
  accent: string,
): string {
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500" width="800" height="500">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${c1}"/>
        <stop offset="100%" stop-color="${c2}"/>
      </linearGradient>
    </defs>
    <rect width="800" height="500" fill="url(#bg)"/>
    <circle cx="640" cy="120" r="140" fill="${accent}" fill-opacity="0.16"/>
    <circle cx="170" cy="390" r="190" fill="${accent}" fill-opacity="0.10"/>
    <rect x="44" y="44" width="712" height="412" fill="none" stroke="#FFFFFF" stroke-opacity="0.14" stroke-width="1.5"/>
    <text x="72" y="340" font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-weight="700" font-size="38" fill="#FFFFFF">${esc(title)}</text>
    <text x="72" y="384" font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-weight="400" font-size="20" fill="#E2E8F0">${esc(subtitle)}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const BUILTIN_PORTRAITS: Array<{ label: string; url: string }> = [
  { label: 'Amber Transfer (Lead)', url: '/images/portrait_protagonist.jpg' },
  { label: 'Harry Gen-Z Portrait', url: '/images/portrait_harry_genz.jpg' },
  { label: 'Draco Editorial Portrait', url: '/images/portrait_draco_genz.jpg' },
  { label: 'Remus Study Portrait', url: '/images/portrait_remus_lore.jpg' },
  { label: 'Obsidian & Gold Monogram', url: makePortraitSvg('EV', '#18181B', '#312E81', '#F59E0B') },
  { label: 'Emerald Manor Crest', url: makePortraitSvg('DM', '#064E3B', '#0F172A', '#34D399') },
  { label: 'Crimson Chaser Crest', url: makePortraitSvg('GW', '#7F1D1D', '#1E1B4B', '#FB7185') },
  { label: 'Silver Press Seal', url: makePortraitSvg('PR', '#1E293B', '#0F172A', '#94A3B8') },
  { label: 'Neon Seoul Stage', url: makePortraitSvg('NI', '#311042', '#0F172A', '#EC4899') },
  { label: 'Forks Mist Silhouette', url: makePortraitSvg('TW', '#1E3A3A', '#0B132B', '#67E8F9') },
];
