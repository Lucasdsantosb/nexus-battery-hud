'use strict';

const { app, ipcMain, Menu } = require('electron');
const path = require('node:path');
const { createModuleHost } = require('./modules');
const { createBatteryModule } = require('./modules/battery');
const { openPreferences, validInterval } = require('./preferences');
const { createWindows } = require('./windows');
const config = require('../config.json');

app.setName('NEXUS Battery HUD');
app.setAppUserModelId('NEXUS.BatteryHUD');
const root = path.join(__dirname, '..');
const login = { name: 'NEXUS.BatteryHUD', path: process.execPath };
let windows;
let modules;

function register(channel, handler, allowMini = false) {
  ipcMain.handle(channel, (event, ...args) => {
    if (!windows?.sender(event, allowMini)) throw new Error('Origem inválida.');
    return handler(...args);
  });
}

function startupEnabled() {
  const settings = app.getLoginItemSettings(login);
  return settings.openAtLogin && settings.launchItems.some((item) => item.name === login.name && item.enabled);
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => windows?.restore());
  app.on('window-all-closed', () => app.quit());
  app.on('before-quit', () => {
    windows?.stop();
    modules?.stop();
  });

  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    const preferences = openPreferences(path.join(app.getPath('userData'), 'preferences.json'),
      validInterval(config.pollMs) ? config.pollMs : 15000);
    windows = createWindows(root, config, preferences);
    modules = createModuleHost([
      createBatteryModule({ ...config, pollMs: preferences.state.pollMs }, path.join(root, 'assets', 'devices')),
    ], (id, state) => windows.broadcast('hud:module-update', id, state));

    register('hud:read', () => ({ state: modules.read('battery'), config: {
      pollMs: preferences.state.pollMs,
      lowPercent: config.lowPercent,
      criticalPercent: config.criticalPercent,
      canAutoStart: process.platform === 'win32' && app.isPackaged,
    } }), true);
    register('hud:get-monitors', () => windows.monitorSettings());
    register('hud:select-monitor', (displayId) => windows.selectMonitor(displayId));
    register('hud:set-interval', (pollMs) => {
      if (!validInterval(pollMs)) throw new Error('Intervalo inválido.');
      preferences.update({ pollMs });
      modules.perform('battery', 'setIntervalMs', pollMs);
      return preferences.state.pollMs;
    });
    register('hud:set-mini', (enabled) => {
      if (typeof enabled !== 'boolean') throw new Error('Modo inválido.');
      return windows.setMini(enabled);
    }, true);
    register('hud:minimize', () => windows.minimize());
    register('hud:close', () => app.quit());
    register('hud:get-startup', () => app.isPackaged && startupEnabled());
    register('hud:set-startup', (enabled) => {
      if (!app.isPackaged || typeof enabled !== 'boolean' || process.platform !== 'win32') return false;
      app.setLoginItemSettings({ ...login, openAtLogin: enabled, enabled: true });
      return startupEnabled();
    });
    modules.start();
    windows.open();
  }).catch((error) => {
    console.error(error);
    app.exit(1);
  });
}
