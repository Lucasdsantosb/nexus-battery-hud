'use strict';

function configureQuickControls() {
  const get = (id) => document.getElementById(id);
  const pane = get('quick');
  const toggle = get('quick-button');
  const feedback = get('quick-feedback');
  let busy = false;

  function describeError(error) {
    return error.message.split('Error: ').at(-1);
  }
  async function run(action) {
    if (busy) return;
    busy = true;
    pane.inert = true;
    pane.setAttribute('aria-busy', 'true');
    feedback.textContent = 'Consultando o Windows…';
    try {
      await action();
      feedback.textContent = '';
    } catch (error) {
      feedback.textContent = describeError(error);
    } finally {
      busy = false;
      pane.inert = false;
      pane.removeAttribute('aria-busy');
    }
  }
  function button(label, click) {
    const element = document.createElement('button');
    element.textContent = label;
    element.type = 'button';
    element.addEventListener('click', () => run(click));
    return element;
  }
  function renderNetwork({ adapters, setup }) {
    get('network-setup').hidden = setup !== 'missing';
    get('network-status').textContent = {
      missing: 'Autorize a instalação uma vez para usar os botões de rede.',
      ready: 'Controle sem ADM ativo',
      unavailable: 'A tarefa de rede está indisponível para esta conta.',
    }[setup];
    const list = get('network-list');
    list.replaceChildren();
    if (!adapters.length) list.textContent = 'Nenhum adaptador físico disponível.';
    for (const adapter of adapters) {
      const row = document.createElement('div');
      row.className = 'quick-row';
      const info = document.createElement('div');
      info.textContent = adapter.name;
      const state = document.createElement('small');
      state.textContent = adapter.enabled ? (adapter.connected ? 'Ativo · conectado' : 'Ativo · sem conexão') : 'Desativado';
      info.append(state);
      const control = button(adapter.enabled ? 'Desativar' : 'Ativar', async () => {
        const previous = state.textContent;
        state.textContent = adapter.enabled ? 'Desativando…' : 'Ativando…';
        feedback.textContent = '';
        try {
          renderNetwork(await window.nexus.setAdapter(adapter.id, !adapter.enabled));
        } catch (error) {
          state.textContent = previous;
          await window.nexus.network().then(renderNetwork).catch(() => {});
          throw error;
        }
      });
      control.setAttribute('aria-label', control.textContent + ' ' + adapter.name);
      control.disabled = setup !== 'ready';
      row.append(info, control);
      list.append(row);
    }
  }
  function renderCaffeine(active) {
    const control = get('caffeine');
    control.disabled = false;
    control.textContent = active ? 'Ligado' : 'Desligado';
    control.setAttribute('aria-checked', String(active));
  }
  function renderSystem(state) {
    renderCaffeine(state.caffeine);
    const list = get('plan-list');
    list.replaceChildren();
    for (const plan of state.plans) {
      const control = button(plan.label, async () => renderSystem(await window.nexus.setPlan(plan.id)));
      control.disabled = !plan.available;
      control.title = plan.available ? plan.label : 'Plano indisponível no Windows';
      control.setAttribute('aria-pressed', String(plan.active));
      list.append(control);
    }
  }
  async function refresh() {
    const results = await Promise.allSettled([
      window.nexus.network().then(renderNetwork),
      window.nexus.system().then(renderSystem),
    ]);
    if (results[0].status === 'rejected') {
      get('network-list').textContent = 'Rede indisponível.';
      get('network-status').textContent = '';
      get('network-setup').hidden = true;
    }
    if (results[1].status === 'rejected') get('plan-list').textContent = 'Planos indisponíveis.';
    const failure = results.find(result => result.status === 'rejected');
    if (failure) throw failure.reason;
  }

  get('refresh-quick').addEventListener('click', () => run(refresh));
  get('network-setup').addEventListener('click', () => run(async () => {
    feedback.textContent = 'Aguardando a autorização do Windows…';
    renderNetwork(await window.nexus.installNetwork());
  }));
  get('caffeine').addEventListener('click', () => run(async () => {
    const enable = get('caffeine').getAttribute('aria-checked') !== 'true';
    renderCaffeine(await window.nexus.caffeine(enable));
  }));
  toggle.addEventListener('click', () => {
    pane.hidden = !pane.hidden;
    toggle.setAttribute('aria-expanded', String(!pane.hidden));
    get('settings').hidden = true;
    get('settings-button').setAttribute('aria-expanded', 'false');
    document.body.classList.toggle('subview', !pane.hidden);
    if (!pane.hidden) void run(refresh);
  });
}
