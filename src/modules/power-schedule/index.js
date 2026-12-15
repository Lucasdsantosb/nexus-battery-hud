'use strict';
const path = require('node:path');
const run = require('node:util').promisify(require('node:child_process').execFile);
const shell = path.join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe');

function nextTime(value, now = new Date()) {
  if (typeof value !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) throw new Error('Horário inválido.');
  const [hour, minute] = value.split(':').map(Number);
  const target = new Date(now);
  target.setHours(hour, minute, 0, 0);
  if (target <= now) target.setDate(target.getDate() + 1);
  return target.getTime();
}

let queue = Promise.resolve();
function request(mode, value) {
  const result = queue.then(async () => {
    const deadline = mode === 'schedule' ? nextTime(value) : value;
    if (!Number.isSafeInteger(deadline)) throw new Error('Horário inválido.');
    const { stdout } = await run(shell, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'RemoteSigned',
      '-File', path.join(__dirname, 'task.ps1'), mode, String(deadline / 1000)], { windowsHide: true, timeout: 15000 });
    if (!/^\d+$/.test(stdout.trim())) throw new Error('Resposta inválida.');
    const actual = Number(stdout.trim()) * 1000;
    if (mode === 'schedule' && actual !== deadline) throw new Error('Agendamento não confirmado.');
    return actual;
  });
  queue = result.catch(() => {});
  return result;
}

module.exports = {
  id: 'power-schedule', nextTime, start: () => () => {},
  read: () => request('read', 0),
  actions: { schedule: time => request('schedule', time), cancel: deadline => request('cancel', deadline) },
};
