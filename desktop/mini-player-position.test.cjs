const assert = require('node:assert/strict');
const { test } = require('node:test');
const { ICON_SIZE, PANEL_WIDTH, PANEL_HEIGHT, MAX_PANEL_HEIGHT, fitToArea, menuBounds, placementFromBounds, isPlacement } =
  require('./mini-player-position.cjs');

const primary = {
  id: 10,
  bounds: { x: 0, y: 0, width: 1920, height: 1080 },
  workArea: { x: 0, y: 0, width: 1920, height: 1040 },
};
const icon = { width: ICON_SIZE, height: ICON_SIZE };
const panel = { width: PANEL_WIDTH, height: PANEL_HEIGHT };

test('默认入口留出任务栏空间，正常和自动隐藏工作区均可重新定位', () => {
  assert.deepEqual(menuBounds(primary, undefined, icon), { x: 12, y: 984, ...icon });
  const hiddenTaskbar = { ...primary, workArea: primary.bounds };
  assert.deepEqual(menuBounds(hiddenTaskbar, undefined, icon), { x: 12, y: 968, ...icon });
});

test('右侧入口展开向左，长歌词增高时保持右下角坐标', () => {
  const bounds = { x: 1846, y: 910, ...icon };
  const placement = placementFromBounds(bounds, primary);
  assert.deepEqual(placement, { displayId: 10, fromRight: true, edgeGap: 30, bottomGap: 86 });
  assert.deepEqual(menuBounds(primary, placement, panel), { x: 1546, y: 876, ...panel });
  const taller = { ...panel, height: MAX_PANEL_HEIGHT };
  assert.deepEqual(menuBounds(primary, placement, taller), { x: 1546, y: 858, ...taller });
});

test('左侧位置随负坐标屏幕移动，分辨率变小也不会把窗口挤出工作区', () => {
  const second = {
    id: 20,
    bounds: { x: -1280, y: 60, width: 1280, height: 900 },
    workArea: { x: -1280, y: 60, width: 1280, height: 860 },
  };
  const placement = placementFromBounds({ x: -1150, y: 600, ...panel }, second);
  assert.deepEqual(placement, { displayId: 20, fromRight: false, edgeGap: 130, bottomGap: 242 });
  assert.deepEqual(menuBounds(second, placement, icon), { x: -1150, y: 634, ...icon });
  const small = { ...primary, workArea: { x: 50, y: 50, width: 380, height: 300 } };
  assert.deepEqual(menuBounds(small, placement, panel), { x: 86, y: 50, ...panel });
  assert.deepEqual(fitToArea({ x: -900, y: 950, ...panel }, small.workArea), { x: 50, y: 272, ...panel });
});

test('空位置、非数字偏移及损坏记录不会当作已保存位置', () => {
  assert.equal(Boolean(isPlacement(undefined)), false);
  assert.equal(Boolean(isPlacement({ displayId: 1, fromRight: 'true', edgeGap: 20, bottomGap: 10 })), false);
  assert.equal(Boolean(isPlacement({ displayId: 1, fromRight: true, edgeGap: Infinity, bottomGap: 10 })), false);
  assert.equal(Boolean(isPlacement({ displayId: 1, fromRight: true, edgeGap: 20, bottomGap: 10 })), true);
});
