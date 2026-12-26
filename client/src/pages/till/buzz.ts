/** ق-520 — the sound of a code the store does not have: the cashier looks at the goods. */
let audio: AudioContext | null = null;

export function buzz() {
  try {
    audio ??= new AudioContext();
    void audio.resume().catch(() => undefined);
    const tone = audio.createOscillator();
    const volume = audio.createGain();
    tone.type = "square";
    tone.frequency.value = 220;
    volume.gain.value = 0.15;
    tone.connect(volume).connect(audio.destination);
    tone.start();
    tone.stop(audio.currentTime + 0.35);
  } catch {
    /* no sound on this device: the words are on the screen */
  }
}
