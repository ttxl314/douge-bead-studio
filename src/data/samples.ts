// SPDX-License-Identifier: MIT
import catSrc from '../assets/samples/cat.png';
import earthSrc from '../assets/samples/earth.jpg';
import sunsetSrc from '../assets/samples/sunset.jpg';
import tulipSrc from '../assets/samples/tulip.png';
import type { SamplePreset } from '../types';

/**
 * 内置示例图。
 * - cat / tulip / sunset 为项目原创绘制（CC0），生成脚本见 scripts/make-samples.py。
 * - earth 为 NASA Apollo 17「The Blue Marble」（公有领域，NASA/Apollo 17 crew），
 *   来源：https://commons.wikimedia.org/wiki/File:The_Earth_seen_from_Apollo_17.jpg
 */
export const SAMPLES: SamplePreset[] = [
  {
    id: 'cat',
    name: '橘猫头像',
    caption: '像素画 · 29×29 单板',
    src: catSrc,
    recommended: {
      boardId: '5mm-29',
      paletteId: 'mard-221',
      maxColors: 24,
      dithering: 'none',
      bgMode: 'off',
      sampling: 'dominant',
      fitMode: 'contain',
    },
  },
  {
    id: 'sunset',
    name: '落日山海',
    caption: '插画 · 2.6mm 52 板',
    src: sunsetSrc,
    recommended: {
      boardId: '2.6-52',
      paletteId: 'mard-221',
      maxColors: 32,
      dithering: 'floyd',
      bgMode: 'off',
      sampling: 'average',
      fitMode: 'contain',
    },
  },
  {
    id: 'earth',
    name: '蓝色弹珠',
    caption: '照片 · 去黑底 · 5mm 29 板',
    src: earthSrc,
    recommended: {
      boardId: '5mm-29',
      paletteId: 'perler',
      maxColors: 32,
      dithering: 'floyd',
      bgMode: 'auto',
      bgTolerance: 16,
      sampling: 'average',
      fitMode: 'contain',
    },
  },
  {
    id: 'tulip',
    name: '像素郁金香',
    caption: '像素画 · 14×14 小板',
    src: tulipSrc,
    recommended: {
      boardId: '5mm-14',
      paletteId: 'hama',
      maxColors: 12,
      dithering: 'none',
      bgMode: 'off',
      sampling: 'dominant',
      fitMode: 'contain',
    },
  },
];

export const SAMPLE_CREDITS = [
  '橘猫头像 / 落日山海 / 像素郁金香：豆格原创示例图，CC0 公有领域。',
  '蓝色弹珠（The Blue Marble）：NASA / Apollo 17  crew，1972，公有领域；来源 Wikimedia Commons。',
  '示例图仅用于展示转换效果；将他人照片或作品转为图纸并公开/商用前，请确认素材授权。',
];

export function findSample(id: string): SamplePreset | undefined {
  return SAMPLES.find((s) => s.id === id);
}
