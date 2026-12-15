'use strict';

const path = require('node:path');
const { promisify } = require('node:util');
const run = promisify(require('node:child_process').execFile);
const powershell = path.join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
const errors = {
  ADAPTER_NOT_FOUND: 'O adaptador mudou ou foi removido. Atualize a lista.',
  ADAPTER_FAILED: 'O Windows não conseguiu alterar esse adaptador.',
  SETUP_REQUIRED: 'Ative o controle de rede para esta conta antes de usar o botão.',
  TASK_FAILED: 'O Windows não conseguiu iniciar a tarefa de rede.',
  TASK_BUSY: 'Uma alteração de rede está em andamento. Aguarde e atualize o painel.',
  TASK_TIMEOUT: 'O Windows ainda não confirmou a operação. Atualize para consultar o estado.',
  STATE_TIMEOUT: 'O adaptador ainda não confirmou o novo estado. Atualize o painel.',
};

function script(name, args = [], timeout = 20000) {
  return run(powershell, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'RemoteSigned',
    '-File', path.join(__dirname, name), ...args], { windowsHide: true, timeout, encoding: 'utf8' });
}

let listedAdapters = [];

async function adapters(args = []) {
  try {
    const { stdout } = await script('adapters.ps1', args, args.length ? 75000 : 20000);
    const state = JSON.parse(stdout.trim());
    listedAdapters = state.adapters;
    return state;
  } catch (error) {
    const code = error.stderr?.trim();
    throw new Error(Object.hasOwn(errors, code) ? errors[code] :
      'Falha ao consultar a rede ou o Agendador de Tarefas do Windows.');
  }
}

let busy = false;
async function exclusive(action) {
  if (busy) throw new Error(errors.TASK_BUSY);
  busy = true;
  try { return await action(); } finally { busy = false; }
}

async function install() {
  const current = await adapters();
  if (current.setup === 'ready') return current;
  if (current.setup !== 'missing') throw new Error('A tarefa existente está indisponível para esta conta.');
  try {
    await script('setup.ps1', [], 0);
  } catch (error) {
    if (error.code === 1223) throw new Error('Instalação cancelada. Você pode tentar novamente.');
    if (error.code === 183) throw new Error('Já existe uma tarefa de rede com esse nome. Atualize o painel.');
    throw new Error('O Windows não concluiu a instalação. Confira a autorização de administrador.');
  }
  const state = await adapters();
  if (state.setup !== 'ready') throw new Error('O Windows não confirmou a instalação para esta conta.');
  return state;
}

function setEnabled(id, enabled) {
  if (typeof id !== 'string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id) || typeof enabled !== 'boolean') {
    throw new Error('Seleção de adaptador inválida.');
  }
  const adapter = listedAdapters.find(item => item.id === id);
  if (!adapter) throw new Error(errors.ADAPTER_NOT_FOUND);
  // Keep the displayed name literal, including spaces and non-ASCII characters.
  const name = Buffer.from(adapter.name, 'utf8').toString('base64');
  return exclusive(() => adapters(['-AdapterId', id, '-AdapterName64', name,
    '-Operation', enabled ? 'enable' : 'disable']));
}

module.exports = { id: 'network', read: () => adapters(),
  actions: { setEnabled, install: () => exclusive(install) }, start: () => () => {} };
