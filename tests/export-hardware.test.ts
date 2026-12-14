// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import {
  HARDWARE_PROTOCOL_REMINDER,
  HARDWARE_ZIP_FILES,
  buildHardwareManifestText,
  buildHardwareZip,
  hardwareZipFileList,
  type RenderedPng,
} from '../src/lib/export/hardware';
import {
  DEFAULT_HARDWARE_PNG_OPTIONS,
  planPngOutput,
  type PngOptions,
} from '../src/lib/export/png';
import { buildBlePackage } from '../src/lib/export/ble';
import { buildBomCsv, buildCoordsCsv, buildHardwareJson } from '../src/lib/export/data';
import { ctx104, ctxFit29, ctxFree40, ctxMulti2 } from './export-fixtures';
import type { ExportContext } from '../src/types';

/** 注入假渲染器：记录选项、返回可识别的假 PNG 字节与真实尺寸 */
function makeFakeRenderer(): {
  calls: Array<{ ctx: ExportContext; opts: PngOptions }>;
  renderPng: (ctx: ExportContext, opts: PngOptions) => Promise<RenderedPng>;
} {
  const calls: Array<{ ctx: ExportContext; opts: PngOptions }> = [];
  return {
    calls,
    renderPng: async (ctx, opts) => {
      calls.push({ ctx, opts });
      const plan = planPngOutput(ctx, opts);
      const bytes = new TextEncoder().encode(`FAKE-PNG:${plan.width}x${plan.height}`);
      return { bytes, width: plan.width, height: plan.height };
    },
  };
}

async function unzip(blob: Blob): Promise<{
  names: string[];
  read: (name: string) => Promise<string>;
  readBytes: (name: string) => Promise<Uint8Array>;
}> {
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  const names = Object.keys(zip.files).sort();
  return {
    names,
    read: async (name) => {
      const f = zip.file(name);
      if (!f) throw new Error(`zip 中缺少 ${name}`);
      return f.async('string');
    },
    readBytes: async (name) => {
      const f = zip.file(name);
      if (!f) throw new Error(`zip 中缺少 ${name}`);
      return f.async('uint8array');
    },
  };
}

