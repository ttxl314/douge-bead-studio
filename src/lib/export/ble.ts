// SPDX-License-Identifier: LicenseRef-Pindouban-1.3.0
/**
 * 智能拼豆板 BLE 帧数据生成（基于公开的 pindouban 协议文档 V1.3.0）。
 *
 * 协议来源：https://github.com/tumao7/pindouban （docs/02-BLE开放协议V1.md）
 * 注意：
 * - 该协议文档采用“个人免费 + 商用需授权”的许可（非开源许可）；
 *   商用 / 收费产品集成前请阅读并遵守原项目 LICENSE 并取得授权；
 * - 本实现仅按公开文档的 V1 指令集生成帧数据，**未在真机验证**；
 * - 仅输出帧数据（不含蓝牙连接、亮度 [0x04]、握手 [0x10]/[0x11] 等可选指令）。
 *
 * 帧格式（V1.3.0 公开文档）：
 * - 清屏：`[0x01]`
 * - 绘制：`[0x02, R, G, B, X1, Y1, X2, Y2, ...]`
 * - 提交显示：`[0x03]`
 * 单包 ≤ 180 字节 → 每包最多 88 个点（4 + 2×88 = 180）；同包同色；按色号分组发送；
 * 坐标原点左上、x 向右、y 向下，范围 0–255；工作区居中放入设备分辨率，空单元格不发。
 */
import type { ExportContext, RGB } from '../../types';
import { expandToWorkspace, getPatternStats } from '../pattern';
import { assertExportContext, fnv1aBytesHex } from './common';

export const BLE_PROTOCOL_VERSION = '1.3.0';
export const BLE_PROTOCOL_NAME = 'pindouban BLE 开放协议 V1';
export const BLE_PROTOCOL_SOURCE = 'https://github.com/tumao7/pindouban';
export const BLE_PROTOCOL_DOC = 'https://github.com/tumao7/pindouban/blob/main/docs/02-BLE%E5%BC%80%E6%94%BE%E5%8D%8F%E8%AE%AEV1.md';
export const BLE_SERVICE_UUID = '4fafc201-1fb5-459e-8fcc-c5c9c331914b';
export const BLE_CHARACTERISTIC_UUID = 'beb5483e-36e1-4688-b7f5-ea07361b26a8';
export const BLE_DEVICE_NAME_PATTERNS = ['kmpd-XXXX', 'pindou-XXXX'];

export const BLE_MAX_PACKET_BYTES = 180;
export const BLE_DRAW_HEADER_BYTES = 4;
/** (180 - 4) / 2 = 88 个点/包 */
export const BLE_MAX_POINTS_PER_PACKET = Math.floor((BLE_MAX_PACKET_BYTES - BLE_DRAW_HEADER_BYTES) / 2);

/** 统一合规措辞：不得称为“开源协议” */
export const BLE_WARNING =
  '基于公开的 pindouban 协议文档 V1.3.0 生成，未经实机验证；个人使用免费，商用/收费产品集成前请阅读并遵守原项目许可（商用需授权）。';

export const BLE_LICENSE_NOTE =
  'tumao7/pindouban 协议文档采用“个人免费 + 商用需授权”的许可（并非开源许可）；商用/收费产品集成前请阅读原项目 LICENSE 并取得授权。';

export interface BleOptions {
  deviceWidth: number;
  deviceHeight: number;
  center: boolean;
}

export const DEFAULT_BLE_OPTIONS: BleOptions = {
  deviceWidth: 104,
  deviceHeight: 104,
  center: true,
};

export interface BleDevicePreset {
  id: string;
  width: number;
  height: number;
  label: string;
  hint: string;
}

/** 常见智能拼豆板 / LED 点阵分辨率 */
export const BLE_DEVICE_PRESETS: BleDevicePreset[] = [
  { id: '104', width: 104, height: 104, label: '104 × 104', hint: 'MARD 104 板 / 主流 104 点阵' },
  { id: '78', width: 78, height: 78, label: '78 × 78', hint: 'MARD 78 板' },
  { id: '52', width: 52, height: 52, label: '52 × 52', hint: '2.6mm 52 板 / 拼豆家 52' },
  { id: 'custom', width: 0, height: 0, label: '自定义', hint: '手动填写设备宽高（1–256）' },
];

