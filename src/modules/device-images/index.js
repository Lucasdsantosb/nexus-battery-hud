'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { randomUUID } = require('node:crypto');
const { customFile, normalizeKey } = require('../battery/photos');

const products = [
  { match: /\bwh[\s-]?1000xm5\b/i, model: 'WH-1000XM5', page: 'https://electronics.sony.com/audio/headphones/headband/p/wh1000xm5-b' },
  { match: /\bmx master 3s\b/i, model: 'MX Master 3S', page: 'https://www.logitech.com/en-us/products/mice/mx-master-3s.html' },
  { match: /\bairpods 4\b/i, model: 'AirPods 4', page: 'https://www.apple.com/airpods-4/' },
];
const domains = ['sony.com','sony.net','sony.scene7.com','logitech.com','logi.com','apple.com','cdn-apple.com'];

function identify(device) {
  const label = [device.brand,device.model,device.name].filter(Boolean).join(' ');
  const hardware = [device.id,device.hardware].join(' ');
  if (!/dualsense\s*edge/i.test(label) && (/dualsense/i.test(label) ||
      /054c.{0,24}0ce6/i.test(hardware) || /wireless controller/i.test(label) && /playstation 5|\bps5\b/i.test(label))) {
    return { model: 'DualSense', file: 'dualsense.png' };
  }
  return products.find(item => item.match.test(label));
}

async function download(url, limit, signal, redirects = 3) {
  const address = new URL(url);
  if (address.protocol !== 'https:' || !domains.some(host => address.hostname === host || address.hostname.endsWith('.' + host))) {
    throw new Error('Domínio desconhecido');
  }
  const response = await fetch(address, { signal, redirect: 'manual' });
  if (response.status >= 300 && response.status < 400 && redirects) {
    await response.body?.cancel();
    return download(new URL(response.headers.get('location'), address), limit, signal, redirects - 1);
  }
  if (!response.ok) throw new Error('Fonte indisponível');
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > limit) throw new Error('Arquivo grande');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function fetchPhoto(product, file) {
  const signal = AbortSignal.timeout(12000);
  const html = (await download(product.page, 4000000, signal)).toString();
  const meta = html.match(/<meta\b[^>]*\bog:image["'][^>]*>/i)?.[0];
  const src = meta?.match(/content=["']([^"']+)["']/i)?.[1]?.replaceAll('&amp;', '&');
  if (!src) return;
  const bytes = await download(new URL(src, product.page), 3500000, signal);
  const image = require('electron').nativeImage.createFromBuffer(bytes);
  if (image.isEmpty()) return;
  const temp = file + '.' + randomUUID();
  await fs.promises.writeFile(temp, image.resize({width:320}).toPNG());
  await fs.promises.rename(temp, file);
}

async function controllerModel() {
  const shell = path.join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe');
  const command = [
    'Get-PnpDevice -PresentOnly',
    'Where-Object { $_.FriendlyName -match "Wireless Controller|DualSense|Controle sem fio" }',
    'Select-Object -ExpandProperty InstanceId',
  ].join(' | ');
  const run = require('node:util').promisify(require('node:child_process').execFile);
  const { stdout } = await run(shell, ['-NoProfile', '-NonInteractive', '-Command', command],
    { windowsHide:true, timeout:10000 });
  const ids = stdout.split(/\r?\n/).filter(id => /VID.*PID/i.test(id));
  return ids.length > 0 && ids.every(id => /054c.{0,24}0ce6/i.test(id));
}

function createResolver(directory, catalog, refresh) {
  const controllers = new Map();
  const attempts = new Map();
  const cached = file => {
    const stat = fs.statSync(file, {throwIfNoEntry:false});
    return stat?.isFile() ? pathToFileURL(file).href + '?v=' + stat.mtimeMs : null;
  };
  return device => {
    let product = identify(device);
    if (!product && /^(wireless controller|controle sem fio)$/i.test(device.name) && !device.hardware && !device.model) {
      if ((attempts.get(device.id) || 0) < Date.now()) {
        attempts.set(device.id, Date.now() + 60000);
        controllerModel().then(found => {
          controllers.set(device.id, found);
          refresh();
        }).catch(() => {});
      }
      if (controllers.get(device.id)) product = { file: 'dualsense.png' };
    }
    const local = catalog(device);
    const fallback = local.filter(file => file.startsWith('categories/'));
    const originals = local.filter(file => !fallback.includes(file));
    const manual = cached(path.join(directory, 'custom', customFile(device.id)));
    const candidates = [manual, ...originals, product?.file].filter(Boolean);
    if (!candidates.length && product?.page) {
      const folder = path.join(directory, 'cache');
      const file = path.join(folder, normalizeKey(product.model) + '.png');
      const hit = cached(file);
      if (hit) candidates.push(hit);
      else if ((attempts.get(file) || 0) < Date.now()) {
        attempts.set(file, Date.now() + 86400000);
        fs.promises.mkdir(folder, {recursive:true}).then(() => fetchPhoto(product, file))
          .then(() => { if (cached(file)) refresh(); }).catch(() => {});
      }
    }
    return [...new Set([...candidates,...fallback,'default.svg'])];
  };
}
module.exports = { createResolver, identify };