describe('buildHardwareZip：默认 ZIP 内容', () => {
  it('包含硬件底图 / pattern.json / coords.csv / bom.csv / manifest.txt + BLE 两件套', async () => {
    const ctx = ctxFit29();
    const fake = makeFakeRenderer();
    const bleOpts = { deviceWidth: 104, deviceHeight: 104, center: true };
    const blob = await buildHardwareZip(ctx, { ...DEFAULT_HARDWARE_PNG_OPTIONS }, bleOpts, {
      renderPng: fake.renderPng,
    });
    expect(blob.type).toBe('application/zip');
    expect(blob.size).toBeGreaterThan(1000);

    /* 渲染器收到的硬件 PNG 选项：kind 强制 hardware，24px/格、静区 2、定位标记、透明底 */
    expect(fake.calls).toHaveLength(1);
    expect(fake.calls[0].opts).toMatchObject({
      kind: 'hardware',
      cellPx: 24,
      quietZoneCells: 2,
      fiducials: true,
      emptyCells: 'transparent',
      showCodes: false,
      showCoordinates: false,
      showGrid: false,
      showBoardLines: false,
    });

    const unzipped = await unzip(blob);
    expect(unzipped.names).toEqual([
      'ble-manifest.json',
      'ble.bin',
      'bom.csv',
      'coords.csv',
      'manifest.txt',
      'pattern-hardware.png',
      'pattern.json',
    ]);

    /* 硬件底图 PNG 字节 = 假渲染器返回（792×792：29+4 格 × 24px） */
    const png = await unzipped.readBytes(HARDWARE_ZIP_FILES.png);
    expect(new TextDecoder().decode(png)).toBe('FAKE-PNG:792x792');

    /* 数据文件与独立 API 输出一致 */
    expect(await unzipped.read('pattern.json')).toBe(
      `${JSON.stringify(buildHardwareJson(ctx), null, 2)}\n`,
    );
    expect(await unzipped.read('coords.csv')).toBe(buildCoordsCsv(ctx));
    expect(await unzipped.read('bom.csv')).toBe(buildBomCsv(ctx));

    /* BLE 文件一致 */
    const ble = buildBlePackage(ctx, bleOpts);
    const bin = await unzipped.readBytes('ble.bin');
    expect(Array.from(bin)).toEqual(Array.from(ble.bin));
    const bleManifest = JSON.parse(await unzipped.read('ble-manifest.json'));
    expect(bleManifest).toEqual(ble.manifest);
    expect(bleManifest.offset).toEqual({ x: 37, y: 37, center: true });

    /* manifest.txt：文件清单、规范、校验、协议来源 / 版本 / 许可提醒 */
    const manifest = await unzipped.read('manifest.txt');
    expect(manifest).toContain('豆格 · 拼豆图纸转换器 — 硬件数据包');
    expect(manifest).toContain('落日山丘');
    expect(manifest).toContain('792×792 px');
    expect(manifest).toContain('静区 2 格');
    expect(manifest).toContain('四角黑白定位标记');
    expect(manifest).toContain('空白格=透明');
    expect(manifest).toContain('pattern-hardware.png');
    expect(manifest).toContain('ble.bin');
    expect(manifest).toContain('ble-manifest.json');
    expect(manifest).toContain('pindouban');
    expect(manifest).toContain('V1.3.0');
    expect(manifest).toContain('github.com/tumao7/pindouban');
    expect(manifest).toContain('基于公开的 pindouban 协议文档 V1.3.0 生成，未经实机验证');
    expect(manifest).toContain('个人使用免费，商用/收费产品集成前请阅读并遵守原项目许可（商用需授权）');
    expect(manifest).toContain('并非开源许可');
    expect(manifest).not.toContain('开源协议');
    expect(manifest).toContain('pattern FNV-1a-32');
    expect(manifest).toContain('coords  FNV-1a-32');
    expect(manifest).toContain('ble     FNV-1a-32');
    const json = buildHardwareJson(ctx);
    expect(manifest).toContain(json.checksum.pattern);
    expect(manifest).toContain(json.checksum.coords);
    expect(manifest).toContain(ble.manifest.checksum.value);
  });

  it('不传 bleOpts：ZIP 仅 5 个文件，manifest 注明未包含 BLE', async () => {
    const ctx = ctxFit29();
    const fake = makeFakeRenderer();
    const blob = await buildHardwareZip(
      ctx,
      { ...DEFAULT_HARDWARE_PNG_OPTIONS },
      undefined,
      { renderPng: fake.renderPng },
    );
    const unzipped = await unzip(blob);
    expect(unzipped.names).toEqual([
      'bom.csv',
      'coords.csv',
      'manifest.txt',
      'pattern-hardware.png',
      'pattern.json',
    ]);
    const manifest = await unzipped.read('manifest.txt');
    expect(manifest).toContain('未包含 ble.bin');
    expect(manifest).toContain('无 BLE 数据');
    expect(hardwareZipFileList(false)).toHaveLength(5);
    expect(hardwareZipFileList(true)).toHaveLength(7);
    expect(hardwareZipFileList(true).map((f) => f.name)).toContain('ble.bin');
  });

  it('自定义硬件 PNG 选项（32px/格、静区 1、无定位标记、白色底）被采用并写入 manifest', async () => {
    const ctx = ctxFit29();
    const fake = makeFakeRenderer();
    const custom: PngOptions = {
      ...DEFAULT_HARDWARE_PNG_OPTIONS,
      cellPx: 32,
      quietZoneCells: 1,
      fiducials: false,
      emptyCells: 'white',
      // 传了 annotated 的 show 开关也应被强制关闭
      showCodes: true,
      showGrid: true,
    };
    const blob = await buildHardwareZip(ctx, custom, undefined, { renderPng: fake.renderPng });
    expect(fake.calls[0].opts).toMatchObject({
      kind: 'hardware',
      cellPx: 32,
      quietZoneCells: 1,
      fiducials: false,
      emptyCells: 'white',
      showCodes: false,
      showGrid: false,
    });
    const unzipped = await unzip(blob);
    const png = await unzipped.readBytes('pattern-hardware.png');
    expect(new TextDecoder().decode(png)).toBe('FAKE-PNG:992x992'); // (29+2)*32
    const manifest = await unzipped.read('manifest.txt');
    expect(manifest).toContain('992×992 px');
    expect(manifest).toContain('静区 1 格');
    expect(manifest).toContain('未绘制定位标记');
    expect(manifest).toContain('空白格=白色');
  });

  it('传入空对象（缺省字段）时回退到 24px/格、静区 2、定位标记', async () => {
    const ctx = ctxFit29();
    const fake = makeFakeRenderer();
    await buildHardwareZip(ctx, {} as unknown as PngOptions, undefined, {
      renderPng: fake.renderPng,
    });
    expect(fake.calls[0].opts).toMatchObject({
      kind: 'hardware',
      cellPx: 24,
      quietZoneCells: 2,
      fiducials: true,
      emptyCells: 'transparent',
    });
  });

  it('工作区超出设备时先抛错，不触发 PNG 渲染', async () => {
    const ctx = ctxMulti2(); // 58×58
    const fake = makeFakeRenderer();
    await expect(
      buildHardwareZip(
        ctx,
        { ...DEFAULT_HARDWARE_PNG_OPTIONS },
        { deviceWidth: 52, deviceHeight: 52, center: true },
        { renderPng: fake.renderPng },
      ),
    ).rejects.toThrow(/超出设备/);
    expect(fake.calls).toHaveLength(0);
  });

  it('free 40×40 溢出（工作区 58×58）→ 78 设备可打包，BLE 偏移 10', async () => {
    const ctx = ctxFree40();
    const fake = makeFakeRenderer();
    const blob = await buildHardwareZip(
      ctx,
      { ...DEFAULT_HARDWARE_PNG_OPTIONS },
      { deviceWidth: 78, deviceHeight: 78, center: true },
      { renderPng: fake.renderPng },
    );
    const unzipped = await unzip(blob);
    const ble = JSON.parse(await unzipped.read('ble-manifest.json'));
    expect(ble.device).toEqual({ width: 78, height: 78 });
    expect(ble.workspace).toEqual({ width: 58, height: 58 });
    expect(ble.offset).toEqual({ x: 10, y: 10, center: true });
    const manifest = await unzipped.read('manifest.txt');
    expect(manifest).toContain('58×58');
    expect(manifest).toContain('78×78');
    expect(manifest).toContain('居中偏移 (10, 10)');
  });

  it('大图 104 板也能打包（默认 24px/格 → 2592×2592）', async () => {
    const ctx = ctx104();
    const fake = makeFakeRenderer();
    const blob = await buildHardwareZip(ctx, { ...DEFAULT_HARDWARE_PNG_OPTIONS }, undefined, {
      renderPng: fake.renderPng,
    });
    const unzipped = await unzip(blob);
    expect(new TextDecoder().decode(await unzipped.readBytes('pattern-hardware.png'))).toBe(
      'FAKE-PNG:2592x2592',
    );
    const manifest = await unzipped.read('manifest.txt');
    expect(manifest).toContain('2592×2592 px');
    expect(manifest).toContain('10,816 颗');
  });
});

