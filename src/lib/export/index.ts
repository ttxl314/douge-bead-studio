// SPDX-License-Identifier: MIT
/**
 * 导出模块统一出口（便于 App / 弹窗一次性引入）。
 *
 * 注意：`renderPatternPng` / `buildPdf` / `buildHardwareZip`（默认渲染器）需要浏览器
 * Canvas 环境；其余函数（estimatePdf / planPngOutput / SVG / CSV / JSON / BLE /
 * 文件命名等）为纯逻辑，可在 node 中调用。
 */
export * from './context';
export * from './common';
export * from './names';
export * from './png';
export * from './svg';
export * from './data';
export * from './ble';
export * from './hardware';
export * from './pdf';
