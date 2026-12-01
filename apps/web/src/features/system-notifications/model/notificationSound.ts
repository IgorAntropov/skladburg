const TONE_DURATION_SECONDS = 0.095;
const TONE_GAIN = 0.06;
const TONE_FREQUENCIES = [660, 880];

let context: AudioContext | undefined;
let buffer: AudioBuffer | undefined;

export const canUseNotificationSound = (): boolean => {
  return globalThis.isSecureContext && typeof AudioContext !== 'undefined' && 'serviceWorker' in navigator;
};

export const armNotificationSound = (event: Event): void => {
  if (!event.isTrusted || !canUseNotificationSound() || context?.state === 'running') {
    return;
  }

  try {
    if (context === undefined || context.state === 'closed') {
      context = new AudioContext();
      buffer = undefined;
    }

    void context.resume().catch(() => undefined);
  }
  catch {
    return;
  }
};

export const isNotificationSoundReady = (): boolean => context?.state === 'running';

const createSoundBuffer = (audio: AudioContext): AudioBuffer => {
  const { sampleRate } = audio;
  const toneLength = Math.floor(TONE_DURATION_SECONDS * sampleRate);
  const result = audio.createBuffer(1, toneLength * TONE_FREQUENCIES.length, sampleRate);
  const samples = result.getChannelData(0);

  for (const [tone, frequency] of TONE_FREQUENCIES.entries()) {
    for (let frame = 0; frame < toneLength; frame++) {
      const envelope = Math.sin(Math.PI * frame / (toneLength - 1)) ** 2;
      const wave = Math.sin(2 * Math.PI * frequency * frame / sampleRate);
      samples[tone * toneLength + frame] = TONE_GAIN * envelope * wave;
    }
  }

  return result;
};

export const playNotificationSound = (): boolean => {
  if (context?.state !== 'running') {
    return false;
  }

  try {
    buffer ??= createSoundBuffer(context);
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.onended = () => {
      source.disconnect();
    };
    source.connect(context.destination);
    source.start();
    return true;
  }
  catch {
    return false;
  }
};
