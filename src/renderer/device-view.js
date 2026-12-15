'use strict';

const photoSelections = new WeakMap();
const canTilt = matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');

const batteryPalette = [[0,255,40,69],[24,255,76,93],[25,255,192,54],[50,255,221,94],[51,93,236,177],[100,54,229,142]];

function batteryColor(percent) {
  if (!Number.isFinite(percent)) return '#807980';
  const value = Math.max(0, Math.min(100, percent));
  const end = batteryPalette.findIndex((point, index) => index > 0 && value <= point[0]);
  const a = batteryPalette[end - 1], b = batteryPalette[end];
  const ratio = (value - a[0]) / (b[0] - a[0]);
  return 'rgb(' + a.slice(1).map((channel, i) => Math.round(channel + (b[i+1] - channel) * ratio)).join(',') + ')';
}

function showBattery(element, percent) {
  element.style.setProperty('--charge-color', batteryColor(percent));
  element.dataset.empty = String(percent === null);
  element.style.setProperty('--value', Math.max(0.01, percent ?? 0));
  element.style.setProperty('--fill', `${percent ?? 0}%`);
  element.querySelector('.reading').textContent = percent === null ? '—' : `${percent}%`;
}

function showPhoto(img, photos, name) {
  const initial = [...(name || '?').trim()][0]?.toLocaleUpperCase() || '?';
  const files = photos ?? [];
  const selection = JSON.stringify([files, initial]);
  if (photoSelections.get(img) === selection) return;
  photoSelections.set(img, selection);
  let badge = img.nextElementSibling;
  if (!badge?.classList.contains('photo-initial')) {
    badge = document.createElement('span');
    badge.className = 'photo-initial';
    badge.setAttribute('aria-hidden', 'true');
    img.after(badge);
  }
  badge.textContent = initial;
  badge.hidden = false;
  img.hidden = true;
  let index = 0;
  img.onload = () => { img.hidden = false; badge.hidden = true; };
  img.onerror = next;
  next();
  function next() {
    if (index >= files.length) {
      img.onload = img.onerror = null;
      img.removeAttribute('src');
      img.hidden = true;
      badge.hidden = false;
      return;
    }
    const file = files[index++];
    img.src = file.startsWith('file:///') ? file : '../../assets/devices/' + file.split('/').map((part) => encodeURI(part)).join('/');
    img.classList.toggle('dual', file === 'dualsense.png');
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
