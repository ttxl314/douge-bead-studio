// SPDX-License-Identifier: LicenseRef-Pindouban-1.3.0
import { describe, expect, it } from 'vitest';
import {
  BLE_LICENSE_NOTE,
  BLE_MAX_PACKET_BYTES,
  BLE_MAX_POINTS_PER_PACKET,
  BLE_PROTOCOL_SOURCE,
  BLE_PROTOCOL_VERSION,
  BLE_WARNING,
  buildBlePackage,
  checkBleFit,
  parseBlePackets,
  splitBleBin,
} from '../src/lib/export/ble';
import { getPatternStats } from '../src/lib/pattern';
import {
  BOARD_29,
  EMPTY_PATTERN,
  TINY_PNG_DATA_URL,
  ctx104,
  ctxFit29,
  ctxFree40,
  ctxMulti2,
  ctx52,
  makeCtx,
} from './export-fixtures';

const DEV104 = { deviceWidth: 104, deviceHeight: 104, center: true };

describe('BLE 设备适配检查', () => {
  it('居中偏移：104 设备放 29 工作区 → 37', () => {
    const fit = checkBleFit(ctxFit29(), 104, 104, true);
    expect(fit.ok).toBe(true);
    expect(fit.offsetX).toBe(37);
    expect(fit.offsetY).toBe(37);
  });

  it('不居中时偏移为 0', () => {
    const fit = checkBleFit(ctxFit29(), 104, 104, false);
    expect(fit.ok).toBe(true);
    expect(fit.offsetX).toBe(0);
    expect(fit.offsetY).toBe(0);
  });

  it('58×58 工作区：104 / 78 可容纳，52 不可容纳并给出中文原因', () => {
    const ctx = ctxMulti2();
    expect(ctx.placement.workspaceWidth).toBe(58);
    expect(checkBleFit(ctx, 104, 104, true)).toMatchObject({ ok: true, offsetX: 23, offsetY: 23 });
    expect(checkBleFit(ctx, 78, 78, true)).toMatchObject({ ok: true, offsetX: 10, offsetY: 10 });
    const bad = checkBleFit(ctx, 52, 52, true);
    expect(bad.ok).toBe(false);
    expect(bad.reason).toContain('超出设备');
    expect(bad.reason).toContain('58×58');
    expect(() => buildBlePackage(ctx, { deviceWidth: 52, deviceHeight: 52, center: true })).toThrow(
      /超出设备/,
    );
  });

  it('free 40×40（工作区 58×58）同样无法放入 52 设备', () => {
    const ctx = ctxFree40();
    expect(ctx.placement.workspaceWidth).toBe(58);
    expect(ctx.placement.workspaceHeight).toBe(58);
    expect(checkBleFit(ctx, 52, 52, true).ok).toBe(false);
    expect(checkBleFit(ctx, 78, 78, true).ok).toBe(true);
  });

  it('非法设备分辨率给出明确原因且 build 抛错', () => {
    for (const [w, h] of [
      [0, 104],
      [104, -1],
      [300, 300],
      [10.5, 20],
    ]) {
      const fit = checkBleFit(ctxFit29(), w, h, true);
      expect(fit.ok).toBe(false);
      expect(fit.reason).toContain('1–256');
      expect(() => buildBlePackage(ctxFit29(), { deviceWidth: w, deviceHeight: h, center: true })).toThrow(
        /1–256/,
      );
    }
  });
});

