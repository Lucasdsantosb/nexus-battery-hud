'use strict';

const { spawn } = require('node:child_process');
const { createInterface } = require('node:readline');

function watchFullscreen(window, executable, onState, onError) {
  const bytes = window.getNativeWindowHandle();
  const handle = bytes.length === 8 ? bytes.readBigInt64LE() : BigInt(bytes.readInt32LE());
  const processId = process.pid;
  const helper = spawn(executable, [String(processId), String(handle)], {
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  const lines = createInterface({ input: helper.stdout });
  let stopped = false;
  let heartbeat;

  function stop() {
    if (stopped) return;
    stopped = true;
    clearTimeout(heartbeat);
    lines.close();
    helper.kill();
  }

  function fail() {
    if (stopped) return;
    stop();
    onError(new Error('A detecção de tela cheia do Windows está indisponível.'));
  }

  heartbeat = setTimeout(fail, 3000);
  lines.on('line', (line) => {
    if (stopped || (line !== '0' && line !== '1')) return;
    clearTimeout(heartbeat);
    heartbeat = setTimeout(fail, 3000);
    onState(line === '1');
  });
  helper.on('error', fail);
  helper.on('exit', fail);
  return stop;
}

module.exports = { watchFullscreen };