export interface BleColorRef {
  code: string;
  name: string;
  hex: string;
  rgb: RGB;
}

export interface BleFrame {
  /** 0x01 清屏 / 0x02 绘制 / 0x03 提交显示 */
  cmd: number;
  label: string;
  bytes: Uint8Array;
  /** draw 帧的点数 */
  points?: number;
  /** draw 帧的颜色 */
  color?: BleColorRef;
  /** 同色第几个包（1 起） */
  packetIndex?: number;
  packetTotal?: number;
}

export interface BleManifestColor extends BleColorRef {
  count: number;
  packets: number;
}

export interface BleManifest {
  schema: 'douge-ble-manifest';
  version: 1;
  protocol: {
    name: string;
    version: string;
    source: string;
    doc: string;
    serviceUuid: string;
    characteristicUuid: string;
    deviceNamePatterns: string[];
  };
  title: string;
  generatedAt: string;
  device: { width: number; height: number };
  workspace: { width: number; height: number };
  offset: { x: number; y: number; center: boolean };
  points: number;
  colorCount: number;
  colors: BleManifestColor[];
  frames: number;
  packets: number;
  bytes: number;
  packetLengths: number[];
  maxPacketBytes: number;
  maxPointsPerPacket: number;
  checksum: { algorithm: 'FNV-1a-32'; value: string };
  warning: string;
  licenseNote: string;
  notes: string[];
}

export interface BlePackage {
  /** 所有帧按发送顺序拼接（无长度前缀；重放时按 frames / manifest.packetLengths 分包） */
  bin: Uint8Array;
  frames: BleFrame[];
  manifest: BleManifest;
}

export interface BleFitResult {
  ok: boolean;
  deviceWidth: number;
  deviceHeight: number;
  workspaceWidth: number;
  workspaceHeight: number;
  offsetX: number;
  offsetY: number;
  reason?: string;
}

/* ------------------------------------------------------------------ 设备适配 */

function deviceError(deviceWidth: number, deviceHeight: number): string | null {
  const w = Number(deviceWidth);
  const h = Number(deviceHeight);
  if (!Number.isInteger(w) || !Number.isInteger(h) || w < 1 || h < 1 || w > 256 || h > 256) {
    return '设备分辨率需为 1–256 之间的整数（协议坐标范围为 0–255）。';
  }
  return null;
}

export function bleDeviceOffsets(
  workspaceWidth: number,
  workspaceHeight: number,
  deviceWidth: number,
  deviceHeight: number,
  center: boolean,
): { offsetX: number; offsetY: number } {
  if (!center) return { offsetX: 0, offsetY: 0 };
  return {
    offsetX: Math.floor((deviceWidth - workspaceWidth) / 2),
    offsetY: Math.floor((deviceHeight - workspaceHeight) / 2),
  };
}

/**
 * 检查当前工作区能否放入指定分辨率的设备（供弹窗禁用按钮 / 给出中文原因）。
 * 不抛错；具体错误原因在 `reason` 中。
 */
export function checkBleFit(
  ctx: ExportContext,
  deviceWidth: number,
  deviceHeight: number,
  center = true,
): BleFitResult {
  const wsW = Math.max(0, Math.round(Number(ctx?.placement?.workspaceWidth) || 0));
  const wsH = Math.max(0, Math.round(Number(ctx?.placement?.workspaceHeight) || 0));
  const devW = Math.round(Number(deviceWidth));
  const devH = Math.round(Number(deviceHeight));
  const base: BleFitResult = {
    ok: false,
    deviceWidth: devW,
    deviceHeight: devH,
    workspaceWidth: wsW,
    workspaceHeight: wsH,
    offsetX: 0,
    offsetY: 0,
  };
  const err = deviceError(deviceWidth, deviceHeight);
  if (err) return { ...base, reason: err };
  if (wsW <= 0 || wsH <= 0) {
    return { ...base, reason: '工作区尺寸无效，无法生成 BLE 数据。' };
  }
  if (wsW > devW || wsH > devH) {
    return {
      ...base,
      reason: `工作区 ${wsW}×${wsH} 格超出设备 ${devW}×${devH}；请选择更大分辨率的设备，或减少拼豆板数量 / 缩小图案。`,
    };
  }
  const off = bleDeviceOffsets(wsW, wsH, devW, devH, Boolean(center));
  return {
    ok: true,
    deviceWidth: devW,
    deviceHeight: devH,
    workspaceWidth: wsW,
    workspaceHeight: wsH,
    offsetX: off.offsetX,
    offsetY: off.offsetY,
  };
}

