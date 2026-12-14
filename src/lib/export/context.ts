// SPDX-License-Identifier: MIT
/**
 * 导出上下文。
 *
 * `ExportContext` 是共享契约类型（src/types.ts），这里只做重导出并提供构造工具，
 * 方便 App 在打开导出弹窗 / 调用导出 API 时把当前工程状态整理成统一结构。
 */
import type { ExportContext } from '../../types';
import { assertExportContext } from './common';

export type { ExportContext } from '../../types';

export type BuildExportContextInput = Omit<ExportContext, 'title' | 'generatedAt'> & {
  /** 缺省时回退为 "未命名图纸" */
  title?: string;
  /** 缺省时使用当前时间（ISO） */
  generatedAt?: string;
};

/**
 * 构造 ExportContext：
 * - 标题去空白，空标题回退 "未命名图纸"；
 * - generatedAt 固定为 ISO 字符串（默认当前时间）；
 * - 不改动 pattern / palette / placement 引用（只读使用）；
 * - 校验数据完整性，不合法时抛出中文 Error。
 */
export function buildExportContext(input: BuildExportContextInput): ExportContext {
  if (!input || typeof input !== 'object') {
    throw new Error('构造导出上下文失败：参数为空。');
  }
  const title = String(input.title ?? '').trim() || '未命名图纸';
  const generatedAt =
    typeof input.generatedAt === 'string' && !Number.isNaN(new Date(input.generatedAt).getTime())
      ? new Date(input.generatedAt).toISOString()
      : new Date().toISOString();
  const ctx: ExportContext = {
    title,
    pattern: input.pattern,
    palette: input.palette,
    placement: input.placement,
    generatedAt,
  };
  if (input.owned !== undefined) ctx.owned = { ...input.owned };
  if (input.sourceDataUrl !== undefined) ctx.sourceDataUrl = input.sourceDataUrl;
  if (input.sourceName !== undefined) ctx.sourceName = input.sourceName;
  assertExportContext(ctx);
  return ctx;
}
