'use strict';

const byId = (id) => document.getElementById(id);
const timeFormat = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' });
const updateFormat = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const dateFormat = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
const cards = new Map();
let config;
let pending;

function tick() {
  const now = new Date();
  byId('hours').textContent = timeFormat.format(now);
  byId('seconds').textContent = ':' + String(now.getSeconds()).padStart(2,'0');
  byId('clock').dateTime = now.toISOString();
  byId('date').textContent = dateFormat.format(now);
}

function makeCard(id) {
  const element = byId('device-template').content.firstElementChild.cloneNode(true);
  const segments = element.querySelector('.segments');
  for (let index = 0; index < 12; index++) segments.append(document.createElement('span'));
  const picker = element.querySelector('.photo-picker');
  element.append(element.querySelector('.reading-unit'));
  picker.addEventListener('contextmenu', async event => {
    event.preventDefault();
    if (confirm('Voltar à foto automática deste dispositivo?')) {
      try { await window.nexus.restorePhoto(id); }
      catch { byId('window-message').hidden = false; byId('window-message').textContent = 'Erro ao restaurar foto.'; }
    }
  });
  picker.addEventListener('click', async () => {
    picker.disabled = true;
    try { await window.nexus.choosePhoto(id); }
    catch {
      const message = byId('window-message');
      message.hidden = false;
      message.textContent = 'Falha ao aplicar a foto. Confira o arquivo e a permissão de escrita da pasta custom.';
    } finally { picker.disabled = false; }
  });
  attachTilt(element);
  cards.set(id, element);
  return element;
}

function renderCard(device, fresh) {
  const card = cards.get(device.id) ?? makeCard(device.id);
  const { charging, connected, percent } = device;
  const low = fresh && connected === true && charging !== true && percent !== null && percent <= config.lowPercent;
  const critical = low && percent <= config.criticalPercent;
  showBattery(card, percent);
  card.querySelector('.photo-picker').setAttribute('aria-label', 'Escolher foto de ' + device.name);
  showPhoto(card.querySelector('.device-photo'), device.photos, device.name);
  card.querySelector('.device-name').textContent = device.name;
  card.querySelector('.reading-unit').textContent = percent === null
    ? device.level || 'SEM PERCENTUAL'
    : charging ? 'Carregando' : (device.via || 'Bateria').replace('2.4 GHz receiver','USB · 2,4 GHz');
  card.querySelectorAll('.segments span').forEach((segment, index) => {
    segment.classList.toggle('active', index < Math.ceil((percent ?? 0) * 12 / 100));
  });
  const alert = card.querySelector('.battery-alert');
  alert.hidden = !low;
  alert.dataset.critical = String(critical);
  alert.textContent = critical ? 'BATERIA CRÍTICA' : 'BATERIA FRACA';
  return card;
}

function renderLinks(devices, checkedAt, fresh) {
  const rows = byId('link-rows');
  rows.replaceChildren();
  byId('links-empty').hidden = devices.length > 0;
  byId('links-empty').textContent = checkedAt ? 'Sem dispositivos na última leitura.' : 'Aguardando a primeira leitura.';
  for (const device of devices) {
    const row = byId('link-template').content.firstElementChild.cloneNode(true);
    const { connected, charging, via } = device;
    row.dataset.link = !fresh ? 'stale' : connected === true ? 'online' : 'inactive';
    row.querySelector('.link-device').textContent = device.name;
    row.querySelector('.link-connected').textContent = connected === null ? 'Desconhecida' : connected ? 'Conectado' : 'Desconectado';
    row.querySelector('.link-via').textContent = via === '2.4 GHz receiver' ? 'Receptor 2,4 GHz' : via || 'Não informada';
    row.querySelector('.link-charging').textContent = charging === null ? 'Desconhecido' : charging ? 'Carregando' : 'Fora da carga';
    const time = row.querySelector('.link-time');
    time.textContent = checkedAt ? updateFormat.format(checkedAt) : '—';
    if (checkedAt) {
      time.dateTime = new Date(checkedAt).toISOString();
      time.title = fresh ? 'Horário da leitura' : 'Última leitura válida';
    }
    rows.append(row);
  }
}

function render(state) {
  const { devices, status, checkedAt } = state;
  const connected = devices.filter((device) => device.connected === true).length;
  const unknown = devices.filter((device) => device.connected === null).length;
  const live = status === 'live';
  byId('strip').dataset.status = status;
  const statuses = {
    live: 'Leitura em tempo real',
    stale: 'Leitura desatualizada',
    loading: 'Consultando BatteryHub',
    error: 'BatteryHub indisponível',
  };
  const feed = byId('feed-status');
  if (feed.textContent !== statuses[status]) feed.textContent = statuses[status];
  byId('connections').textContent = checkedAt ? connected + ' / ' + devices.length : '—';
  byId('connections').title = unknown ? unknown + ' sem estado de conexão' : 'Conectados / detectados';
  const links = [...new Set(devices.filter(d => d.connected && d.via).map(d => d.via === '2.4 GHz receiver' ? '2,4 GHz' : d.via))];
  byId('summary-via').textContent = links.join(' + ') || '—';
  byId('summary-sync').textContent = checkedAt ? updateFormat.format(checkedAt) : '—';
  byId('device-count').textContent = checkedAt ? String(devices.length).padStart(2, '0') : '—';
  byId('empty').hidden = Boolean(devices.length);
  const emptyMessages = {
    live: 'O BatteryHub não encontrou dispositivos.',
    stale: 'A última leitura válida não tinha dispositivos.',
    loading: 'Aguardando leitura do BatteryHub.',
    error: 'Falha na leitura. O painel tentará novamente.',
  };
  byId('empty').textContent = emptyMessages[status];
  const current = new Set(devices.map(({ id }) => id));
  for (const [id, card] of cards) {
    if (!current.has(id)) {
      card.remove();
      cards.delete(id);
    }
  }
  const grid = byId('devices');
  devices.forEach((device, index) => {
    const card = renderCard(device, live);
    if (grid.children[index] !== card) grid.insertBefore(card, grid.children[index] ?? null);
  });
  renderLinks(devices, checkedAt, live);
}