describe('BLE 帧生成（pindouban 协议 V1.3.0 公开文档）', () => {
  it('fit29（25×19，偏移 2,5）→ 104×104 居中：清屏 → 绘制 → 显示', () => {
    const ctx = ctxFit29();
    const pkg = buildBlePackage(ctx, DEV104);
    const stats = getPatternStats(ctx.pattern, ctx.palette);
    const frames = pkg.frames;

    expect(frames[0].cmd).toBe(0x01);
    expect(Array.from(frames[0].bytes)).toEqual([0x01]);
    expect(frames[frames.length - 1].cmd).toBe(0x03);
    expect(Array.from(frames[frames.length - 1].bytes)).toEqual([0x03]);

    const draw = frames.filter((f) => f.cmd === 0x02);
    expect(draw.length).toBeGreaterThan(0);
    expect(draw.reduce((s, f) => s + (f.points ?? 0), 0)).toBe(stats.totalBeads);
    expect(pkg.manifest.points).toBe(stats.totalBeads);
    expect(pkg.manifest.device).toEqual({ width: 104, height: 104 });
    expect(pkg.manifest.workspace).toEqual({ width: 29, height: 29 });
    expect(pkg.manifest.offset).toEqual({ x: 37, y: 37, center: true });
    expect(pkg.manifest.protocol.version).toBe(BLE_PROTOCOL_VERSION);
    expect(pkg.manifest.protocol.version).toBe('1.3.0');
    expect(pkg.manifest.protocol.source).toBe(BLE_PROTOCOL_SOURCE);

    /* 包长 ≤ 180、同一包内同色、最多 88 点、RGB 与色卡一致 */
    for (const f of frames) {
      expect(f.bytes.length).toBeLessThanOrEqual(BLE_MAX_PACKET_BYTES);
      if (f.cmd !== 0x02) continue;
      expect(f.bytes[0]).toBe(0x02);
      expect(f.points).toBeGreaterThan(0);
      expect(f.points!).toBeLessThanOrEqual(BLE_MAX_POINTS_PER_PACKET);
      expect(f.bytes.length).toBe(4 + (f.points ?? 0) * 2);
      expect(Array.from(f.bytes.slice(1, 4))).toEqual(f.color!.rgb);
    }

    /* bin = 帧顺序拼接 */
    const sum = frames.reduce((s, f) => s + f.bytes.length, 0);
    expect(pkg.bin.length).toBe(sum);
    expect(pkg.manifest.bytes).toBe(sum);
    expect(pkg.manifest.frames).toBe(frames.length);
    expect(pkg.manifest.packetLengths).toEqual(frames.map((f) => f.bytes.length));

    /* 坐标：工作区 + 居中偏移；首个豆（行 0 列 0 → 工作区 2,5 → 设备 39,42） */
    const parsed = parseBlePackets(pkg.frames.map((f) => f.bytes));
    expect(parsed.length).toBe(frames.length);
    const all = parsed.filter((f) => f.cmd === 0x02).flatMap((f) => f.points ?? []);
    expect(all.length).toBe(stats.totalBeads);
    const set = new Set(all.map(([x, y]) => `${x},${y}`));
    expect(set.size).toBe(stats.totalBeads);
    expect(set.has('39,42')).toBe(true);
    for (const [x, y] of all) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(103);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(103);
    }
  });

  it('颜色按用量降序分组发送，顺序稳定；包数 = Σceil(颗数/88)', () => {
    const ctx = ctxFit29();
    const pkg = buildBlePackage(ctx, DEV104);
    const stats = getPatternStats(ctx.pattern, ctx.palette);
    expect(pkg.manifest.colors.map((c) => c.code)).toEqual(stats.usedColors.map((u) => u.color.code));
    expect(pkg.manifest.colors.map((c) => c.count)).toEqual(stats.usedColors.map((u) => u.count));

    const draw = pkg.frames.filter((f) => f.cmd === 0x02);
    let at = 0;
    for (const u of stats.usedColors) {
      const packets = Math.ceil(u.count / BLE_MAX_POINTS_PER_PACKET);
      const group = draw.slice(at, at + packets);
      expect(group.length).toBe(packets);
      expect(group.every((f) => f.color!.code === u.color.code)).toBe(true);
      expect(group.reduce((s, f) => s + (f.points ?? 0), 0)).toBe(u.count);
      for (const g of group) expect(Array.from(g.bytes.slice(1, 4))).toEqual(u.color.rgb);
      at += packets;
    }
    expect(at).toBe(draw.length);
    expect(pkg.manifest.packets).toBe(pkg.frames.length);
  });

  it('center=false 时使用工作区原始坐标（不做居中偏移）', () => {
    const ctx = ctxFit29();
    const pkg = buildBlePackage(ctx, { deviceWidth: 104, deviceHeight: 104, center: false });
    expect(pkg.manifest.offset).toEqual({ x: 0, y: 0, center: false });
    const parsed = parseBlePackets(pkg.frames.map((f) => f.bytes));
    const all = parsed.filter((f) => f.cmd === 0x02).flatMap((f) => f.points ?? []);
    const set = new Set(all.map(([x, y]) => `${x},${y}`));
    expect(set.has('2,5')).toBe(true);
  });

  it('52 板（52×52）→ 52 设备：无偏移、每色多包、最后一包为余数', () => {
    const ctx = ctx52();
    const pkg = buildBlePackage(ctx, { deviceWidth: 52, deviceHeight: 52, center: true });
    const stats = getPatternStats(ctx.pattern, ctx.palette);
    expect(pkg.manifest.offset).toEqual({ x: 0, y: 0, center: true });
    expect(pkg.manifest.points).toBe(2704);
    const draw = pkg.frames.filter((f) => f.cmd === 0x02);
    expect(draw.length).toBe(
      stats.usedColors.reduce((s, u) => s + Math.ceil(u.count / BLE_MAX_POINTS_PER_PACKET), 0),
    );
    for (const u of stats.usedColors) {
      const packets = draw.filter((f) => f.color!.code === u.color.code);
      expect(packets.length).toBe(Math.ceil(u.count / BLE_MAX_POINTS_PER_PACKET));
      packets.forEach((p, i) => {
        const expected = i === packets.length - 1 ? u.count - 88 * i : 88;
        expect(p.points).toBe(expected);
        expect(p.bytes.length).toBe(4 + expected * 2);
        expect(p.bytes.length).toBeLessThanOrEqual(180);
      });
    }
  });

  it('104 板（104×104）→ 104 设备：10816 点、坐标不越界、包数稳定', () => {
    const ctx = ctx104();
    const pkg = buildBlePackage(ctx, DEV104);
    expect(pkg.manifest.points).toBe(104 * 104);
    expect(pkg.manifest.offset).toEqual({ x: 0, y: 0, center: true });
    const parsed = parseBlePackets(pkg.bin, pkg.manifest.packetLengths);
    expect(parsed.length).toBe(pkg.frames.length);
    const all = parsed.filter((f) => f.cmd === 0x02).flatMap((f) => f.points ?? []);
    expect(all.length).toBe(10816);
    expect(Math.max(...all.map(([x]) => x))).toBe(103);
    expect(Math.max(...all.map(([, y]) => y))).toBe(103);
    for (const f of pkg.frames) expect(f.bytes.length).toBeLessThanOrEqual(180);
    expect(pkg.manifest.packetLengths.reduce((s, n) => s + n, 0)).toBe(pkg.bin.length);
    /* 重放拆包与原始帧一致 */
    const split = splitBleBin(pkg.bin, pkg.manifest.packetLengths);
    expect(split.length).toBe(pkg.frames.length);
    split.forEach((buf, i) => expect(Array.from(buf)).toEqual(Array.from(pkg.frames[i].bytes)));
  });

  it('空图纸：仅清屏 + 提交显示，不产生绘制帧', () => {
    const ctx = makeCtx({ pattern: EMPTY_PATTERN, sourceDataUrl: TINY_PNG_DATA_URL });
    const pkg = buildBlePackage(ctx, DEV104);
    expect(pkg.frames.map((f) => f.cmd)).toEqual([0x01, 0x03]);
    expect(pkg.bin.length).toBe(2);
    expect(pkg.manifest.points).toBe(0);
    expect(pkg.manifest.colorCount).toBe(0);
    expect(pkg.manifest.colors).toEqual([]);
    expect(pkg.manifest.offset).toEqual({ x: 37, y: 37, center: true });
    expect(pkg.frames.map((f) => f.cmd)).toEqual(
      parseBlePackets(pkg.frames.map((f) => f.bytes)).map((f) => f.cmd),
    );
  });

  it('校验和（FNV-1a-32）与 bin 一致，且解析结果可还原', () => {
    const ctx = ctxFit29();
    const pkg = buildBlePackage(ctx, DEV104);
    expect(pkg.manifest.checksum.algorithm).toBe('FNV-1a-32');
    expect(pkg.manifest.checksum.value).toMatch(/^[0-9A-F]{8}$/);
    expect(pkg.manifest.packetLengths).toHaveLength(pkg.frames.length);
    const parsed = parseBlePackets(pkg.bin, pkg.manifest.packetLengths);
    expect(parsed.filter((f) => f.cmd === 0x02).length).toBe(
      pkg.frames.filter((f) => f.cmd === 0x02).length,
    );
  });

  it('协议措辞与许可提醒：非“开源协议”，包含未实机验证与商用需授权', () => {
    const pkg = buildBlePackage(ctxFit29(), DEV104);
    const allText = `${pkg.manifest.warning}\n${pkg.manifest.licenseNote}\n${BLE_LICENSE_NOTE}`;
    expect(pkg.manifest.warning).toBe(BLE_WARNING);
    expect(allText).toContain('未经实机验证');
    expect(allText).toContain('商用需授权');
    expect(allText).toContain('个人使用免费');
    expect(allText).not.toContain('开源协议');
    expect(pkg.manifest.protocol.name).toContain('pindouban');
    expect(pkg.manifest.protocol.version).toBe('1.3.0');
    expect(pkg.manifest.protocol.source).toContain('github.com/tumao7/pindouban');
    expect(pkg.manifest.protocol.serviceUuid).toBe('4fafc201-1fb5-459e-8fcc-c5c9c331914b');
    expect(pkg.manifest.protocol.characteristicUuid).toBe('beb5483e-36e1-4688-b7f5-ea07361b26a8');
    expect(pkg.manifest.maxPacketBytes).toBe(180);
    expect(pkg.manifest.maxPointsPerPacket).toBe(88);
  });
});

