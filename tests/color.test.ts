// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import {
  ciede2000,
  contrastRatio,
  hexToRgb,
  labToRgb,
  readableTextColor,
  rgbToHex,
  rgbToLab,
} from '../src/lib/color';
import type { Lab } from '../src/types';

const SHARMA: Array<[Lab, Lab, number]> = [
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

describe('CIEDE2000', () => {
  it.each(SHARMA.map((p, i) => [i + 1, p] as const))(
    'matches Sharma reference pair %i',
    (_i, [a, b, want]) => {
      expect(ciede2000(a, b)).toBeCloseTo(want, 3);
    },
  );

  it('is symmetric', () => {
    expect(ciede2000([50, 2.5, 0], [73, 25, -18])).toBeCloseTo(
      ciede2000([73, 25, -18], [50, 2.5, 0]),
      10,
    );
  });
});

describe('sRGB / Lab conversion', () => {
  it('parses hex and handles shorthand', () => {
    expect(hexToRgb('#FAF5CD')).toEqual([250, 245, 205]);
    expect(hexToRgb('fff')).toEqual([255, 255, 255]);
    expect(hexToRgb('nonsense')).toEqual([0, 0, 0]);
    expect(rgbToHex([250, 245, 205])).toBe('#FAF5CD');
  });

  it('converts white and black correctly', () => {
    const white = rgbToLab([255, 255, 255]);
    expect(white[0]).toBeCloseTo(100, 2);
    expect(white[1]).toBeCloseTo(0, 1);
    expect(white[2]).toBeCloseTo(0, 1);
    const black = rgbToLab([0, 0, 0]);
    expect(black[0]).toBeCloseTo(0, 3);
  });

  it('converts pure red to expected Lab', () => {
    const lab = rgbToLab([255, 0, 0]);
    expect(lab[0]).toBeCloseTo(53.24, 1);
    expect(lab[1]).toBeCloseTo(80.09, 1);
    expect(lab[2]).toBeCloseTo(67.2, 1);
  });

  it('round-trips Lab → RGB', () => {
    for (const rgb of [
      [12, 34, 56],
      [255, 255, 255],
      [228, 90, 59],
      [47, 122, 104],
    ] as Array<[number, number, number]>) {
      const back = labToRgb(rgbToLab(rgb));
      expect(back[0]).toBeCloseTo(rgb[0], 0);
      expect(back[1]).toBeCloseTo(rgb[1], 0);
      expect(back[2]).toBeCloseTo(rgb[2], 0);
    }
  });
});

describe('readable text color', () => {
  it('picks dark text on light beads and white on dark beads', () => {
    expect(readableTextColor('#FAF5CD')).toBe('#1F1B17');
    expect(readableTextColor('#010101')).toBe('#FFFFFF');
    expect(readableTextColor('#E30328')).toBe('#FFFFFF');
  });

  it('computes a sane contrast ratio', () => {
    expect(contrastRatio([0, 0, 0], [255, 255, 255])).toBeCloseTo(21, 1);
  });
});
