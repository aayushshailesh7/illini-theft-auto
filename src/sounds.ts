/**
 * The game's sounds, made in the browser rather than played from recordings: a police siren
 * that wails up and down, louder as police cars come closer, the thump of a crash, a car's
 * horn, and a helicopter's rotor and engine.
 */

/** The siren sweeps between these pitches, up and down, every few seconds, as a US wail does. */
const SIREN_LOW_HZ = 620;
const SIREN_HIGH_HZ = 1350;
const SIREN_SWEEP_HZ = 0.22;
const SIREN_LOUDEST = 0.12;
const IMPACT_LOUDEST = 0.5;
/** The rotor's beat at flying speed, in blade passes a second, and how loud it gets. */
const ROTOR_BEAT_HZ = 15;
const ROTOR_LOUDEST = 0.35;
const TURBINE_LOUDEST = 0.035;
/** A car horn is two notes a little apart, sounded together. */
const HORN_NOTES_HZ = [392, 494];
const HORN_LOUDEST = 0.14;

export interface Sounds {
  /**
   * Gets sound going. Browsers only allow sound after the player has clicked or pressed a
   * key, so this is called from those.
   */
  wake(): void;
  setEnabled(isEnabled: boolean): void;
  /** How loud the siren is, from 0 (silent) to 1. */
  setSiren(loudness: number): void;
  /** The thump and crunch of a crash, from 0 (a nudge) to 1 (a big one). */
  impact(strength: number): void;
  /** Sounds the car's horn, or stops it. */
  setHorn(isSounding: boolean): void;
  /**
   * A helicopter's sound: `spin` how fast its rotor turns, from 0 to 1, and `power` how hard
   * its engine works, from 0 (hovering) to 1 (climbing hard), which deepens and quickens it.
   */
  setRotor(spin: number, power: number): void;
}

