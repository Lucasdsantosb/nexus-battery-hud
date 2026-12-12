'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

function buildFullscreenWatch(directory) {
  const source = path.join(__dirname, '..', 'native', 'FullscreenWatch.cs');
  const output = path.join(directory, 'fullscreen-watch.exe');
  if (fs.existsSync(output) && fs.statSync(output).mtimeMs >= fs.statSync(source).mtimeMs) return;
  const compiler = path.join(process.env.SystemRoot || 'C:\\Windows', 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');
  fs.mkdirSync(directory, { recursive: true });
  execFileSync(compiler, ['/nologo', '/target:exe', '/platform:x64', `/out:${output}`, source], {
    stdio: 'inherit',
    windowsHide: true,
  });
}

if (require.main === module) buildFullscreenWatch(path.join(__dirname, '..', 'native'));
module.exports = { buildFullscreenWatch };
