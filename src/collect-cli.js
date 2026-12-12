'use strict';

const { collect } = require('./modules/battery/collector');
const config = require('../config.json');

collect(config).then((devices) => {
  console.log(JSON.stringify(devices, null, 2));
}).catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
