'use strict';
const path = require('node:path');
const { promisify } = require('node:util');
const run = promisify(require('node:child_process').execFile);
const system = path.join(process.env.SystemRoot, 'System32');
const powershell = path.join(system, 'WindowsPowerShell', 'v1.0', 'powershell.exe');

async function adapters(id, enabled) {
  const args = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'RemoteSigned', '-File', path.join(__dirname, 'adapters.ps1')];
  if (id !== undefined) {
    if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id) || typeof enabled !== 'boolean') {
      throw new Error('Seleção de adaptador inválida.');
    }
    args.push('-AdapterId', id, '-Operation', enabled ? 'enable' : 'disable');
  }
  try {
    const { stdout } = await run(powershell, args, { windowsHide: true, timeout: 20000, encoding: 'utf8' });
    return JSON.parse(stdout.trim().replace(/^\uFEFF/, ''));
  } catch (error) {
    if (error.stderr?.includes('ADAPTER_NOT_FOUND')) throw new Error('Esse adaptador já não está disponível.');
    if (/acesso negado|access is denied|access denied|0x80070005|privil[eé]gio/i.test(error.stderr ?? '')) {
      throw new Error('O Windows negou a operação. Abra o NEXUS como administrador para alterar o adaptador.');
    }
    throw new Error(id ? 'Falha ao alterar a rede. Confira o adaptador e a permissão de administrador.' : 'Falha ao consultar os adaptadores no Windows.');
  }
}
module.exports = { id: 'network', read: () => adapters(), actions: { setEnabled: adapters }, start: () => () => {} };