describe('buildHardwareManifestText / 协议提醒常量', () => {
  it('直接调用：包含协议来源、版本、许可提醒、校验与坐标约定', () => {
    const ctx = ctxFit29();
    const plan = planPngOutput(ctx, { ...DEFAULT_HARDWARE_PNG_OPTIONS });
    const ble = buildBlePackage(ctx, { deviceWidth: 104, deviceHeight: 104, center: true });
    const text = buildHardwareManifestText(ctx, plan, 792, 792, ble);
    expect(text).toContain('协议：pindouban BLE 开放协议 V1（文档版本 V1.3.0）');
    expect(text).toContain('来源：https://github.com/tumao7/pindouban');
    expect(text).toContain('并非开源许可');
    expect(text).toContain('BLE 帧数据未经真机验证');
    expect(text).toContain('pattern.json.coordinateSystem');
    expect(text).toContain('FNV-1a-32');
    expect(text.endsWith('\n')).toBe(true);
  });

  it('协议提醒常量字段完整且措辞合规', () => {
    expect(HARDWARE_PROTOCOL_REMINDER.protocol).toContain('pindouban');
    expect(HARDWARE_PROTOCOL_REMINDER.version).toBe('1.3.0');
    expect(HARDWARE_PROTOCOL_REMINDER.source).toContain('github.com/tumao7/pindouban');
    expect(HARDWARE_PROTOCOL_REMINDER.warning).toContain('未经实机验证');
    expect(HARDWARE_PROTOCOL_REMINDER.warning).toContain('商用需授权');
    expect(HARDWARE_PROTOCOL_REMINDER.warning).not.toContain('开源协议');
    expect(HARDWARE_PROTOCOL_REMINDER.licenseNote).toContain('并非开源许可');
  });
});
