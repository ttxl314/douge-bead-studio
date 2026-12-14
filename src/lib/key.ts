// SPDX-License-Identifier: MIT
import type { BoardConfig, GenerateSettings, ImageSettings, Palette } from '../types';

export interface GenerationKeyInput {
  sourceUid: number | null;
  boardConfig: BoardConfig;
  imageSettings: ImageSettings;
  generateSettings: GenerateSettings;
  customPalette: Palette | null;
}

/** 决定是否需要重新生成图纸的参数指纹（不包含标题、备料、视图状态） */
export function generationKey(input: GenerationKeyInput): string {
  const { sourceUid, boardConfig, imageSettings, generateSettings, customPalette } = input;
  return JSON.stringify({
    s: sourceUid,
    b: boardConfig,
    i: imageSettings,
    g: generateSettings,
    c: customPalette
      ? customPalette.colors.map((c) => [c.code, c.hex, c.special ? 1 : 0, c.transparent ? 1 : 0])
      : null,
  });
}
