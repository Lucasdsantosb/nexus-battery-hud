'use strict';

const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const run = promisify(execFile);

function cleanText(value, max = 140) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function flag(value) {
  return typeof value === 'boolean' ? value : null;
}

function normalize(json) {
  const raw = JSON.parse(json.replace(/^\uFEFF/, '').trim());
  if (!Array.isArray(raw)) throw new Error('O BatteryHub retornou uma estrutura inesperada.');
  const devices = new Map();
  const occurrences = new Map();
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const name = cleanText(item.name) || 'Dispositivo sem nome';
    const via = cleanText(item.via);
    const kind = cleanText(item.kind, 48).toLowerCase();
    const level = cleanText(item.level);
    const key = cleanText(item.key, 240);
    if (!key && !kind && !via && !item.name && item.percent == null &&
        flag(item.connected) === null && flag(item.charging) === null && !level) continue;
    const signature = JSON.stringify([kind, name, via]);
    const occurrence = (occurrences.get(signature) ?? 0) + (key ? 0 : 1);
    if (!key) occurrences.set(signature, occurrence);
    const id = key ? `key:${key}` : `fallback:${signature}:${occurrence}`;
    const percent = Number.isFinite(item.percent) && item.percent >= 0 && item.percent <= 100
      ? Math.round(item.percent)
      : null;
    devices.set(id, {
      id, name, model: cleanText(item.model), via, kind, percent, level,
      brand: cleanText(item.manufacturer || item.brand),
      hardware: [item.hardwareId, item.vendorId, item.productId, item.vid, item.pid].filter(Boolean).join(' ').slice(0,300),
      connected: flag(item.connected), charging: flag(item.charging), asleep: flag(item.asleep),
    });
  }
  if (raw.length && !devices.size) throw new Error('A resposta não contém registros reconhecíveis.');
  return [...devices.values()];
}

async function collect(config) {
  const { stdout } = await run(config.batteryHubExe, ['--json'], {
    windowsHide: true,
    timeout: config.timeoutMs,
    maxBuffer: 1024 * 1024,
    encoding: 'utf8',
  });
  return normalize(stdout);
}

function startCollector(config, publish, read = collect) {
  let timer;
  let stopped = false;
  let running = false;
  let pollMs = config.pollMs;
  let startedAt;
  let state = { status: 'loading', devices: [], checkedAt: null };

  function schedule() {
    clearTimeout(timer);
    if (!stopped && !running) {
      timer = setTimeout(poll, Math.max(0, pollMs - (Date.now() - startedAt)));
    }
  }

  async function poll() {
    running = true;
    startedAt = Date.now();
    try {
      const devices = await read(config);
      state = { status: 'live', devices, checkedAt: Date.now() };
    } catch (error) {
      console.warn('Consulta do BatteryHub:', error.code ?? error.message);
      state = { ...state, status: state.checkedAt ? 'stale' : 'error' };
    }
    if (stopped) return;
    publish(state);
    running = false;
    schedule();
  }

  void poll();
  return {
    setIntervalMs(value) { pollMs = value; schedule(); },
    stop() { stopped = true; clearTimeout(timer); },
  };
}

module.exports = { normalize, collect, startCollector };
