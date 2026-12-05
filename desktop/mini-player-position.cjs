const ICON_SIZE = 44;
const PANEL_WIDTH = 344;
const PANEL_HEIGHT = 78;
const MAX_PANEL_HEIGHT = 96;
const PANEL_SIZES = Object.freeze({
  compact: { width: PANEL_WIDTH, height: PANEL_HEIGHT, maxHeight: MAX_PANEL_HEIGHT },
  regular: { width: 380, height: 176, maxHeight: 212 },
});

function fitToArea(bounds, area) {
  const width = Math.min(bounds.width, area.width);
  const height = Math.min(bounds.height, area.height);
  return {
    x: Math.round(Math.max(area.x, Math.min(bounds.x, area.x + area.width - width))),
    y: Math.round(Math.max(area.y, Math.min(bounds.y, area.y + area.height - height))),
    width, height,
  };
}

function menuBounds(display, placement, size) {
  const { bounds, workArea } = display;
  const edge = workArea.x + workArea.width;
  const bottom = workArea.y + workArea.height;
  if (placement) {
    // 以工作区边缘距离保存位置。展开和换行以用户摆放的那一角为锚。
    const x = placement.fromRight ? edge - placement.edgeGap - size.width : workArea.x + placement.edgeGap;
    return fitToArea({ ...size, x, y: bottom - placement.bottomGap - size.height }, workArea);
  }

  const margin = 12;
  const screenBottom = bounds.y + bounds.height;
  // 只有初始位置为自动隐藏的任务栏留空，手动拖动按工作区边界计算。
  const defaultBottom = screenBottom - bottom < margin ? screenBottom - 56 : bottom;
  return fitToArea({ ...size, x: workArea.x + margin, y: defaultBottom - size.height - margin }, workArea);
}

function placementFromBounds(bounds, display) {
  const area = display.workArea;
  const fromRight = bounds.x + bounds.width / 2 >= area.x + area.width / 2;
  const edgeGap = fromRight ? area.x + area.width - bounds.x - bounds.width : bounds.x - area.x;
  return {
    displayId: display.id,
    fromRight,
    edgeGap: Math.max(0, edgeGap),
    bottomGap: Math.max(0, area.y + area.height - bounds.y - bounds.height),
  };
}

function isPlacement(value) {
  return value && Number.isInteger(value.displayId) && typeof value.fromRight === 'boolean'
    && Number.isFinite(value.edgeGap) && value.edgeGap >= 0
    && Number.isFinite(value.bottomGap) && value.bottomGap >= 0;
}

module.exports = { ICON_SIZE, PANEL_WIDTH, PANEL_HEIGHT, MAX_PANEL_HEIGHT, PANEL_SIZES, fitToArea, menuBounds, placementFromBounds, isPlacement };
