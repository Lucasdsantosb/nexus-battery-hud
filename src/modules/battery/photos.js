'use strict';

const fs = require('node:fs');
const path = require('node:path');

const { createHash } = require('node:crypto');
function customFile(id) {
  return createHash('sha256').update(id).digest('hex') + '.png';
}

function findCustomPhoto(directory, id) {
  const file = 'custom/' + customFile(id);
  try {
    const stat = fs.statSync(path.join(directory, file), { throwIfNoEntry: false });
    return stat?.isFile() ? file + '?v=' + stat.mtimeMs : null;
  } catch {
    return null;
  }
}
function categoryOf({ name, kind }) {
  const patterns = {
    mouse: /mouse|g pro|viper|deathadder|mx master/i,
    keyboard: /keyboard|teclado|keychron|k380|mx keys/i,
    gamepad: /controller|gamepad|controle|xbox|dualsense|dualshock|8bitdo/i,
    headset: /headset|headphone|fone|buds|airpods|wh-|wf-|jbl|hyperx|logitech g/i,
  };
  if (Object.hasOwn(patterns, kind)) return kind;
  return Object.keys(patterns).find((key) => patterns[key].test(name));
}

function normalizeKey(value) {
  return typeof value === 'string'
    ? value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '')
    : '';
}

function safePhoto(value) {
  return typeof value === 'string' && /^(?:custom\/|categories\/)?[a-z0-9][a-z0-9 _.-]*\.(?:png|jpeg|jpg|webp|avif|svg)$/i.test(value);
}

function toMap(value) {
  const map = new Map();
  for (const [key, file] of Object.entries(value ?? {})) {
    if (normalizeKey(key) && safePhoto(file)) map.set(normalizeKey(key), file);
  }
  return map;
}

function loadPhotoCatalog(directory) {
  let catalog;
  try {
    catalog = JSON.parse(fs.readFileSync(path.join(directory, 'photos.json'), 'utf8'));
  } catch (error) {
    console.warn('Leitura do catálogo de fotos:', error.message);
  }
  const ids = new Map(Object.entries(catalog?.byId ?? {}).filter(([, file]) => safePhoto(file)));
  const names = toMap(catalog?.byName);
  const models = toMap(catalog?.byModel);
  const kinds = toMap(catalog?.byType);
  return (device) => {
    const { id, name, model, kind } = device;
    const category = categoryOf(device);
    return [...new Set([
      findCustomPhoto(directory, id),
      ids.get(id),
      names.get(normalizeKey(name)),
      models.get(normalizeKey(model)) ?? models.get(normalizeKey(name)),
      kinds.get(normalizeKey(kind)),
      category ? 'categories/' + category + '.svg' : null,
    ].filter(Boolean))];
  };
}

module.exports = { loadPhotoCatalog, customFile, categoryOf, normalizeKey };
