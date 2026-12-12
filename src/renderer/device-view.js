'use strict';

const photoSelections = new WeakMap();
const canTilt = matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');

function showBattery(element, percent) {
  element.dataset.charge = percent === null ? 'unknown' : percent > 50 ? 'high' : percent >= 25 ? 'medium' : 'low';
  element.dataset.empty = String(percent === null);
  element.style.setProperty('--value', Math.max(0.01, percent ?? 0));
  element.style.setProperty('--fill', `${percent ?? 0}%`);
  element.querySelector('.reading').textContent = percent === null ? '—' : `${percent}%`;
}

function showPhoto(img, photos) {
  const files = [...new Set([...(photos ?? []), 'default.svg'])];
  const selection = files.join('|');
  if (photoSelections.get(img) === selection) return;
  photoSelections.set(img, selection);
  let index = 0;
  img.hidden = true;
  img.onload = () => { img.hidden = false; };
  img.onerror = next;
  next();
  function next() {
    if (index >= files.length) {
      img.hidden = true;
      return;
    }
    const file = files[index++];
    img.classList.toggle('device-placeholder', file === 'default.svg');
    img.src = `../../assets/devices/${encodeURIComponent(file)}`;
  }
}

function attachTilt(card) {
  let frame;
  let pointer;
  card.addEventListener('pointermove', (event) => {
    if (!canTilt.matches || event.pointerType !== 'mouse') return;
    pointer = { x: event.clientX, y: event.clientY };
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = null;
      const rect = card.getBoundingClientRect();
      const x = Math.max(-.5, Math.min(.5, (pointer.x - rect.left) / rect.width - .5));
      const y = Math.max(-.5, Math.min(.5, (pointer.y - rect.top) / rect.height - .5));
      card.style.setProperty('--tilt-x', `${(-y * 4).toFixed(2)}deg`);
      card.style.setProperty('--tilt-y', `${(x * 4).toFixed(2)}deg`);
    });
  });
  card.addEventListener('pointerleave', () => {
    cancelAnimationFrame(frame);
    frame = null;
    card.style.removeProperty('--tilt-x');
    card.style.removeProperty('--tilt-y');
  });
}
