export class HUDManager {
  constructor() {
    this.elements = {
      loader: document.getElementById('loading-screen'), progress: document.getElementById('loader-progress'), loaderLabel: document.getElementById('loader-label'),
      status: document.getElementById('scene-status'), welcome: document.getElementById('welcome-card'),
      prompt: document.getElementById('interaction-prompt'), crosshair: document.getElementById('crosshair'),
      editor: document.getElementById('note-editor'), form: document.getElementById('note-form'), message: document.getElementById('note-message'),
      style: document.getElementById('paper-style'), ink: document.getElementById('ink-color'), font: document.getElementById('paper-font'),
      read: document.getElementById('read-note'), readMessage: document.getElementById('read-message'), readDate: document.getElementById('read-date'),
      timeSlider: document.getElementById('time-slider'), timeLabel: document.getElementById('time-label'), autoButton: document.getElementById('auto-cycle'), autoLabel: document.getElementById('auto-label'),
      lightsButton: document.getElementById('lights-toggle'), lightsLabel: document.getElementById('lights-label'),
      placement: document.getElementById('placement-hint'), placementText: document.querySelector('#placement-hint span'), toast: document.getElementById('toast'),
      help: document.getElementById('help-modal'), reference: document.getElementById('reference-modal')
    };
    this.callbacks = {};
    this.lightsOn = true;
    this.auto = true;
    this.toastTimer = 0;
    this.bind();
  }

