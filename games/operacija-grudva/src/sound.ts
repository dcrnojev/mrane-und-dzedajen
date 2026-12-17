/** Every sound is synthesised with Web Audio, so the game ships no audio files. */
export class Sound {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private siren: { oscillator: OscillatorNode; gain: GainNode } | null = null;
  muted = false;

  /** Browsers only allow audio after a user gesture; call this from one. */
  unlock(): void {
    if (!this.context) {
      this.context = new AudioContext();
      this.master = this.context.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.context.destination);
    }
    void this.context.resume();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.master && this.context) this.master.gain.setTargetAtTime(muted ? 0 : 0.5, this.context.currentTime, 0.02);
  }

  private tone(type: OscillatorType, from: number, to: number, start: number, length: number, volume: number): void {
    const { context, master } = this;
    if (!context || !master) return;
    const time = context.currentTime + start;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, time);
    oscillator.frequency.exponentialRampToValueAtTime(to, time + length);
    gain.gain.setValueAtTime(volume, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + length);
    oscillator.connect(gain).connect(master);
    oscillator.start(time);
    oscillator.stop(time + length + 0.02);
  }

  private noise(length: number, volume: number, filterHz: number, filterType: BiquadFilterType = "bandpass"): void {
    const { context, master } = this;
    if (!context || !master) return;
    const samples = Math.ceil(context.sampleRate * length);
    const buffer = context.createBuffer(1, samples, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let index = 0; index < samples; index++) data[index] = (Math.random() * 2 - 1) * (1 - index / samples) ** 2;
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = filterHz;
    const gain = context.createGain();
    gain.gain.value = volume;
    source.connect(filter).connect(gain).connect(master);
    source.start();
  }

  footstep(surface: "brine" | "gravel" | "soft", loudness: number): void {
    if (surface === "brine") this.noise(0.18, 0.12 + loudness * 0.2, 900, "lowpass");
    else if (surface === "gravel") this.noise(0.09, 0.08 + loudness * 0.2, 2600);
    else this.noise(0.05, 0.03 + loudness * 0.1, 700);
  }

  throwPebble(): void {
    this.noise(0.12, 0.08, 1800, "highpass");
  }

  pebbleLands(): void {
    this.tone("square", 1900, 1500, 0, 0.04, 0.05);
    this.tone("square", 1500, 1200, 0.07, 0.04, 0.035);
  }

  noticed(): void {
    this.tone("triangle", 520, 780, 0, 0.18, 0.12);
  }

  alarm(): void {
    this.tone("square", 440, 440, 0, 0.12, 0.1);
    this.tone("square", 880, 880, 0.12, 0.3, 0.1);
  }

  /** A low two-tone siren that runs while the alarm is on. */
  setSiren(on: boolean): void {
    const { context, master } = this;
    if (!context || !master) return;
    if (on && !this.siren) {
      const oscillator = context.createOscillator();
      oscillator.type = "sawtooth";
      oscillator.frequency.value = 330;
      const lfo = context.createOscillator();
      lfo.type = "square";
      lfo.frequency.value = 1.6;
      const depth = context.createGain();
      depth.gain.value = 70;
      lfo.connect(depth).connect(oscillator.frequency);
      const filter = context.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 1100;
      const gain = context.createGain();
      gain.gain.setValueAtTime(0, context.currentTime);
      gain.gain.linearRampToValueAtTime(0.045, context.currentTime + 0.3);
      oscillator.connect(filter).connect(gain).connect(master);
      oscillator.start();
      lfo.start();
      oscillator.addEventListener("ended", () => lfo.stop());
      this.siren = { oscillator, gain };
    } else if (!on && this.siren) {
      const { oscillator, gain } = this.siren;
      gain.gain.setTargetAtTime(0, context.currentTime, 0.15);
      oscillator.stop(context.currentTime + 0.8);
      this.siren = null;
    }
  }

  pickup(): void {
    [660, 880, 1320].forEach((frequency, index) => this.tone("square", frequency, frequency, index * 0.08, 0.12, 0.07));
  }

  door(): void {
    this.tone("triangle", 160, 70, 0, 0.35, 0.25);
    this.noise(0.2, 0.15, 400, "lowpass");
  }

  locked(): void {
    this.tone("square", 200, 180, 0, 0.08, 0.06);
    this.tone("square", 200, 180, 0.11, 0.08, 0.06);
  }

  caught(): void {
    [523, 392, 330, 196].forEach((frequency, index) => this.tone("square", frequency, frequency * 0.98, index * 0.16, 0.18, 0.08));
  }

  win(): void {
    [392, 523, 659, 784, 1047].forEach((frequency, index) => this.tone("square", frequency, frequency, index * 0.12, 0.2, 0.07));
    this.tone("triangle", 196, 196, 0, 0.9, 0.12);
  }
}
