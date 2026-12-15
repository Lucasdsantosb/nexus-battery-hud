'use strict';

const { app, ipcMain, Menu, dialog, nativeImage, powerSaveBlocker } = require('electron');
const path = require('node:path');
const { createModuleHost } = require('./modules');
const { createBatteryModule } = require('./modules/battery');
const { openPreferences, validInterval } = require('./preferences');
const { createWindows } = require('./windows');
const network = require('./modules/network');
const { createSystemModule } = require('./modules/system');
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
      network, require('./modules/power-schedule'), createSystemModule(powerSaveBlocker),
      createBatteryModule({ ...config, pollMs: preferences.state.pollMs }, path.join(root, 'assets', 'devices'),
        path.join(app.getPath('userData'), 'device-images')),
    ], (id, state) => windows.broadcast('hud:module-update', id, state));

    register('hud:read', () => ({ state: modules.read('battery'), config: {
      pollMs: preferences.state.pollMs,
      lowPercent: config.lowPercent,
      criticalPercent: config.criticalPercent,
      canAutoStart: process.platform === 'win32' && app.isPackaged,
    } }), true);
    register('hud:network', () => modules.read('network'));
    register('hud:deadline', () => modules.read('power-schedule'));
    register('hud:schedule', time => modules.perform('power-schedule', 'schedule', time));
    register('hud:cancel', deadline => modules.perform('power-schedule', 'cancel', deadline));
    register('hud:restore-photo', id => modules.perform('battery', 'savePhoto', id, null));
    register('hud:install-network', () => modules.perform('network', 'install'));
    register('hud:set-adapter', (id, enabled) => modules.perform('network', 'setEnabled', id, enabled));
    register('hud:system', () => modules.read('system'));
    register('hud:set-plan', (id) => modules.perform('system', 'setPlan', id));
    register('hud:caffeine', (enabled) => modules.perform('system', 'setCaffeine', enabled));
    register('hud:choose-photo', async (id) => {
      if (!modules.read('battery').devices.some((device) => device.id === id)) throw new Error('Dispositivo indisponível.');
      const choice = await dialog.showOpenDialog({ title: 'Escolher foto do dispositivo', properties: ['openFile'],
        filters: [{ name: 'Imagem', extensions: ['png', 'jpg', 'jpeg'] }] });
      if (choice.canceled) return;
      const image = nativeImage.createFromPath(choice.filePaths[0]);
      if (image.isEmpty()) throw new Error('O Windows não conseguiu abrir essa imagem.');
      const { width, height } = image.getSize();
      const thumb = width >= height ? image.resize({ width: 240 }) : image.resize({ height: 240 });
      await modules.perform('battery', 'savePhoto', id, thumb.toPNG());
    });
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
    register('hud:mini-drag', (start) => windows.miniDrag(start), true);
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
