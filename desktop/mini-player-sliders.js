function createElasticSlider(input, { stretch, preview, commit }) {
  const track = input.parentElement;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let pointerId;
  let previousPreview;

  const ratio = () => Number(input.value) / Number(input.max);
  function updateVisual() {
    track.style.setProperty('--fill', (ratio() * 100).toFixed(2) + '%');
  }
  function setValue(value) {
    input.value = Math.round(value * Number(input.max));
    updateVisual();
  }
  function setStretch(left, right) {
    track.style.setProperty('--left', left + 'px');
    track.style.setProperty('--right', right + 'px');
  }
  function move(event) {
    const { left, width } = input.getBoundingClientRect();
    if (!width) return;
    const offset = event.clientX - left;
    const damp = distance => reducedMotion.matches ? 0 : stretch * (1 - Math.exp(-distance / 30));
    setStretch(damp(Math.max(0, -offset)), damp(Math.max(0, offset - width)));
    setValue(Math.min(1, Math.max(0, offset / width)));
    const updated = ratio();
    if (previousPreview !== updated) {
      previousPreview = updated;
      preview(updated);
    }
  }
  function endDrag() {
    pointerId = undefined;
    track.removeAttribute('data-dragging');
    setStretch(0, 0);
  }
  function cancel() {
    if (pointerId === undefined) return;
    if (input.hasPointerCapture(pointerId)) input.releasePointerCapture(pointerId);
    endDrag();
  }

  input.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !event.isPrimary || input.disabled) return;
    event.preventDefault();
    input.focus({ preventScroll: true });
    pointerId = event.pointerId;
    previousPreview = undefined;
    input.setPointerCapture(pointerId);
    track.setAttribute('data-dragging', '');
    move(event);
  });
  input.addEventListener('pointermove', event => {
    if (event.pointerId === pointerId) move(event);
  });
  input.addEventListener('pointerup', event => {
    if (event.pointerId !== pointerId) return;
    move(event);
    endDrag();
    commit(ratio());
  });
  for (const type of ['pointercancel', 'lostpointercapture']) {
    input.addEventListener(type, event => {
      if (event.pointerId === pointerId) endDrag();
    });
  }
  input.addEventListener('input', () => {
    updateVisual();
    const value = ratio();
    preview(value);
    commit(value);
  });
  updateVisual();
  return {
    get dragging() { return pointerId !== undefined; },
    sync: value => { if (pointerId === undefined) setValue(value); },
    cancel,
  };
}
