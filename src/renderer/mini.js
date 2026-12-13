'use strict';

const miniViews = new Map();
const miniUpdateTime = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' });
let miniConfig;
let pendingReading;

function miniDeviceStatus(device, fresh) {
  if (fresh && device.connected === true && device.charging !== true && device.percent !== null &&
      device.percent <= miniConfig.lowPercent) {
    const critical = device.percent <= miniConfig.criticalPercent;
    return { text: critical ? 'Bateria crítica' : 'Bateria fraca', alert: critical ? 'critical' : 'low' };
  }
  if (device.connected === false) return { text: 'Desconectado' };
  if (device.charging === true) return { text: 'Carregando' };
  if (device.asleep === true) return { text: 'Em repouso' };
  if (device.connected === true) return { text: device.via === '2.4 GHz receiver' ? 'Receptor 2,4 GHz' : device.via || 'Conectado' };
  return { text: 'Conexão desconhecida' };
}

function renderMini(state) {
  const feed = document.getElementById('mini-feed');
  const grid = document.getElementById('mini-devices');
  const connected = state.devices.filter((device) => device.connected === true).length;
  const messages = {
    loading: 'Consultando BatteryHub',
    live: `${connected} de ${state.devices.length} online`,
    stale: 'Leitura desatualizada',
    error: 'BatteryHub indisponível',
  };
  const updated = state.checkedAt ? ` · ${miniUpdateTime.format(state.checkedAt)}` : '';
  const summary = messages[state.status] + updated;
  if (feed.textContent !== summary) feed.textContent = summary;

  const current = new Set(state.devices.map(({ id }) => id));
  for (const [id, card] of miniViews) {
    if (!current.has(id)) {
      card.remove();
      miniViews.delete(id);
    }
  }
  state.devices.forEach((device, index) => {
    let card = miniViews.get(device.id);
    if (!card) {
      card = document.getElementById('mini-device-template').content.firstElementChild.cloneNode(true);
      miniViews.set(device.id, card);
      attachTilt(card);
    }
    const label = card.querySelector('.mini-name');
    label.textContent = label.title = device.name;
    showPhoto(card.querySelector('.device-photo'), device.photos, device.name);
    showBattery(card, device.percent);
    const { text, alert } = miniDeviceStatus(device, state.status === 'live');
    const status = card.querySelector('.mini-status');
    status.textContent = status.title = text;
    if (alert) card.dataset.alert = alert;
    else delete card.dataset.alert;
    if (grid.children[index] !== card) grid.insertBefore(card, grid.children[index] ?? null);
  });
}

document.getElementById('restore-panel').addEventListener('click', () => void window.nexus.setMini(false));
const titleBar = document.querySelector('.mini .topbar');
titleBar.addEventListener('pointerdown', (event) => {
  if (event.button !== 0 || event.target.closest('button')) return;
  titleBar.setPointerCapture(event.pointerId);
  void window.nexus.miniDrag(true);
});
titleBar.addEventListener('lostpointercapture', () => void window.nexus.miniDrag(false));
window.nexus.onUpdate((state) => {
  if (miniConfig) renderMini(state);
  else pendingReading = state;
});
window.nexus.read().then(({ state, config }) => {
  miniConfig = config;
  renderMini(pendingReading ?? state);
}).catch(() => {
  document.getElementById('mini-feed').textContent = 'Falha ao ler a telemetria';
});