/* ------------------------------------------------------------------ 帧生成 */

function clampByte(v: number): number {
  const n = Math.round(Number(v) || 0);
  return n < 0 ? 0 : n > 255 ? 255 : n;
}

function toRgb(rgb: RGB | undefined): RGB {
  const r = Array.isArray(rgb) ? rgb : [0, 0, 0];
  return [clampByte(r[0]), clampByte(r[1]), clampByte(r[2])];
}

/**
 * 生成 BLE 帧数据（清屏 → 按色分组绘制 → 提交显示）。
 *
 * - 工作区超出设备分辨率或设备宽高非法时抛出中文 Error；
 * - 颜色按用量降序（同量按色号自然序），与 BOM 一致；同一包内同色；
 * - 每包 ≤ 180 字节（最多 88 点）；点按工作区行优先顺序；
 * - 坐标 = 工作区坐标 + 居中偏移（0–255）。
 */
export function buildBlePackage(
  ctx: ExportContext,
  opts: BleOptions = DEFAULT_BLE_OPTIONS,
): BlePackage {
  assertExportContext(ctx);
  const center = opts.center !== false;
  const fit = checkBleFit(ctx, opts.deviceWidth, opts.deviceHeight, center);
  if (!fit.ok) {
    throw new Error(fit.reason ?? '设备无法容纳当前工作区，无法生成 BLE 数据。');
  }
  const deviceW = fit.deviceWidth;
  const deviceH = fit.deviceHeight;
  const offsetX = fit.offsetX;
  const offsetY = fit.offsetY;

  const stats = getPatternStats(ctx.pattern, ctx.palette);
  const ws = expandToWorkspace(ctx.pattern, ctx.placement);
  const pointsByCode = new Map<string, Array<[number, number]>>();
  for (const u of stats.usedColors) pointsByCode.set(u.color.code, []);

  for (let wy = 0; wy < ws.height; wy++) {
    for (let wx = 0; wx < ws.width; wx++) {
      const code = ws.cells[wy * ws.width + wx];
      if (code == null) continue;
      let pts = pointsByCode.get(code);
      if (!pts) {
        pts = [];
        pointsByCode.set(code, pts);
      }
      const dx = wx + offsetX;
      const dy = wy + offsetY;
      if (dx < 0 || dx > 255 || dy < 0 || dy > 255) {
        throw new Error(`坐标 (${dx}, ${dy}) 超出协议允许的 0–255 范围，无法生成 BLE 数据。`);
      }
      pts.push([dx, dy]);
    }
  }

  const frames: BleFrame[] = [];
  frames.push({
    cmd: 0x01,
    label: '清屏（0x01）',
    bytes: Uint8Array.from([0x01]),
  });

  const manifestColors: BleManifestColor[] = [];
  let totalPoints = 0;

  for (const u of stats.usedColors) {
    const code = u.color.code;
    const pts = pointsByCode.get(code) ?? [];
    if (pts.length === 0) continue;
    const rgb = toRgb(u.color.rgb);
    const colorRef: BleColorRef = {
      code,
      name: u.color.name || code,
      hex: u.color.hex,
      rgb,
    };
    const totalPackets = Math.ceil(pts.length / BLE_MAX_POINTS_PER_PACKET);
    for (let p = 0; p < totalPackets; p++) {
      const chunk = pts.slice(p * BLE_MAX_POINTS_PER_PACKET, (p + 1) * BLE_MAX_POINTS_PER_PACKET);
      const bytes = new Uint8Array(BLE_DRAW_HEADER_BYTES + chunk.length * 2);
      bytes[0] = 0x02;
      bytes[1] = rgb[0];
      bytes[2] = rgb[1];
      bytes[3] = rgb[2];
      for (let i = 0; i < chunk.length; i++) {
        bytes[4 + i * 2] = chunk[i][0];
        bytes[5 + i * 2] = chunk[i][1];
      }
      if (bytes.length > BLE_MAX_PACKET_BYTES) {
        throw new Error(`BLE 单包 ${bytes.length} 字节超过 ${BLE_MAX_PACKET_BYTES} 字节上限。`);
      }
      frames.push({
        cmd: 0x02,
        label: `绘制 ${code}（${chunk.length} 点，第 ${p + 1}/${totalPackets} 包）`,
        bytes,
        points: chunk.length,
        color: colorRef,
        packetIndex: p + 1,
        packetTotal: totalPackets,
      });
    }
    totalPoints += pts.length;
    manifestColors.push({
      ...colorRef,
      count: pts.length,
      packets: totalPackets,
    });
  }

  frames.push({
    cmd: 0x03,
    label: '提交显示（0x03）',
    bytes: Uint8Array.from([0x03]),
  });

  let byteLength = 0;
  for (const f of frames) byteLength += f.bytes.length;
  const bin = new Uint8Array(byteLength);
  let at = 0;
  for (const f of frames) {
    bin.set(f.bytes, at);
    at += f.bytes.length;
  }

  const manifest: BleManifest = {
    schema: 'douge-ble-manifest',
    version: 1,
    protocol: {
      name: BLE_PROTOCOL_NAME,
      version: BLE_PROTOCOL_VERSION,
      source: BLE_PROTOCOL_SOURCE,
      doc: BLE_PROTOCOL_DOC,
      serviceUuid: BLE_SERVICE_UUID,
      characteristicUuid: BLE_CHARACTERISTIC_UUID,
      deviceNamePatterns: BLE_DEVICE_NAME_PATTERNS,
    },
    title: ctx.title || '未命名图纸',
    generatedAt: ctx.generatedAt || new Date().toISOString(),
    device: { width: deviceW, height: deviceH },
    workspace: { width: ws.width, height: ws.height },
    offset: { x: offsetX, y: offsetY, center },
    points: totalPoints,
    colorCount: manifestColors.length,
    colors: manifestColors,
    frames: frames.length,
    packets: frames.length,
    bytes: bin.length,
    packetLengths: frames.map((f) => f.bytes.length),
    maxPacketBytes: BLE_MAX_PACKET_BYTES,
    maxPointsPerPacket: BLE_MAX_POINTS_PER_PACKET,
    checksum: { algorithm: 'FNV-1a-32', value: fnv1aBytesHex(bin) },
    warning: BLE_WARNING,
    licenseNote: BLE_LICENSE_NOTE,
    notes: [
      '命令集：清屏 [0x01] → 绘制 [0x02, R,G,B, X1,Y1, X2,Y2, ...] → 提交显示 [0x03]；未包含亮度 [0x04]、握手 [0x10]/[0x11] 等可选帧。',
      '分包：单包 ≤ 180 字节，每包最多 88 个点（4 + 2×88 = 180）；同包同色；frames[i].bytes 对应一次 BLE 写入，帧顺序即发送顺序。',
      '坐标：原点左上、x 向右、y 向下；工作区按设备分辨率居中（见 offset）；坐标范围 0–255。',
      '颜色：按用量降序（同量按色号自然序），与 BOM 一致；RGB 取色卡参考值。',
      '设备侧 Service/Characteristic UUID 与设备名格式来自协议文档；设备分辨率请与实机一致。',
      'bin 为所有帧的拼接（无长度前缀）；重放请使用 frames 或 manifest.packetLengths 拆分。',
    ],
  };

  return { bin, frames, manifest };
}

