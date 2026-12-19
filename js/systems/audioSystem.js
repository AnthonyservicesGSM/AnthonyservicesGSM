/** Soft Web Audio cues. Audio is created only after a user gesture, as browsers require. */
export class AudioSystem {
  constructor() {
    this.context = null;
    this.master = null;
    this.ambience = null;
    this.nightGain = null;
    this.lastStep = 0;
    this.nextBird = 0;
    this.lastAmbienceHour = -1;
  }

  async unlock() {
    if (!this.context) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;
      this.context = new AudioContextClass();
      this.master = this.context.createGain(); this.master.gain.value = .36; this.master.connect(this.context.destination);
      this.ambience = this.context.createGain(); this.ambience.gain.value = .0; this.ambience.connect(this.master);
      const hum = this.context.createOscillator(); const humGain = this.context.createGain();
      hum.type = 'sine'; hum.frequency.value = 68; humGain.gain.value = .025; hum.connect(humGain); humGain.connect(this.ambience); hum.start();
      this.nightGain = this.context.createGain(); this.nightGain.gain.value = 0; this.nightGain.connect(this.master);
      const insect = this.context.createOscillator(); const tremolo = this.context.createOscillator(); const tremoloGain = this.context.createGain();
      insect.type = 'sine'; insect.frequency.value = 2100; tremolo.type = 'sine'; tremolo.frequency.value = 6.5; tremoloGain.gain.value = 9;
      tremolo.connect(tremoloGain); tremoloGain.connect(insect.frequency); insect.connect(this.nightGain); insect.start(); tremolo.start();
    }
    if (this.context.state === 'suspended') await this.context.resume();
    this.ambience.gain.setTargetAtTime(.23, this.context.currentTime, .55);
  }

  envelope({ frequency = 180, type = 'sine', duration = .12, volume = .1, endFrequency = frequency, filter = null } = {}) {
    if (!this.context || this.context.state !== 'running') return;
    const now = this.context.currentTime;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = type; oscillator.frequency.setValueAtTime(frequency, now);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, endFrequency), now + duration);
    gain.gain.setValueAtTime(.0001, now); gain.gain.exponentialRampToValueAtTime(Math.max(.0002, volume), now + .012); gain.gain.exponentialRampToValueAtTime(.0001, now + duration);
    let output = oscillator;
    if (filter) { const lowpass = this.context.createBiquadFilter(); lowpass.type = filter; lowpass.frequency.value = 900; oscillator.connect(lowpass); output = lowpass; }
    output.connect(gain); gain.connect(this.master); oscillator.start(now); oscillator.stop(now + duration + .025);
  }

  playFootstep() {
    const now = performance.now();
    if (now - this.lastStep < 310) return;
    this.lastStep = now;
    this.envelope({ frequency: 125 + Math.random() * 45, endFrequency: 58, type: 'triangle', duration: .095, volume: .036, filter: 'lowpass' });
  }

  playDoor(open = true) {
    this.envelope({ frequency: open ? 110 : 150, endFrequency: open ? 68 : 82, type: 'triangle', duration: .28, volume: .08, filter: 'lowpass' });
    this.envelope({ frequency: 720, endFrequency: 460, type: 'sine', duration: .12, volume: .018 });
  }

  playPaper() {
    this.envelope({ frequency: 680, endFrequency: 240, type: 'triangle', duration: .16, volume: .035, filter: 'highpass' });
    this.envelope({ frequency: 1030, endFrequency: 740, type: 'sine', duration: .08, volume: .016 });
  }

  playChime() { this.envelope({ frequency: 630, endFrequency: 730, type: 'sine', duration: .28, volume: .028 }); }

  setAmbience(hour) {
    if (!this.context || !this.nightGain) return;
    const day = Math.max(0, Math.sin(((hour - 6) / 24) * Math.PI * 2));
    const now = this.context.currentTime;
    if (this.lastAmbienceHour < 0 || Math.abs(hour - this.lastAmbienceHour) > .08) {
      this.nightGain.gain.setTargetAtTime((1 - day) * .018, now, .8);
      this.lastAmbienceHour = hour;
    }
    if (day > .35 && now > this.nextBird && this.context.state === 'running') {
      this.nextBird = now + 13 + Math.random() * 18;
      const frequency = 1250 + Math.random() * 950;
      this.envelope({ frequency, endFrequency: frequency * (Math.random() > .5 ? 1.22 : .78), type: 'sine', duration: .22, volume: .009 });
    }
  }

  dispose() { this.context?.close(); this.context = null; }
}
