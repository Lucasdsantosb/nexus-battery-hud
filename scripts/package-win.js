'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { buildFullscreenWatch } = require('./build-fullscreen');

if (process.platform !== 'win32' || process.arch !== 'x64') {
  throw new Error('Use Node.js x64 no Windows para gerar esta versão.');
}

const root = path.join(__dirname, '..');
const output = path.resolve(process.argv[2] ?? path.join(root, 'dist', 'NEXUS'));
const electron = require('electron');
const runtime = path.dirname(electron);
if (fs.existsSync(output)) throw new Error(`Escolha uma pasta de destino nova: ${output}`);

fs.cpSync(runtime, output, { recursive: true });
fs.renameSync(path.join(output, 'electron.exe'), path.join(output, 'NEXUS.exe'));
const app = path.join(output, 'resources', 'app');
fs.mkdirSync(app, { recursive: true });
for (const file of ['package.json', 'config.json', 'src', 'assets']) {
  fs.cpSync(path.join(root, file), path.join(app, file), { recursive: true });
}
fs.mkdirSync(path.join(app, 'scripts'), { recursive: true });
for (const file of ['install-network.ps1', 'toggle-network.ps1']) {
  fs.copyFileSync(path.join(root, 'scripts', file), path.join(app, 'scripts', file));
}
buildFullscreenWatch(path.join(app, 'native'));
const executable = path.join(output, 'NEXUS.exe');
const icon = path.join(root, require('../package.json').build.win.icon);
require('rcedit').rcedit(executable, { icon }).then(() => console.log(executable)).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