function renderMonitors(monitors) {
  const group = byId('monitor-choices');
  const existing = new Map([...group.children].map((button) => [Number(button.dataset.id), button]));
  for (const [index, { id, label, active }] of monitors.entries()) {
    let button = existing.get(id);
    if (!button) {
      button = document.createElement('button');
      button.type = 'button';
      button.className = 'monitor-choice';
      button.dataset.id = id;
      button.addEventListener('click', async () => {
        const message = byId('settings-message');
        try {
          renderMonitors(await window.nexus.selectMonitor(id));
          message.textContent = '';
        } catch {
          message.textContent = 'Não foi possível mudar de monitor.';
        }
      });
    }
    button.textContent = label;
    button.setAttribute('aria-pressed', String(active));
    if (group.children[index] !== button) group.insertBefore(button, group.children[index] ?? null);
    existing.delete(id);
  }
  for (const button of existing.values()) button.remove();
}

function configureControls() {
  configureQuickControls();
  window.nexus.onMiniMode((active) => { byId('summary-mini').textContent = active ? 'Ativo' : 'Inativo'; });
  const settingsButton = byId('settings-button');
  const setting = byId('startup');
  const message = byId('settings-message');
  const interval = byId('poll-interval');
  const mini = byId('mini-mode');
  const windowMessage = byId('window-message');
  function showWindowError(error) {
    windowMessage.textContent = error;
    windowMessage.hidden = false;
  }
  window.nexus.onWindowError(showWindowError);
  mini.addEventListener('click', async () => {
    mini.disabled = true;
    windowMessage.hidden = true;
    try {
      await window.nexus.setMini(true);
    } catch {
      showWindowError('Não foi possível abrir o mini-player com a detecção de tela cheia.');
    } finally {
      mini.disabled = false;
    }
  });
  if (![...interval.options].some((option) => Number(option.value) === config.pollMs)) {
    interval.append(new Option(`${config.pollMs / 1000} segundos`, config.pollMs));
  }
  interval.value = config.pollMs;
  interval.addEventListener('change', async () => {
    interval.disabled = true;
    try {
      config.pollMs = await window.nexus.setIntervalMs(Number(interval.value));
      message.textContent = '';
    } catch {
      interval.value = config.pollMs;
      message.textContent = 'Não foi possível salvar a frequência de atualização.';
    } finally {
      interval.disabled = false;
    }
  });
  window.nexus.onMonitors(renderMonitors);
  byId('minimize').addEventListener('click', () => void window.nexus.minimize());
  byId('close').addEventListener('click', () => void window.nexus.close());
  settingsButton.addEventListener('click', async () => {
    const section = byId('settings');
    section.hidden = !section.hidden;
    byId('quick').hidden = true;
    byId('quick-button').setAttribute('aria-expanded', 'false');
    document.body.classList.toggle('subview', !section.hidden);
    if (!section.hidden) section.scrollIntoView({ block: 'nearest' });
    settingsButton.setAttribute('aria-expanded', String(!section.hidden));
    if (section.hidden) return;
    setting.disabled = true;
    message.textContent = '';
    try {
      renderMonitors(await window.nexus.getMonitors());
    } catch {
      message.textContent = 'Não foi possível listar os monitores.';
    }
    if (!config.canAutoStart) {
      setting.title = 'Inicialização com o Windows disponível na versão portátil.';
      return;
    }
    try {
      setting.checked = await window.nexus.getStartup();
      setting.disabled = false;
    } catch {
      message.textContent = 'Não foi possível ler esta configuração do Windows.';
    }
  });
  setting.addEventListener('change', async () => {
    const requested = setting.checked;
    setting.disabled = true;
    try {
      setting.checked = await window.nexus.setStartup(requested);
      message.textContent = setting.checked === requested ? '' : 'O Windows não confirmou a alteração.';
    } catch {
      setting.checked = !requested;
      message.textContent = 'Não foi possível alterar esta configuração do Windows.';
    } finally {
      setting.disabled = false;
    }
  });
}

tick();
setInterval(tick, 1000);
window.nexus.onUpdate((state) => {
  if (config) render(state);
  else pending = state;
});
window.nexus.read().then((initial) => {
  config = initial.config;
  configureControls();
  render(pending ?? initial.state);
}).catch((error) => {
  console.error(error);
  byId('feed-status').textContent = 'Falha ao iniciar o painel';
});