/* ------------------------------------------------------------------ 解析（测试 / 校验） */

export interface ParsedBleFrame {
  cmd: number;
  bytes: Uint8Array;
  rgb?: RGB;
  points?: Array<[number, number]>;
  brightness?: number;
}

/**
 * 解析 BLE 包（用于测试与接收端校验）。
 *
 * - 传入 `Uint8Array[]`：每个元素视为一个完整 BLE 包（与 `BlePackage.frames[i].bytes` 一致）；
 * - 传入 `Uint8Array`：默认视为单个包；如同时给出 `packetLengths`，按长度拆包；
 * - 校验单包 ≤ 180 字节、draw 帧 4+2n 且 n ≤ 88、clear/show 帧长度为 1；
 * - 遇到未知指令或格式错误抛出中文 Error。
 */
export function parseBlePackets(
  input: Uint8Array | Uint8Array[],
  packetLengths?: number[],
): ParsedBleFrame[] {
  let packets: Uint8Array[];
  if (Array.isArray(input)) {
    packets = input;
  } else if (packetLengths && packetLengths.length) {
    packets = [];
    let at = 0;
    for (const len of packetLengths) {
      if (!Number.isInteger(len) || len <= 0) throw new Error('packetLengths 含非法包长度。');
      if (at + len > input.length) throw new Error('packetLengths 与 bin 长度不一致。');
      packets.push(input.slice(at, at + len));
      at += len;
    }
    if (at !== input.length) throw new Error('packetLengths 与 bin 长度不一致。');
  } else {
    packets = [input];
  }

  const out: ParsedBleFrame[] = [];
  packets.forEach((bytes, packetNo) => {
    if (!(bytes instanceof Uint8Array)) {
      throw new Error(`第 ${packetNo + 1} 包不是 Uint8Array。`);
    }
    if (bytes.length === 0) throw new Error(`第 ${packetNo + 1} 包为空。`);
    if (bytes.length > BLE_MAX_PACKET_BYTES) {
      throw new Error(
        `第 ${packetNo + 1} 包 ${bytes.length} 字节超过单包 ${BLE_MAX_PACKET_BYTES} 字节上限。`,
      );
    }
    const cmd = bytes[0];
    if (cmd === 0x01 || cmd === 0x03) {
      if (bytes.length !== 1) {
        throw new Error(`第 ${packetNo + 1} 包：指令 0x${cmd.toString(16)} 应为 1 字节。`);
      }
      out.push({ cmd, bytes });
      return;
    }
    if (cmd === 0x02) {
      const payload = bytes.length - 4;
      if (payload < 2 || payload % 2 !== 0) {
        throw new Error(`第 ${packetNo + 1} 包：绘制帧长度 ${bytes.length} 非法（应为 4+2n）。`);
      }
      const points: Array<[number, number]> = [];
      for (let i = 4; i < bytes.length; i += 2) points.push([bytes[i], bytes[i + 1]]);
      if (points.length > BLE_MAX_POINTS_PER_PACKET) {
        throw new Error(
          `第 ${packetNo + 1} 包：${points.length} 个点超过每包 ${BLE_MAX_POINTS_PER_PACKET} 点上限。`,
        );
      }
      out.push({
        cmd,
        bytes,
        rgb: [bytes[1], bytes[2], bytes[3]],
        points,
      });
      return;
    }
    if (cmd === 0x04) {
      if (bytes.length !== 2) {
        throw new Error(`第 ${packetNo + 1} 包：亮度帧应为 2 字节。`);
      }
      out.push({ cmd, bytes, brightness: bytes[1] });
      return;
    }
    throw new Error(`第 ${packetNo + 1} 包：不支持的 BLE 指令 0x${cmd.toString(16)}。`);
  });
  return out;
}

/** 按 manifest.packetLengths 把 bin 拆回单包（回放 / 发送用） */
export function splitBleBin(bin: Uint8Array, packetLengths: number[]): Uint8Array[] {
  const out: Uint8Array[] = [];
  let at = 0;
  for (const len of packetLengths) {
    if (!Number.isInteger(len) || len <= 0 || at + len > bin.length) {
      throw new Error('packetLengths 与 bin 不一致，无法拆包。');
    }
    out.push(bin.slice(at, at + len));
    at += len;
  }
  if (at !== bin.length) throw new Error('packetLengths 与 bin 长度不一致，无法拆包。');
  return out;
}
