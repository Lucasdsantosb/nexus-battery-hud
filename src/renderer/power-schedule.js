'use strict';
(() => {
  const element = id => document.getElementById(id);
  const button = element('schedule-button');
  const input = element('target');
  const status = element('schedule-status');
  const error = element('schedule-error');
  const pad = value => String(value).padStart(2, '0');
  let deadline = 0;
  let busy = false;
  let known = false;

  function draw() {
    if (deadline && deadline <= Date.now() && !busy) deadline = 0;
    const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    const date = new Date(deadline);
    const active = seconds > 0;
    if (active) input.value = pad(date.getHours()) + ':' + pad(date.getMinutes());
    input.disabled = busy || active || !known;
    button.disabled = busy;
    button.textContent = !known ? 'Consultar agendamento' : active ? 'Cancelar agendamento' : 'Agendar desligamento';
    status.textContent = !known ? 'Verificando' : !active ? 'Inativo' :
      date.toDateString() === new Date().toDateString() ? '● Hoje' : '● Amanhã';
    element('remaining').textContent = active
      ? [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map(pad).join(':')
      : '--:--:--';
    status.closest('section').classList.toggle('urgent', active && seconds <= 300);
  }

  let reading = false;
  let generation = 0;
  async function update(change = false) {
    if (busy || (!change && reading)) return;
    const token = ++generation;
    if (change) busy = true;
    else reading = true;
    draw();
    try {
      const result = !change || !known ? await window.nexus.deadline()
        : deadline > Date.now() ? await window.nexus.cancel(deadline) : await window.nexus.schedule(input.value);
      if (token !== generation) return;
      deadline = result;
      known = true;
      error.textContent = '';
    } catch {
      if (token !== generation) return;
      error.textContent = 'O Windows não confirmou o estado. Consulte o agendamento novamente.';
      known = false;
    } finally {
      if (change) busy = false;
      else reading = false;
      draw();
    }
  }
  button.onclick = () => {
    if (deadline && deadline <= Date.now()) { deadline = 0; update(); return; }
    if (!known || input.disabled || input.reportValidity()) update(true);
  };
  window.addEventListener('focus', () => update());
  setInterval(draw, 500);
  setInterval(() => { if (!document.hidden) update(); }, 60000);
  update();
})();
