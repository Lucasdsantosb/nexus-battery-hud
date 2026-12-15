'use strict';

const { startCollector } = require('./collector');
const fs = require('node:fs/promises');
const path = require('node:path');
const { loadPhotoCatalog, customFile } = require('./photos');

function createBatteryModule(config, photosDirectory, userImages = photosDirectory) {
  const photoCandidates = require('../device-images').createResolver(userImages, loadPhotoCatalog(photosDirectory), refresh);
  let state = { status: 'loading', devices: [], checkedAt: null };
  let collector;
  let publishUpdate;
  function refresh() {
    state = { ...state, devices: state.devices.map(device => ({ ...device, photos: photoCandidates(device) })) };
    publishUpdate(state);
  }

  return {
    id: 'battery',
    read: () => state,
    start(publish) {
      publishUpdate = publish;
      collector = startCollector(config, (snapshot) => {
        state = {
          ...snapshot,
          devices: snapshot.devices.map((device) => ({ ...device, photos: photoCandidates(device) })),
        };
        publish(state);
      });
      return () => collector.stop();
    },
    actions: {
      async savePhoto(id, png) {
        if (!state.devices.some((item) => item.id === id)) throw new Error('Dispositivo indisponível.');
        const folder = path.join(userImages, 'custom');
        await fs.mkdir(folder, { recursive: true });
        const target = path.join(folder, customFile(id));
        if (!png) {
          await fs.rm(target, {force:true});
          refresh();
          return;
        }
        const temporary = target + '.' + require('node:crypto').randomUUID();
        await fs.writeFile(temporary, png);
        await fs.rename(temporary, target);
        refresh();
      },
      setIntervalMs(interval) { collector.setIntervalMs(interval); },
    },
  };
}

module.exports = { createBatteryModule };
