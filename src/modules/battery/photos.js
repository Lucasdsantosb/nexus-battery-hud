'use strict';

const fs = require('node:fs');
const path = require('node:path');

const defaultPhoto = 'default.svg';

function normalizeKey(value) {
  return typeof value === 'string'
    ? value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '')
    : '';
}

function safePhoto(value) {
  return typeof value === 'string' && /^[a-z0-9][a-z0-9 _.-]*\.(?:png|jpeg|jpg|webp|avif|svg)$/i.test(value);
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
  const names = toMap(catalog?.byName);
  const models = toMap(catalog?.byModel);
  const kinds = toMap(catalog?.byType);
  const fallback = safePhoto(catalog?.fallback) ? catalog.fallback : defaultPhoto;

  return ({ name, model, kind }) => [...new Set([
    names.get(normalizeKey(name)),
    models.get(normalizeKey(model)) ?? models.get(normalizeKey(name)),
    kinds.get(normalizeKey(kind)),
    fallback,
    defaultPhoto,
  ].filter(Boolean))];
}

module.exports = { loadPhotoCatalog };
