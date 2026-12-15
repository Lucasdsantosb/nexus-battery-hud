'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('nexus', {
  network: () => ipcRenderer.invoke('hud:network'),
  deadline: () => ipcRenderer.invoke('hud:deadline'),
  schedule: time => ipcRenderer.invoke('hud:schedule', time),
  cancel: deadline => ipcRenderer.invoke('hud:cancel', deadline),
  restorePhoto: id => ipcRenderer.invoke('hud:restore-photo', id),
  installNetwork: () => ipcRenderer.invoke('hud:install-network'),
  setAdapter: (id, enabled) => ipcRenderer.invoke('hud:set-adapter', id, enabled),
  system: () => ipcRenderer.invoke('hud:system'),
  setPlan: (id) => ipcRenderer.invoke('hud:set-plan', id),
  caffeine: (enabled) => ipcRenderer.invoke('hud:caffeine', enabled),
  choosePhoto: (id) => ipcRenderer.invoke('hud:choose-photo', id),
  onMiniMode: (update) => { ipcRenderer.on('hud:mini-mode', (_event, active) => update(active)); },
  read: () => ipcRenderer.invoke('hud:read'),
  minimize: () => ipcRenderer.invoke('hud:minimize'),
  close: () => ipcRenderer.invoke('hud:close'),
  getMonitors: () => ipcRenderer.invoke('hud:get-monitors'),
  selectMonitor: (id) => ipcRenderer.invoke('hud:select-monitor', id),
  setIntervalMs: (interval) => ipcRenderer.invoke('hud:set-interval', interval),
  setMini: (active) => ipcRenderer.invoke('hud:set-mini', active),
  miniDrag: (start) => ipcRenderer.invoke('hud:mini-drag', start),
  getStartup: () => ipcRenderer.invoke('hud:get-startup'),
  setStartup: (enabled) => ipcRenderer.invoke('hud:set-startup', enabled),
  onUpdate: (update) => {
    ipcRenderer.on('hud:module-update', (_event, id, state) => { if (id === 'battery') update(state); });
  },
  onMonitors: (update) => { ipcRenderer.on('hud:monitors', (_event, monitors) => update(monitors)); },
  onWindowError: (report) => { ipcRenderer.on('hud:window-error', (_event, message) => report(message)); },
});
