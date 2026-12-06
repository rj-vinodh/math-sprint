class SoundEngine {
  private ctx: AudioContext | null = null;
  public enabled = true;

  private getContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => undefined);
    }
    return this.ctx;
  }

  playTone(freq: number, duration = 0.08, type: OscillatorType = 'sine', gainVal = 0.08, delay = 0) {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playCorrect(isFast: boolean) {
    if (isFast) {
      this.playTone(587.33, 0.08, 'triangle', 0.09, 0); // D5
      this.playTone(880, 0.14, 'triangle', 0.1, 0.06); // A5
    } else {
      this.playTone(523.25, 0.1, 'triangle', 0.08, 0); // C5
      this.playTone(659.25, 0.12, 'triangle', 0.08, 0.06); // E5
    }
  }

  playWrong() {
    this.playTone(220, 0.12, 'sawtooth', 0.05, 0);
    this.playTone(185, 0.18, 'sawtooth', 0.05, 0.09);
  }

  playTick() {
    this.playTone(720, 0.03, 'sine', 0.03, 0);
  }

  playFanfare() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.18, 'triangle', 0.09, idx * 0.08);
    });
  }
}

export const soundEngine = new SoundEngine();
