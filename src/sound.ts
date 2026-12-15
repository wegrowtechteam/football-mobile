import { Vibration } from 'react-native';

const B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function uint8ToBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const triplet = (b0 << 16) | (b1 << 8) | b2;
    out += B64_CHARS[(triplet >> 18) & 63];
    out += B64_CHARS[(triplet >> 12) & 63];
    out += i + 1 < bytes.length ? B64_CHARS[(triplet >> 6) & 63] : '=';
    out += i + 2 < bytes.length ? B64_CHARS[triplet & 63] : '=';
  }
  return out;
}

function buildWavDataUri(durationSec: number, sampleFn: (t: number, i: number) => number): string {
  const sampleRate = 11025;
  const numSamples = Math.floor(sampleRate * durationSec);
  const dataSize = numSamples * 2;
  const buffer = new Uint8Array(44 + dataSize);
  const view = new DataView(buffer.buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  for (let i = 0; i < numSamples; i++) {
    const s = Math.max(-1, Math.min(1, sampleFn(i / sampleRate, i)));
    view.setInt16(44 + i * 2, s * 32767, true);
  }

  return `data:audio/wav;base64,${uint8ToBase64(buffer)}`;
}

// Lazy-load expo-audio and expo-speech so missing native modules never crash the app
type ExpoAudioMod = typeof import('expo-audio');
type ExpoSpeechMod = typeof import('expo-speech');

function getAudioMod(): ExpoAudioMod | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-audio') as ExpoAudioMod;
  } catch {
    return null;
  }
}

function getSpeechMod(): ExpoSpeechMod | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-speech') as ExpoSpeechMod;
  } catch {
    return null;
  }
}

function createCrowdLoopUri(): string {
  // Warm 2-pole low-pass filtered stadium murmur + rhythmic supporter drum + chant swell (zero harsh static)
  let lp1 = 0;
  let lp2 = 0;
  const duration = 3.0;
  return buildWavDataUri(duration, (t) => {
    const raw = Math.random() * 2 - 1;
    lp1 = lp1 * 0.94 + raw * 0.06;
    lp2 = lp2 * 0.91 + lp1 * 0.09;

    const swell = 0.65 + 0.35 * Math.sin((2 * Math.PI * t) / duration);
    const murmur = lp2 * 2.8 * swell;

    // Stadium drum beat every 0.75s
    const beatT = t % 0.75;
    const drum = Math.sin(2 * Math.PI * 68 * beatT) * Math.exp(-beatT * 16) * 0.28;

    // Warm crowd chant hum
    const chantEnv = Math.max(0, Math.sin((2 * Math.PI * t) / 1.5));
    const chant =
      (Math.sin(2 * Math.PI * 146.8 * t) * 0.05 + Math.sin(2 * Math.PI * 220 * t) * 0.035) *
      chantEnv;

    // Smooth loop edge fade
    const edge = Math.min(1, t / 0.08, (duration - t) / 0.08);
    return (murmur + drum + chant) * edge * 0.85;
  });
}

function createGoalCheerUri(): string {
  // Filtered stadium roar + triumphant brass fanfare chord (no white-noise static)
  let lp1 = 0;
  let lp2 = 0;
  const duration = 2.1;
  return buildWavDataUri(duration, (t) => {
    const raw = Math.random() * 2 - 1;
    lp1 = lp1 * 0.88 + raw * 0.12;
    lp2 = lp2 * 0.85 + lp1 * 0.15;

    const env = Math.min(1, t / 0.12) * Math.exp(-t * 0.85);
    const roar = lp2 * 3.2 * env;

    // Stadium goal horn / brass chord (A3 + C#4 + E4 + A4)
    const hornEnv = Math.min(1, t / 0.06) * Math.exp(-t * 1.35);
    const horn =
      (Math.sin(2 * Math.PI * 220 * t) * 0.16 +
        Math.sin(2 * Math.PI * 277.18 * t) * 0.12 +
        Math.sin(2 * Math.PI * 329.63 * t) * 0.12 +
        Math.sin(2 * Math.PI * 440 * t) * 0.1) *
      hornEnv;

    return roar + horn;
  });
}

