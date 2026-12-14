#!/usr/bin/env node
// SPDX-License-Identifier: MIT
/**
 * Build the cross-brand bead colour crosswalk.
 *
 * For every colour in every supported brand palette, finds the perceptually
 * closest colour in each other brand using CIEDE2000, and emits the result as
 * JSON and CSV.
 *
 * Usage:
 *   node build-color-crosswalk.mjs --out <dir>
 *   node build-color-crosswalk.mjs --palettes palettes.json --out <dir>
 *
 * --palettes accepts either a directory of per-brand palette files or a single
 * published palettes.json, so the dataset can be reproduced from the public
 * release alone.
 *
 * The CIEDE2000 implementation is validated on startup against the reference
 * test vectors from Sharma, Wu & Dalal (2005); the script refuses to emit if
 * any pair is off by more than 1e-4.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));

// ---------------------------------------------------------------- colour math

/** sRGB hex → CIELAB (D65, 2° observer). */
function hexToLab(hex) {
  const h = hex.replace('#', '');
  const srgb = [0, 2, 4].map((i) => Number.parseInt(h.slice(i, i + 2), 16) / 255);
  // sRGB companding → linear
  const lin = srgb.map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const [r, g, b] = lin;
  // linear sRGB → XYZ (D65)
  const x = r * 0.4124564 + g * 0.3575761 + b * 0.1804375;
  const y = r * 0.2126729 + g * 0.7151522 + b * 0.072175;
  const z = r * 0.0193339 + g * 0.119192 + b * 0.9503041;
  // XYZ → Lab, normalised to the D65 white point
  const wp = [0.95047, 1.0, 1.08883];
  const f = [x / wp[0], y / wp[1], z / wp[2]].map((t) =>
    t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27) * t / 116 + 16 / 116,
  );
  return [116 * f[1] - 16, 500 * (f[0] - f[1]), 200 * (f[1] - f[2])];
}

const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;

/** CIEDE2000 colour difference (kL = kC = kH = 1). */
function ciede2000([L1, a1, b1], [L2, a2, b2]) {
  const C1 = Math.hypot(a1, b1);
  const C2 = Math.hypot(a2, b2);
  const Cbar = (C1 + C2) / 2;
  const G = 0.5 * (1 - Math.sqrt(Cbar ** 7 / (Cbar ** 7 + 25 ** 7)));
  const ap1 = (1 + G) * a1;
  const ap2 = (1 + G) * a2;
  const Cp1 = Math.hypot(ap1, b1);
  const Cp2 = Math.hypot(ap2, b2);

  const hp = (b, ap) => {
    if (b === 0 && ap === 0) return 0;
    const h = deg(Math.atan2(b, ap));
    return h >= 0 ? h : h + 360;
  };
  const hp1 = hp(b1, ap1);
  const hp2 = hp(b2, ap2);

  const dLp = L2 - L1;
  const dCp = Cp2 - Cp1;

  let dhp;
  if (Cp1 * Cp2 === 0) dhp = 0;
  else if (Math.abs(hp2 - hp1) <= 180) dhp = hp2 - hp1;
  else if (hp2 - hp1 > 180) dhp = hp2 - hp1 - 360;
  else dhp = hp2 - hp1 + 360;
  const dHp = 2 * Math.sqrt(Cp1 * Cp2) * Math.sin(rad(dhp) / 2);

  const Lbar = (L1 + L2) / 2;
  const Cpbar = (Cp1 + Cp2) / 2;

  let hpbar;
  if (Cp1 * Cp2 === 0) hpbar = hp1 + hp2;
  else if (Math.abs(hp1 - hp2) <= 180) hpbar = (hp1 + hp2) / 2;
  else if (hp1 + hp2 < 360) hpbar = (hp1 + hp2 + 360) / 2;
  else hpbar = (hp1 + hp2 - 360) / 2;

  const T =
    1 -
    0.17 * Math.cos(rad(hpbar - 30)) +
    0.24 * Math.cos(rad(2 * hpbar)) +
    0.32 * Math.cos(rad(3 * hpbar + 6)) -
    0.2 * Math.cos(rad(4 * hpbar - 63));

  const dTheta = 30 * Math.exp(-(((hpbar - 275) / 25) ** 2));
  const RC = 2 * Math.sqrt(Cpbar ** 7 / (Cpbar ** 7 + 25 ** 7));
  const SL = 1 + (0.015 * (Lbar - 50) ** 2) / Math.sqrt(20 + (Lbar - 50) ** 2);
  const SC = 1 + 0.045 * Cpbar;
  const SH = 1 + 0.015 * Cpbar * T;
  const RT = -Math.sin(rad(2 * dTheta)) * RC;

  return Math.sqrt(
    (dLp / SL) ** 2 + (dCp / SC) ** 2 + (dHp / SH) ** 2 + RT * (dCp / SC) * (dHp / SH),
  );
}

// ------------------------------------------------------------------ self-test

