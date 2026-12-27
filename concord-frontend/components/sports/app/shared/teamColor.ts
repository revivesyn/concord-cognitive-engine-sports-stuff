import type { Side } from '../types';

/**
 * A team's own colour, made safe to put behind light text on a dark board:
 * near-black colours are lifted until you can see them, bright ones are held
 * back until the team's name still reads.
 */
const DARKEST = 0.05;
const BRIGHTEST = 0.2;

const channels = (hex: string) => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
const linear = (c: number) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
export const luminance = ([r, g, b]: number[]) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);

// ESPN files many clubs under raw screen colours like 0606fa. Take the glare off
// those by lifting the empty channels; real kit colours are left as they are.
const noGlare = (rgb: number[]) => (Math.max(...rgb) > 235 && Math.min(...rgb) < 20 ? rgb.map((c) => c * 0.7 + 38) : rgb);

export function teamColor(color: string | null | undefined): string | undefined {
  if (!color || !/^[0-9a-f]{6}$/i.test(color)) return undefined;
  let rgb = noGlare(channels(color));
  for (let i = 0; i < 40 && luminance(rgb) < DARKEST; i++) rgb = rgb.map((c) => c + (255 - c) * 0.06);
  for (let i = 0; i < 40 && luminance(rgb) > BRIGHTEST; i++) rgb = rgb.map((c) => c * 0.94);
  return `rgb(${rgb.map(Math.round).join(' ')})`;
}

/** A team's colour as its gear wears it in a lit picture: its own, with near-black lifted enough to show the shape. */
export function gearColor(hex: string | null | undefined): string {
  const rgb = /^[0-9a-f]{6}$/i.test(hex || '') ? noGlare(channels(hex!)) : [58, 70, 72];
  const lift = Math.max(0, 58 - Math.max(...rgb));
  return `rgb(${rgb.map((c) => Math.round(c + lift)).join(' ')})`;
}

/** Oklab, where the same distance looks like the same difference in any colour. */
function seen(hex: string): number[] {
  const [r, g, b] = channels(hex).map(linear);
  const l = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0514 * b), m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b), s = Math.cbrt(0.0883 * r + 0.2817 * g + 0.63 * b);
  return [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s];
}
/** Whether two teams' colours can be told apart at a glance: red and orange-red can't, dark green and navy can. */
export function apart(a?: string | null, b?: string | null): boolean {
  if (!a || !b) return true;
  const [x, y] = [seen(a), seen(b)];
  return Math.hypot(...x.map((v, i) => v - y[i])) > 0.08;
}

type Worn = Pick<Side, 'color'> & Partial<Pick<Side, 'alt'>>;
/** The colours the two sides wear: their own, unless they'd look alike. Then one changes, the visitors first. */
export function pairColors(away: Worn, home: Worn): [Side['color'], Side['color']] {
  if (apart(away.color, home.color)) return [away.color, home.color];
  if (away.alt && apart(away.alt, home.color)) return [away.alt, home.color];
  if (home.alt && apart(home.alt, away.color)) return [away.color, home.alt];
  return [null, home.color];
}
