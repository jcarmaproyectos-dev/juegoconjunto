// Short original cues, synthesized locally after enabling sound.
const cues = {
  confirm: [[392,0,.14,'sine'],[523.25,.1,.2,'triangle']],
  gather: [[98,0,.08,'triangle'],[155,.09,.06,'triangle']],
  build: [[131,0,.08,'square'],[174,.11,.08,'triangle'],[262,.23,.15,'triangle']],
  strike: [[96,0,.09,'sawtooth'],[236,.04,.12,'triangle']],
  warning: [[220,0,.32,'triangle'],[196,.38,.28,'triangle'],[164,.72,.48,'triangle']],
  victory: [[261.63,0,.26,'triangle'],[329.63,.18,.26,'triangle'],[392,.35,.3,'triangle'],[523.25,.55,.49,'sine']],
  defeat: [[220,0,.33,'triangle'],[164.81,.27,.39,'triangle'],[130.81,.59,.56,'sine']]
};
let context;
let master;
let volume = 0;

export async function enableAudio() {
  const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!Audio) return false;
  try {
    if (!context) {
      context = new Audio();
      master = context.createGain();
      master.gain.value = volume * .2;
      master.connect(context.destination);
    }
    await context.resume();
    return context.state === 'running';
  } catch {
    return false;
  }
}

export function setVolume(value) {
  volume = Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
  if (master) master.gain.value = volume * .2;
}

export function playCue(name) {
  if (!volume || context?.state !== 'running' || !Object.hasOwn(cues, name)) return;
  const now = context.currentTime;
  for (const [frequency, delay, duration, wave] of cues[name]) {
    const start = now + delay;
    const oscillator = context.createOscillator(), envelope = context.createGain();
    oscillator.type = wave;
    oscillator.frequency.value = frequency;
    envelope.gain.setValueAtTime(.001, start);
    envelope.gain.exponentialRampToValueAtTime(.26, start + .018);
    envelope.gain.exponentialRampToValueAtTime(.001, start + duration);
    oscillator.connect(envelope);
    envelope.connect(master);
    oscillator.start(start);
    oscillator.stop(start + duration);
    oscillator.onended = () => {
      oscillator.disconnect();
      envelope.disconnect();
    };
  }
}