/** Reference pairs from Sharma, Wu & Dalal (2005), "The CIEDE2000 Color-
 *  Difference Formula: Implementation Notes...". These are the cases that
 *  catch the usual hue-wraparound and RT-term mistakes. */
const SHARMA = [
  [[50, 2.6772, -79.7751], [50, 0, -82.7485], 2.0425],
  [[50, 3.1571, -77.2803], [50, 0, -82.7485], 2.8615],
  [[50, 2.8361, -74.02], [50, 0, -82.7485], 3.4412],
  [[50, -1.3802, -84.2814], [50, 0, -82.7485], 1.0],
  [[50, -1.1848, -84.8006], [50, 0, -82.7485], 1.0],
  [[50, -0.9009, -85.5211], [50, 0, -82.7485], 1.0],
  [[50, 0, 0], [50, -1, 2], 2.3669],
  [[50, -1, 2], [50, 0, 0], 2.3669],
  [[50, 2.49, -0.001], [50, -2.49, 0.0009], 7.1792],
  [[50, 2.49, -0.001], [50, -2.49, 0.001], 7.1792],
  [[50, 2.49, -0.001], [50, -2.49, 0.0011], 7.2195],
  [[50, 2.49, -0.001], [50, -2.49, 0.0012], 7.2195],
  [[50, -0.001, 2.49], [50, 0.0009, -2.49], 4.8045],
  [[50, -0.001, 2.49], [50, 0.001, -2.49], 4.8045],
  [[50, -0.001, 2.49], [50, 0.0011, -2.49], 4.7461],
  [[50, 2.5, 0], [50, 0, -2.5], 4.3065],
  [[50, 2.5, 0], [73, 25, -18], 27.1492],
  [[50, 2.5, 0], [61, -5, 29], 22.8977],
  [[50, 2.5, 0], [56, -27, -3], 31.903],
  [[50, 2.5, 0], [58, 24, 15], 19.4535],
  [[50, 2.5, 0], [50, 3.1736, 0.5854], 1.0],
  [[50, 2.5, 0], [50, 3.2972, 0], 1.0],
  [[50, 2.5, 0], [50, 1.8634, 0.5757], 1.0],
  [[50, 2.5, 0], [50, 3.2592, 0.335], 1.0],
  [[60.2574, -34.0099, 36.2677], [60.4626, -34.1751, 39.4387], 1.2644],
  [[63.0109, -31.0961, -5.8663], [62.8187, -29.7946, -4.0864], 1.263],
  [[61.2901, 3.7196, -5.3901], [61.4292, 2.248, -4.962], 1.8731],
  [[35.0831, -44.1164, 3.7933], [35.0232, -40.0716, 1.5901], 1.8645],
  [[22.7233, 20.0904, -46.694], [23.0331, 14.973, -42.5619], 2.0373],
  [[36.4612, 47.858, 18.3852], [36.2715, 50.5065, 21.2231], 1.4146],
  [[90.8027, -2.0831, 1.441], [91.1528, -1.6435, 0.0447], 1.4441],
  [[90.9257, -0.5406, -0.9208], [88.6381, -0.8985, -0.7239], 1.5381],
  [[6.7747, -0.2908, -2.4247], [5.8714, -0.0985, -2.2286], 0.6377],
  [[2.0776, 0.0795, -1.135], [0.9033, -0.0636, -0.5514], 0.9082],
];

function selfTest() {
  const bad = SHARMA.map(([p, q, want], i) => ({ i, want, got: ciede2000(p, q) })).filter(
    (r) => Math.abs(r.got - r.want) > 1e-4,
  );
  if (bad.length) {
    for (const r of bad) {
      console.error(`  pair ${r.i + 1}: expected ${r.want}, got ${r.got.toFixed(4)}`);
    }
    throw new Error(`CIEDE2000 self-test failed on ${bad.length}/${SHARMA.length} pairs`);
  }
  console.log(`CIEDE2000 self-test passed (${SHARMA.length}/${SHARMA.length} Sharma pairs)`);
}

// ------------------------------------------------------------------- dataset

/** Perceptual bands. ΔE00 ≈ 1 is the just-noticeable difference for a trained
 *  observer viewing adjacent patches; loose beads sitting apart in a pattern
 *  tolerate a good deal more than that. */
function band(dE) {
  if (dE < 1) return 'identical';
  if (dE < 2) return 'excellent';
  if (dE < 5) return 'good';
  if (dE < 10) return 'fair';
  return 'poor';
}

const withLab = (p) => ({ ...p, colors: p.colors.map((c) => ({ ...c, lab: hexToLab(c.hex) })) });