class MobileSoundEngine {
  private muted = false;
  private crowdPlayer: ReturnType<ExpoAudioMod['createAudioPlayer']> | null = null;
  private lastAnnounceAt = 0;

  private kickUri = buildWavDataUri(0.14, (t) => {
    const freq = 145 * Math.exp(-t * 18);
    return Math.sin(2 * Math.PI * freq * t) * Math.exp(-t * 20) * 0.85;
  });
  private whistleUri = buildWavDataUri(0.38, (t) => {
    const mod = Math.sin(2 * Math.PI * 36 * t) * 90;
    const env = Math.min(1, t * 25) * Math.exp(-t * 4);
    return Math.sin(2 * Math.PI * (2650 + mod) * t) * env * 0.45;
  });
  private goalUri = createGoalCheerUri();
  private crowdUri = createCrowdLoopUri();

  public setMuted(m: boolean) {
    this.muted = m;
    if (this.crowdPlayer) {
      try {
        this.crowdPlayer.volume = m ? 0 : 0.34;
      } catch {
        // ignore
      }
    }
    if (m) {
      this.stopAnnouncement();
    }
  }

  public startCrowd() {
    const mod = getAudioMod();
    if (!mod || this.crowdPlayer) return;
    try {
      mod.setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
      const player = mod.createAudioPlayer({ uri: this.crowdUri });
      player.loop = true;
      player.volume = this.muted ? 0 : 0.34;
      player.play();
      this.crowdPlayer = player;
    } catch {
      // ignore
    }
  }

  public boostCrowd(active: boolean) {
    if (!this.crowdPlayer || this.muted) return;
    try {
      this.crowdPlayer.volume = active ? 0.62 : 0.34;
    } catch {
      // ignore
    }
  }

  public stopCrowd() {
    this.stopAnnouncement();
    if (!this.crowdPlayer) return;
    try {
      this.crowdPlayer.pause();
      this.crowdPlayer.remove();
    } catch {
      // ignore
    }
    this.crowdPlayer = null;
  }

  private playOneShot(uri: string, volume = 0.7, cleanupMs = 2400) {
    if (this.muted) return;
    const mod = getAudioMod();
    if (!mod) return;
    try {
      const player = mod.createAudioPlayer({ uri });
      player.volume = volume;
      player.play();
      setTimeout(() => {
        try {
          player.remove();
        } catch {
          // ignore
        }
      }, cleanupMs);
    } catch {
      // ignore
    }
  }

  public playKick() {
    this.playOneShot(this.kickUri, 0.75, 500);
  }

  public playWhistle() {
    this.playOneShot(this.whistleUri, 0.65, 900);
  }

  public playGoalCheer() {
    if (!this.muted) {
      Vibration.vibrate([0, 120, 60, 200, 60, 160]);
    }
    this.boostCrowd(true);
    this.playOneShot(this.goalUri, 0.9, 2500);
    setTimeout(() => this.boostCrowd(false), 2600);
  }

  public announce(text: string, urgent = false) {
    if (this.muted) return;
    const now = Date.now();
    if (!urgent && now - this.lastAnnounceAt < 4500) return;
    this.lastAnnounceAt = now;

    const speech = getSpeechMod();
    if (!speech) return;
    try {
      if (urgent) {
        speech.stop();
      }
      speech.speak(text, {
        language: 'en-US',
        pitch: urgent ? 1.08 : 1.0,
        rate: urgent ? 1.06 : 1.02,
      });
    } catch {
      // ignore
    }
  }

  public stopAnnouncement() {
    const speech = getSpeechMod();
    if (!speech) return;
    try {
      speech.stop();
    } catch {
      // ignore
    }
  }
}

export const mobileSound = new MobileSoundEngine();
