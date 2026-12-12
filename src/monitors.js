'use strict';

function listDisplays(screen) {
  const primary = screen.getPrimaryDisplay();
  const others = screen.getAllDisplays()
    .filter(({ id }) => id !== primary.id)
    .sort((a, b) => a.bounds.x - b.bounds.x || a.bounds.y - b.bounds.y);
  return [primary, ...others];
}

function defaultDisplay(screen) {
  const [primary, ...others] = listDisplays(screen);
  return others.find(({ bounds }) => bounds.x >= primary.bounds.x + primary.bounds.width)
    ?? others[0] ?? primary;
}

function panelBounds(display, panel, position) {
  const area = display.workArea;
  const width = Math.min(area.width, Math.max(360, Number(panel.panelWidth) || 568));
  const height = Math.min(area.height, Math.max(510, Number(panel.panelHeight) || 800));
  const right = area.x + area.width - width;
  const bottom = area.y + area.height - height;
  const x = position?.x ?? (panel.side === 'left' ? area.x : right);
  const y = position?.y ?? area.y;
  return {
    x: Math.min(right, Math.max(area.x, x)),
    y: Math.min(bottom, Math.max(area.y, y)),
    width,
    height,
  };
}

module.exports = { listDisplays, defaultDisplay, panelBounds };