  bind() {
    document.getElementById('enter-experience').addEventListener('click', () => {
      this.elements.welcome.classList.add('is-hidden');
      this.callbacks.onStart?.();
    });
    document.getElementById('write-note').addEventListener('click', () => this.openEditor());
    document.getElementById('caption-note').addEventListener('click', () => this.openEditor());
    document.getElementById('touch-paper').addEventListener('click', () => this.openEditor());
    document.getElementById('help-button').addEventListener('click', () => this.open(this.elements.help));
    document.getElementById('reference-button').addEventListener('click', () => this.open(this.elements.reference));
    document.getElementById('cancel-placement').addEventListener('click', () => this.callbacks.onCancelPlacement?.());
    this.elements.form.addEventListener('submit', (event) => {
      event.preventDefault();
      const message = this.elements.message.value.trim();
      if (!message) { this.elements.message.focus(); return; }
      this.close(this.elements.editor);
      this.callbacks.onCreateNote?.({ message, style: this.elements.style.value, ink: this.elements.ink.value, font: this.elements.font.value });
      this.elements.form.reset();
    });
    this.elements.timeSlider.addEventListener('input', () => {
      this.setAuto(false);
      this.callbacks.onTime?.(Number(this.elements.timeSlider.value));
      this.markPreset(Number(this.elements.timeSlider.value));
    });
    this.elements.autoButton.addEventListener('click', () => {
      const enabled = !this.auto;
      this.setAuto(enabled);
      this.callbacks.onAuto?.(enabled);
    });
    document.querySelectorAll('.preset-button').forEach((button) => button.addEventListener('click', () => {
      const hour = Number(button.dataset.time);
      this.setAuto(false); this.callbacks.onTime?.(hour); this.setDisplayedTime(hour); this.markPreset(hour);
    }));
    this.elements.lightsButton.addEventListener('click', () => this.toggleLights());
    document.querySelectorAll('[data-close]').forEach((button) => button.addEventListener('click', () => this.closeById(button.dataset.close)));
    for (const dialog of document.querySelectorAll('dialog.modal')) {
      dialog.addEventListener('click', (event) => { if (event.target === dialog) this.close(dialog); });
      dialog.addEventListener('close', () => this.callbacks.onModalState?.(false));
    }
    window.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && this.isModalOpen()) {
        const open = [...document.querySelectorAll('dialog[open]')].at(-1);
        if (open) this.close(open);
      }
    });
  }

  setCallbacks(callbacks) { this.callbacks = callbacks; }
  isModalOpen() { return Boolean(document.querySelector('dialog[open]')); }
  open(dialog) { if (!dialog.open) { dialog.showModal(); this.callbacks.onModalState?.(true); } }
  close(dialog) { if (dialog?.open) dialog.close(); }
  closeById(id) { this.close(document.getElementById(id)); }
  openEditor() { this.open(this.elements.editor); this.elements.message.focus({ preventScroll: true }); }

  setProgress(percent, label = 'Préparation de votre visite…') {
    this.elements.progress.style.width = `${Math.max(0, Math.min(100, percent))}%`;
    this.elements.loaderLabel.textContent = label;
  }
  finishLoading() {
    this.setProgress(100, 'Votre café est prêt.');
    window.setTimeout(() => this.elements.loader.classList.add('is-done'), 280);
  }
  setReady() {
    this.elements.status.textContent = 'La visite est prête';
    this.finishLoading();
  }
  setPointerState(locked, touch, active = true) {
    if (touch) { this.elements.status.textContent = 'Visite tactile'; return; }
    this.elements.status.textContent = locked ? 'Visite libre' : (active ? 'Cliquez pour reprendre la visite' : 'Scène 3D prête');
  }
  setTarget(target, placing = false) {
    const interaction = target?.userData?.interaction;
    const note = target?.userData?.note;
    const active = Boolean(interaction || note || placing);
    this.elements.crosshair.classList.toggle('is-target', active);
    if (placing) this.setPlacementStatus(true, this.placementText.textContent);
    let text = '';
    if (note) text = '<kbd>E</kbd> Lire ce mot';
    else if (interaction) text = `<kbd>${interaction.key || 'E'}</kbd> ${interaction.label || 'Interagir'}`;
    else if (placing) text = this.currentPlacementText || 'Visez une surface puis cliquez pour coller.';
    this.elements.prompt.innerHTML = text;
    this.elements.prompt.classList.toggle('visible', Boolean(text) && !placing);
  }
  setPlacementStatus(isVisible, text = '') {
    this.elements.placement.classList.toggle('is-visible', isVisible);
    this.elements.prompt.classList.remove('visible');
    this.currentPlacementText = text || 'Visez une surface puis cliquez pour coller.';
    this.elements.placementText.textContent = this.currentPlacementText;
  }
  setAuto(enabled) {
    this.auto = enabled;
    this.elements.autoButton.setAttribute('aria-pressed', String(enabled));
    this.elements.autoLabel.textContent = enabled ? 'Auto' : 'Manuel';
  }
  setDisplayedTime(hour) {
    const normalized = ((hour % 24) + 24) % 24;
    this.elements.timeSlider.value = String(normalized);
    const h = Math.floor(normalized), m = Math.floor((normalized - h) * 60);
    this.elements.timeLabel.textContent = `${String(h).padStart(2, '0')} h ${String(m).padStart(2, '0')}`;
  }
  markPreset(hour) {
    const buttons = [...document.querySelectorAll('.preset-button')];
    const distance = (button) => { const delta = Math.abs(Number(button.dataset.time) - hour); return Math.min(delta, 24 - delta); };
    const closest = buttons.reduce((best, button) => distance(button) < distance(best) ? button : best, buttons[0]);
    buttons.forEach((button) => button.classList.toggle('is-active', button === closest));
  }
  toggleLights() {
    this.lightsOn = !this.lightsOn;
    this.elements.lightsButton.setAttribute('aria-pressed', String(this.lightsOn));
    this.elements.lightsLabel.textContent = this.lightsOn ? 'Allumées' : 'Éteintes';
    this.callbacks.onLights?.(this.lightsOn);
    this.callbacks.onSound?.('switch');
    return this.lightsOn;
  }
  setLights(enabled, { silent = true } = {}) {
    this.lightsOn = enabled;
    this.elements.lightsButton.setAttribute('aria-pressed', String(enabled));
    this.elements.lightsLabel.textContent = enabled ? 'Allumées' : 'Éteintes';
    if (!silent) this.callbacks.onLights?.(enabled);
  }
  showRead(note) {
    this.elements.readMessage.textContent = note.message;
    const date = note.createdAt ? new Date(note.createdAt) : null;
    this.elements.readDate.textContent = date && !Number.isNaN(date.valueOf()) ? `Laissé le ${date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}` : 'Un mot laissé dans le café';
    this.open(this.elements.read);
  }
  showToast(message, duration = 2600) {
    clearTimeout(this.toastTimer);
    this.elements.toast.textContent = message;
    this.elements.toast.classList.add('is-visible');
    this.toastTimer = window.setTimeout(() => this.elements.toast.classList.remove('is-visible'), duration);
  }
  setPlacementActive(active, text) {
    this.setPlacementStatus(active, text || 'Visez une surface puis cliquez pour coller.');
    document.getElementById('write-note').classList.toggle('is-placing', active);
  }
}
