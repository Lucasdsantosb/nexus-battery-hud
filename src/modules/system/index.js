'use strict';
const path = require('node:path');
const { promisify } = require('node:util');
const run = promisify(require('node:child_process').execFile);
const plans = {
  '381b4222-f694-41f0-9685-ff5bb260df2e': 'Equilibrado',
  '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c': 'Alto desempenho',
};
const powercfg = path.join(process.env.SystemRoot, 'System32', 'powercfg.exe');
async function power(...args) {
  return (await run(powercfg, args, { windowsHide: true, timeout: 8000 })).stdout.toLowerCase();
}
function createSystemModule(blocker) {
  let blockId = null;
  function release() {
    if (blockId !== null) blocker.stop(blockId);
    blockId = null;
  }
  async function read() {
    const [list, active] = await Promise.all([power('/list'), power('/getactivescheme')]);
    return { caffeine: blockId !== null && blocker.isStarted(blockId), plans: Object.entries(plans).map(([id, label]) => ({
      id, label, available: list.includes(id), active: active.includes(id),
    })) };
  }
  return {
    id: 'system', read, start: () => release,
    actions: {
      async setPlan(id) {
        if (!Object.hasOwn(plans, id)) throw new Error('Plano de energia inválido.');
        await power('/setactive', id).catch(() => { throw new Error('O Windows não permitiu ativar esse plano de energia.'); });
        return read();
      },
      setCaffeine(active) {
        if (typeof active !== 'boolean') throw new Error('Estado inválido.');
        if (active && blockId === null) blockId = blocker.start('prevent-display-sleep');
        if (!active) release();
        return blockId !== null && blocker.isStarted(blockId);
      },
    },
  };
}
module.exports = { createSystemModule };
