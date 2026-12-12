'use strict';

const { startCollector } = require('./collector');
const { loadPhotoCatalog } = require('./photos');

function createBatteryModule(config, photosDirectory) {
  const photoCandidates = loadPhotoCatalog(photosDirectory);
  let state = { status: 'loading', devices: [], checkedAt: null };
  let collector;

  return {
    id: 'battery',
    read: () => state,
    start(publish) {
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
      setIntervalMs(interval) { collector.setIntervalMs(interval); },
    },
  };
}

module.exports = { createBatteryModule };
