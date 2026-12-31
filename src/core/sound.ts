import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';

class FlightAudio {
  private ctx: AudioContext | null = null;
  public muted = true; // Airplane-friendly default: muted until unmuted

  private getCtx(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AC = window.AudioContext || (window as any).webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx?.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  beep(freq = 520, duration = 0.08, type: OscillatorType = 'sine', gainVal = 0.08) {
    const ctx = this.getCtx();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(gainVal, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  }

  tap() {
    this.beep(580, 0.05, 'triangle', 0.05);
    this.haptic('light');
  }

  hit() {
    this.beep(190, 0.18, 'sawtooth', 0.09);
    this.haptic('heavy');
  }

  miss() {
    this.beep(310, 0.11, 'sine', 0.05);
    this.haptic('light');
  }

  win() {
    this.beep(523, 0.1, 'triangle', 0.08);
    setTimeout(() => this.beep(659, 0.1, 'triangle', 0.08), 110);
    setTimeout(() => this.beep(784, 0.22, 'triangle', 0.1), 220);
    this.haptic('medium');
  }

  haptic(style: 'light' | 'medium' | 'heavy') {
    if (Capacitor.isNativePlatform()) {
      const map = {
        light: ImpactStyle.Light,
        medium: ImpactStyle.Medium,
        heavy: ImpactStyle.Heavy
      };
      Haptics.impact({ style: map[style] }).catch(() => {});
    } else if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate(style === 'heavy' ? 40 : style === 'medium' ? 22 : 10);
    }
  }
}

export const audio = new FlightAudio();
