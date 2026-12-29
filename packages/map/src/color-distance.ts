// How far apart two colours look, colour blindness included. See docs/adr/0003-daltonisme.md.
type Triple = readonly [number, number, number];

/** Two colours seen together stay at least this far apart (OKLab ×100). */
export const MIN_COLOR_DISTANCE = 8;

/** Linear RGB as seen without colour blindness, then with protanopia and deuteranopia (Machado et al., 2009). */
const VISIONS: readonly (readonly [Triple, Triple, Triple])[] = [
  [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ],
  [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
];

const channels = (hex: string): Triple => {
  const at = (index: number) => parseInt(hex.slice(index, index + 2), 16);
  return [at(1), at(3), at(5)];
};

function linear(channel: number): number {
  const value = channel / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

const dot = (a: Triple, b: Triple) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

function oklab(rgb: Triple): Triple {
  const lms: Triple = [
    Math.cbrt(dot([0.4122214708, 0.5363325363, 0.0514459929], rgb)),
    Math.cbrt(dot([0.2119034982, 0.6806995451, 0.1073969566], rgb)),
    Math.cbrt(dot([0.0883024619, 0.2817188376, 0.6299787005], rgb)),
  ];
  return [
    dot([0.2104542553, 0.793617785, -0.0040720468], lms),
    dot([1.9779984951, -2.428592205, 0.4505937099], lms),
    dot([0.0259040371, 0.7827717662, -0.808675766], lms),
  ];
}

function linearRgb(hex: string): Triple {
  const [r, g, b] = channels(hex);
  return [linear(r), linear(g), linear(b)];
}

const clamp = (value: number) => Math.min(1, Math.max(0, value));

/** The distance between two `#rrggbb` colours (OKLab ×100), for whoever tells them apart the least. */
export function colorDistance(a: string, b: string): number {
  const [first, second] = [linearRgb(a), linearRgb(b)];
  const distances = VISIONS.map(([r, g, b]) => {
    const seen = (rgb: Triple) => oklab([clamp(dot(r, rgb)), clamp(dot(g, rgb)), clamp(dot(b, rgb))]);
    const [x, y] = [seen(first), seen(second)];
    return 100 * Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
  });
  return Math.min(...distances);
}

/** Perceived lightness, 0 (black) to 1 (white). */
export const lightness = (hex: string): number => oklab(linearRgb(hex))[0];

/** `hex` mixed with black (0) or white (255): the same hue, darker or lighter. */
export function mixed(hex: string, toward: 0 | 255, share: number): string {
  const mix = (channel: number) =>
    Math.round(channel * (1 - share) + toward * share)
      .toString(16)
      .padStart(2, "0");
  return `#${channels(hex).map(mix).join("")}`;
}