/** Accepts a directory of per-brand palette files, or a published palettes.json. */
function loadPalettes(src) {
  if (statSync(src).isDirectory()) {
    return readdirSync(src)
      .filter((f) => f.endsWith('.json'))
      .map((f) => {
        const p = JSON.parse(readFileSync(join(src, f), 'utf8'));
        return withLab({
          brand: p.brand,
          displayName: p.displayName,
          size: p.size,
          diameterMm: p.diameter_mm,
          url: p.url,
          colors: p.colors,
        });
      })
      .sort((a, b) => a.brand.localeCompare(b.brand));
  }
  const doc = JSON.parse(readFileSync(src, 'utf8'));
  const meta = Object.fromEntries(doc.brands.map((b) => [b.brand, b]));
  return Object.entries(doc.palettes)
    .map(([brand, colors]) => withLab({ ...meta[brand], brand, colors }))
    .sort((a, b) => a.brand.localeCompare(b.brand));
}

function defaultPaletteSource() {
  for (const p of [
    join(HERE, '..', 'data', 'palettes'), // in the app repo
    join(HERE, 'palettes.json'), // beside a published release
  ]) {
    if (existsSync(p)) return resolve(p);
  }
  throw new Error('No palette source found; pass --palettes <dir|palettes.json>');
}

function nearest(lab, palette) {
  let best = null;
  let bestD = Number.POSITIVE_INFINITY;
  for (const c of palette.colors) {
    const d = ciede2000(lab, c.lab);
    if (d < bestD) {
      bestD = d;
      best = c;
    }
  }
  return { code: best.code, name: best.name, hex: best.hex, deltaE: Math.round(bestD * 1e4) / 1e4 };
}

function main() {
  const arg = (name) => {
    const i = process.argv.indexOf(name);
    return i > -1 ? process.argv[i + 1] : undefined;
  };
  const outDir = resolve(arg('--out') ?? join(HERE, '..', 'crosswalk-dist'));
  const src = arg('--palettes') ? resolve(arg('--palettes')) : defaultPaletteSource();

  selfTest();
  const palettes = loadPalettes(src);
  console.log(
    `Loaded ${palettes.length} palettes, ${palettes.reduce((n, p) => n + p.colors.length, 0)} colours`,
  );

  const brands = palettes.map((p) => ({
    brand: p.brand,
    displayName: p.displayName,
    size: p.size,
    diameterMm: p.diameterMm,
    url: p.url,
    count: p.colors.length,
  }));

  const crosswalk = {};
  const rows = [];
  const histogram = {};

  for (const src of palettes) {
    crosswalk[src.brand] = {};
    for (const c of src.colors) {
      const matches = {};
      for (const dst of palettes) {
        if (dst.brand === src.brand) continue;
        const m = nearest(c.lab, dst);
        matches[dst.brand] = m;
        const q = band(m.deltaE);
        histogram[q] = (histogram[q] ?? 0) + 1;
        rows.push([
          src.brand,
          c.code,
          c.name,
          c.hex,
          dst.brand,
          m.code,
          m.name,
          m.hex,
          m.deltaE.toFixed(4),
          q,
        ]);
      }
      crosswalk[src.brand][c.code] = { name: c.name, hex: c.hex, matches };
    }
  }

  mkdirSync(outDir, { recursive: true });

  writeFileSync(
    join(outDir, 'palettes.json'),
    `${JSON.stringify(
      {
        description: 'Bead brand colour palettes used by Bitbead (https://www.bitbead.app).',
        license: 'CC BY 4.0',
        brands,
        palettes: Object.fromEntries(
          palettes.map((p) => [
            p.brand,
            p.colors.map(({ code, name, hex }) => ({ code, name, hex })),
          ]),
        ),
      },
      null,
      2,
    )}\n`,
  );

  writeFileSync(
    join(outDir, 'crosswalk.json'),
    `${JSON.stringify(
      {
        description:
          'Nearest cross-brand colour matches by CIEDE2000. deltaE is the CIEDE2000 difference (kL=kC=kH=1) between the source colour and the match.',
        license: 'CC BY 4.0',
        generatedFrom: 'https://github.com/pomodiary/bitbead.app',
        method: 'sRGB → CIELAB (D65, 2°) → CIEDE2000 nearest neighbour',
        bands: { identical: '<1', excellent: '1–2', good: '2–5', fair: '5–10', poor: '≥10' },
        brands,
        crosswalk,
      },
      null,
      2,
    )}\n`,
  );

  const csvEscape = (v) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const header = [
    'from_brand',
    'from_code',
    'from_name',
    'from_hex',
    'to_brand',
    'to_code',
    'to_name',
    'to_hex',
    'delta_e_2000',
    'match_quality',
  ];
  writeFileSync(
    join(outDir, 'crosswalk.csv'),
    `${[header, ...rows].map((r) => r.map((v) => csvEscape(String(v))).join(',')).join('\n')}\n`,
  );

  console.log(`Wrote ${rows.length} crosswalk rows to ${outDir}`);
  const total = Object.values(histogram).reduce((a, b) => a + b, 0);
  for (const q of ['identical', 'excellent', 'good', 'fair', 'poor']) {
    const n = histogram[q] ?? 0;
    console.log(`  ${q.padEnd(10)} ${String(n).padStart(6)}  ${((n / total) * 100).toFixed(1)}%`);
  }
}

main();