describe('parseBlePackets 校验', () => {
  it('解析 clear / draw / show / brightness 帧', () => {
    const draw = Uint8Array.from([0x02, 10, 20, 30, 1, 2, 3, 4, 255, 255]);
    const parsed = parseBlePackets([
      Uint8Array.from([0x01]),
      draw,
      Uint8Array.from([0x04, 80]),
      Uint8Array.from([0x03]),
    ]);
    expect(parsed.map((f) => f.cmd)).toEqual([1, 2, 4, 3]);
    expect(parsed[1].rgb).toEqual([10, 20, 30]);
    expect(parsed[1].points).toEqual([
      [1, 2],
      [3, 4],
      [255, 255],
    ]);
    expect(parsed[2].brightness).toBe(80);
  });

  it('拒绝超长包 / 奇数长度 / 空包 / 未知指令 / 非法单字节帧', () => {
    expect(() => parseBlePackets([new Uint8Array(181)])).toThrow(/180/);
    expect(() => parseBlePackets([Uint8Array.from([0x02, 1, 2, 3, 4])])).toThrow(/4\+2n/);
    expect(() => parseBlePackets([new Uint8Array(0)])).toThrow(/为空/);
    expect(() => parseBlePackets([Uint8Array.from([0x09])])).toThrow(/不支持的 BLE 指令/);
    expect(() => parseBlePackets([Uint8Array.from([0x01, 0x00])])).toThrow(/1 字节/);
    expect(() => parseBlePackets([Uint8Array.from([0x03, 0x00])])).toThrow(/1 字节/);
    expect(() => parseBlePackets([Uint8Array.from([0x04])])).toThrow(/亮度/);
  });

  it('拒绝超过 88 点的绘制包（即便总长 ≤180 之外）', () => {
    const bytes = new Uint8Array(4 + 89 * 2);
    bytes[0] = 0x02;
    expect(() => parseBlePackets([bytes])).toThrow(/180/);
    const bytes88 = new Uint8Array(4 + 88 * 2);
    bytes88[0] = 0x02;
    const parsed = parseBlePackets([bytes88]);
    expect(parsed[0].points).toHaveLength(88);
  });

  it('packetLengths 与 bin 不一致时抛错', () => {
    const pkg = buildBlePackage(ctxFit29(), DEV104);
    expect(() => parseBlePackets(pkg.bin, [1, 2, 3])).toThrow(/不一致|非法/);
    expect(() => splitBleBin(pkg.bin, [1, 2])).toThrow(/不一致/);
  });
});

