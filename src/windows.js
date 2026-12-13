'use strict';

const { app, BrowserWindow, screen } = require('electron');
const path = require('node:path');
const { listDisplays, defaultDisplay, panelBounds } = require('./monitors');
const { watchFullscreen } = require('./fullscreen');

function createWindows(root, config, preferences) {
  const miniSize = { width: 386, height: 224 };
  let panel;
  let mini;
  let miniLoaded;
  let miniMode = false;
  let switching = false;
  let quitting = false;
  let stopWatch;
  let dragTimer;

  function endMiniDrag() {
    if (!dragTimer) return;
    clearInterval(dragTimer);
    dragTimer = null;
    if (mini && !mini.isDestroyed()) rememberPosition(mini, true);
  }

  function beginMiniDrag() {
    if (!miniMode || !mini?.isVisible() || dragTimer) return;
    const start = screen.getCursorScreenPoint();
    const bounds = mini.getBounds();
    const offsetX = start.x - bounds.x;
    const offsetY = start.y - bounds.y;
    if (offsetX < 0 || offsetX >= bounds.width || offsetY < -8 || offsetY > 48) return;
    let previous = start;
    dragTimer = setInterval(() => {
      const cursor = screen.getCursorScreenPoint();
      if (cursor.x === previous.x && cursor.y === previous.y) return;
      previous = cursor;
      mini.setPosition(cursor.x - offsetX, cursor.y - offsetY);
    }, 16);
  }

  function boundsFor(isMini, requestedDisplay) {
    const position = requestedDisplay ? null : preferences.state[isMini ? 'miniPosition' : 'position'];
    const saved = listDisplays(screen).find(({ id }) => id === position?.displayId);
    const preferred = isMini && panel ? screen.getDisplayMatching(panel.getBounds()) : defaultDisplay(screen);
    const display = requestedDisplay ?? saved ?? (position ? screen.getPrimaryDisplay() : preferred);
    if (!isMini) return panelBounds(display, config, position && saved ? position : null);
    const { workArea: area } = display;
    const width = Math.min(area.width, miniSize.width);
    const height = Math.min(area.height, miniSize.height);
    const right = area.x + area.width - width;
    const bottom = area.y + area.height - height;
    return {
      x: Math.min(right, Math.max(area.x, saved ? position.x : right - 14)),
      y: Math.min(bottom, Math.max(area.y, saved ? position.y : bottom - 14)),
      width,
      height,
    };
  }

  function monitorSettings() {
    const active = screen.getDisplayMatching(panel.getBounds()).id;
    return listDisplays(screen).map(({ id }, index) => ({
      id, label: `Monitor ${index + 1}${index === 0 ? ' · principal' : ''}`, active: id === active,
    }));
  }

  function rememberPosition(window, isMini) {
    if (window.isMinimized()) return;
    const bounds = window.getBounds();
    const display = screen.getDisplayMatching(bounds);
    try {
      preferences.update({ [isMini ? 'miniPosition' : 'position']: {
        x: bounds.x, y: bounds.y, displayId: display.id,
      } });
    } catch (error) {
      console.warn('Gravação da posição da janela:', error.message);
    }
    if (!isMini) window.webContents.send('hud:monitors', monitorSettings());
  }

  function placeWindows() {
    if (panel && !panel.isMinimized()) {
      panel.setBounds(boundsFor(false));
      panel.webContents.send('hud:monitors', monitorSettings());
    }
    if (mini) mini.setBounds(boundsFor(true));
  }

  function makeWindow(isMini) {
    const window = new BrowserWindow({
      ...boundsFor(isMini),
      title: isMini ? 'NEXUS // Mini-player' : 'NEXUS // BATTERY HUD',
      icon: path.join(root, 'assets', 'app', 'icon.ico'),
      frame: false,
      resizable: false,
      movable: true,
      maximizable: false,
      fullscreenable: false,
      show: false,
      backgroundColor: '#050506',
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'),
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
      },
    });
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    window.webContents.on('will-navigate', (event) => event.preventDefault());
    window.on('moved', () => {
      if (isMini && dragTimer) return;
      rememberPosition(window, isMini);
      const desired = boundsFor(isMini);
      const actual = window.getBounds();
      if (desired.height !== actual.height || desired.width !== actual.width) window.setBounds(desired);
    });
    return window;
  }

  function open() {
    panel = makeWindow(false);
    panel.once('ready-to-show', () => panel.show());
    panel.on('close', () => rememberPosition(panel, false));
    panel.on('closed', () => {
      panel = null;
      if (!quitting) app.quit();
    });
    void panel.loadFile(path.join(__dirname, 'renderer', 'index.html'));
    for (const event of ['display-added', 'display-removed', 'display-metrics-changed']) {
      screen.on(event, placeWindows);
    }
  }

  function openPanel(focus = true) {
    endMiniDrag();
    miniMode = false;
    panel?.webContents.send('hud:mini-mode', false);
    stopWatch?.();
    stopWatch = null;
    if (mini) {
      if (mini.isVisible()) rememberPosition(mini, true);
      mini.setAlwaysOnTop(false);
      mini.hide();
    }
    if (!panel || quitting) return;
    if (panel.isMinimized()) panel.restore();
    panel.setBounds(boundsFor(false));
    panel.webContents.send('hud:monitors', monitorSettings());
    if (focus) panel.show();
    else panel.showInactive();
  }

  function createMini() {
    mini = makeWindow(true);
    mini.on('blur', endMiniDrag);
    mini.on('hide', endMiniDrag);
    mini.on('close', (event) => {
      if (quitting) return;
      event.preventDefault();
      openPanel();
    });
    mini.on('closed', () => { mini = null; });
    return mini.loadFile(path.join(__dirname, 'renderer', 'mini.html'));
  }

  async function openMini() {
    if (miniMode || switching) return;
    switching = true;
    let lastDecision;
    let watchError;
    try {
      if (!mini) miniLoaded = createMini();
      mini.setBounds(boundsFor(true));
      function showMiniWhenAllowed(blocked, focus = false) {
        if (!miniMode || quitting || !mini || mini.isDestroyed()) return;
        if (blocked) {
          if (mini.isVisible()) mini.hide();
          if (mini.isAlwaysOnTop()) mini.setAlwaysOnTop(false);
        } else if (!mini.isVisible()) {
          mini.setAlwaysOnTop(true, 'floating');
          if (focus) mini.show();
          else mini.showInactive();
        }
      }
      const ready = new Promise((resolve, reject) => {
        stopWatch = watchFullscreen(mini, path.join(root, 'native', 'fullscreen-watch.exe'), (blocked) => {
          lastDecision = blocked;
          resolve();
          showMiniWhenAllowed(blocked);
        }, (error) => {
          watchError = error;
          reject(error);
          if (miniMode) {
            openPanel(false);
            panel?.webContents.send('hud:window-error', error.message);
          }
        });
      });
      await Promise.all([ready, miniLoaded]);
      if (watchError) throw watchError;
      if (quitting || !panel) return;
      rememberPosition(panel, false);
      miniMode = true;
      panel.webContents.send('hud:mini-mode', true);
      panel.hide();
      showMiniWhenAllowed(lastDecision, true);
    } catch (error) {
      stopWatch?.();
      stopWatch = null;
      throw error;
    } finally {
      switching = false;
    }
  }

  return {
    open,
    restore() { openPanel(); },
    miniDrag(start) {
      if (start === true) beginMiniDrag();
      else endMiniDrag();
    },
    setMini(enabled) { return enabled ? openMini() : openPanel(); },
    monitorSettings,
    selectMonitor(id) {
      const display = listDisplays(screen).find((entry) => entry.id === id);
      if (display && display.id !== screen.getDisplayMatching(panel.getBounds()).id) {
        panel.setBounds(boundsFor(false, display));
        rememberPosition(panel, false);
      }
      return monitorSettings();
    },
    sender(event, allowMini) {
      return [panel, allowMini ? mini : null].some((window) =>
        window && event.sender === window.webContents && event.senderFrame === window.webContents.mainFrame);
    },
    broadcast(channel, ...args) {
      for (const window of [panel, mini]) {
        if (window && !window.isDestroyed()) window.webContents.send(channel, ...args);
      }
    },
    minimize() { panel.minimize(); },
    stop() {
      endMiniDrag();
      quitting = true;
      stopWatch?.();
    },
  };
}

module.exports = { createWindows };
