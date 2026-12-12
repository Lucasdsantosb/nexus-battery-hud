'use strict';

const fs = require('node:fs');

function validInterval(value) {
  return Number.isInteger(value) && value >= 1000 && value <= 3600000 && value % 1000 === 0;
}

function readPosition(position) {
  return Number.isInteger(position?.x) && Number.isInteger(position?.y) && Number.isInteger(position?.displayId)
    ? position
    : null;
}

function openPreferences(file, defaultInterval) {
  let saved;
  try {
    saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') console.warn('Leitura das configurações:', error.message);
  }

  const state = {
    pollMs: validInterval(saved?.pollMs) ? saved.pollMs : defaultInterval,
    position: readPosition(saved?.position),
    miniPosition: readPosition(saved?.miniPosition),
  };
  return {
    state,
    update(change) {
      const next = { ...state, ...change };
      if (JSON.stringify(next) === JSON.stringify(state)) return;
      fs.writeFileSync(`${file}.tmp`, JSON.stringify(next, null, 2), { mode: 0o600 });
      fs.renameSync(`${file}.tmp`, file);
      Object.assign(state, next);
    },
  };
}

module.exports = { openPreferences, validInterval };