export function createSounds(): Sounds {
  let context: AudioContext | null = null;
  let sirenGain: GainNode | null = null;
  let isEnabled = true;
  let sirenLoudness = 0;
  let rotor: {
    beat: OscillatorNode;
    whine: OscillatorNode;
    gain: GainNode;
    whineGain: GainNode;
  } | null = null;
  let rotorSpin = 0;
  let rotorPower = 0;
  let hornGain: GainNode | null = null;
  let isHornSounding = false;

  /** The horn's notes, which run silently from the first honk on, ready for the next. */
  function startHorn(audio: AudioContext): GainNode {
    const gain = audio.createGain();
    gain.gain.value = 0;
    const soften = audio.createBiquadFilter();
    soften.type = "lowpass";
    soften.frequency.value = 1800;
    soften.connect(gain).connect(audio.destination);
    for (const note of HORN_NOTES_HZ) {
      const tone = audio.createOscillator();
      tone.type = "sawtooth";
      tone.frequency.value = note;
      tone.connect(soften);
      tone.start();
    }
    return gain;
  }

  function applyHorn(): void {
    if (!context || (!hornGain && !isHornSounding)) {
      return;
    }
    hornGain ??= startHorn(context);
    const target = isEnabled && isHornSounding ? HORN_LOUDEST : 0;
    // Eased a very little, so it starts and stops without a click.
    hornGain.gain.setTargetAtTime(target, context.currentTime, 0.012);
  }

  /**
   * The rotor: noise, low and muffled, chopped into a beat by each blade going over (a slow
   * wave turning it up and down), and the turbine's whine above it.
   */
  function startRotor(audio: AudioContext): NonNullable<typeof rotor> {
    const noise = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
    const samples = noise.getChannelData(0);
    for (let index = 0; index < samples.length; index += 1) {
      samples[index] = Math.random() * 2 - 1;
    }
    const source = audio.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    const low = audio.createBiquadFilter();
    low.type = "lowpass";
    low.frequency.value = 260;
    const chop = audio.createGain();
    chop.gain.value = 0.5;
    const beat = audio.createOscillator();
    beat.type = "sine";
    beat.frequency.value = ROTOR_BEAT_HZ;
    const beatDepth = audio.createGain();
    beatDepth.gain.value = 0.5;
    beat.connect(beatDepth).connect(chop.gain);
    const gain = audio.createGain();
    gain.gain.value = 0;
    source.connect(low).connect(chop).connect(gain).connect(audio.destination);
    const whine = audio.createOscillator();
    whine.type = "sawtooth";
    whine.frequency.value = 300;
    const whineSoften = audio.createBiquadFilter();
    whineSoften.type = "lowpass";
    whineSoften.frequency.value = 1800;
    const whineGain = audio.createGain();
    whineGain.gain.value = 0;
    whine.connect(whineSoften).connect(whineGain).connect(audio.destination);
    source.start();
    beat.start();
    whine.start();
    return { beat, whine, gain, whineGain };
  }

  function applyRotor(): void {
    if (!context) {
      return;
    }
    if (!rotor && rotorSpin > 0.01) {
      rotor = startRotor(context);
    }
    if (!rotor) {
      return;
    }
    const now = context.currentTime;
    const loud = isEnabled ? rotorSpin * (0.6 + 0.4 * rotorPower) : 0;
    rotor.gain.gain.setTargetAtTime(loud * ROTOR_LOUDEST, now, 0.1);
    rotor.beat.frequency.setTargetAtTime(
      ROTOR_BEAT_HZ * rotorSpin * (0.95 + 0.1 * rotorPower),
      now,
      0.1,
    );
    rotor.whine.frequency.setTargetAtTime(220 + 520 * rotorSpin + 140 * rotorPower, now, 0.1);
    rotor.whineGain.gain.setTargetAtTime((isEnabled ? rotorSpin : 0) * TURBINE_LOUDEST, now, 0.1);
  }

  function start(): AudioContext {
    const audio = new AudioContext();
    // The siren: a buzzy tone, softened, whose pitch a slow wave sweeps up and down.
    const tone = audio.createOscillator();
    tone.type = "sawtooth";
    tone.frequency.value = (SIREN_LOW_HZ + SIREN_HIGH_HZ) / 2;
    const sweep = audio.createOscillator();
    sweep.type = "triangle";
    sweep.frequency.value = SIREN_SWEEP_HZ;
    const sweepDepth = audio.createGain();
    sweepDepth.gain.value = (SIREN_HIGH_HZ - SIREN_LOW_HZ) / 2;
    sweep.connect(sweepDepth).connect(tone.frequency);
    const soften = audio.createBiquadFilter();
    soften.type = "lowpass";
    soften.frequency.value = 2200;
    sirenGain = audio.createGain();
    sirenGain.gain.value = 0;
    tone.connect(soften).connect(sirenGain).connect(audio.destination);
    tone.start();
    sweep.start();
    return audio;
  }

  function applySiren(): void {
    if (context && sirenGain) {
      const target = isEnabled ? sirenLoudness * SIREN_LOUDEST : 0;
      // Eased, so the siren fades rather than clicks as cars come and go.
      sirenGain.gain.setTargetAtTime(target, context.currentTime, 0.15);
    }
  }

  return {
    wake() {
      try {
        context ??= start();
        if (context.state === "suspended") {
          void context.resume();
        }
      } catch {
        // Without sound the game still plays.
        context = null;
      }
    },
    setEnabled(next) {
      isEnabled = next;
      applySiren();
      applyRotor();
      applyHorn();
    },
    setHorn(isSounding) {
      if (isSounding !== isHornSounding) {
        isHornSounding = isSounding;
        applyHorn();
      }
    },
    setRotor(spin, power) {
      const nextSpin = Math.max(0, Math.min(1, spin));
      const nextPower = Math.max(0, Math.min(1, power));
      if (Math.abs(nextSpin - rotorSpin) > 0.005 || Math.abs(nextPower - rotorPower) > 0.02) {
        rotorSpin = nextSpin;
        rotorPower = nextPower;
        applyRotor();
      }
    },
    setSiren(loudness) {
      const next = Math.max(0, Math.min(1, loudness));
      if (Math.abs(next - sirenLoudness) > 0.01) {
        sirenLoudness = next;
        applySiren();
      }
    },
    impact(strength) {
      if (!context || !isEnabled || strength <= 0) {
        return;
      }
      const now = context.currentTime;
      const loudness = IMPACT_LOUDEST * Math.min(1, strength);
      // A crunch: a burst of noise, muffled, dying away fast.
      const noise = context.createBuffer(
        1,
        Math.floor(context.sampleRate * 0.4),
        context.sampleRate,
      );
      const samples = noise.getChannelData(0);
      for (let index = 0; index < samples.length; index += 1) {
        samples[index] = (Math.random() * 2 - 1) * (1 - index / samples.length) ** 2;
      }
      const crunch = context.createBufferSource();
      crunch.buffer = noise;
      const muffle = context.createBiquadFilter();
      muffle.type = "lowpass";
      muffle.frequency.value = 900 + 1600 * strength;
      const crunchGain = context.createGain();
      crunchGain.gain.value = loudness;
      crunch.connect(muffle).connect(crunchGain).connect(context.destination);
      crunch.start(now);
      // A thump: a low note that drops in pitch and fades.
      const thump = context.createOscillator();
      thump.frequency.setValueAtTime(110, now);
      thump.frequency.exponentialRampToValueAtTime(40, now + 0.25);
      const thumpGain = context.createGain();
      thumpGain.gain.setValueAtTime(loudness, now);
      thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      thump.connect(thumpGain).connect(context.destination);
      thump.start(now);
      thump.stop(now + 0.32);
    },
  };
}
