import { GameSettings } from './types';

interface SpatialHandle {
  panner: PannerNode | StereoPannerNode;
  gain: GainNode;
}

/**
 * Spatial 3D HRTF audio & procedural horror soundtrack engine.
 * Works purely with Web Audio API (zero external audio files / zero 404s).
 */
export class HorrorAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbSend: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  // Ambient drone & music box
  private droneFilter: BiquadFilterNode | null = null;
  private droneSubGain: GainNode | null = null;
  private lullabyTimer = 0;
  private lullabyStep = 0;
  private windGain: GainNode | null = null;
  private heartTimer = 0;
  private clockTickTimer = 0;
  private woodCreakTimer = 4;

  // Persistent ambient 3D source: hallway bulb hum & mother's faint breath
  private bulbOsc: OscillatorNode | null = null;
  private bulbHandle: SpatialHandle | null = null;
  private veladoraCrackleTimer = 0;
  private breathTimer = 0;

  private settings: GameSettings;
  private ready = false;

  // Minor Phrygian haunting music-box scale (Japanese/Mexican folk blend)
  private readonly lullabyNotes = [
    261.63, // C4
    0,
    311.13, // Eb4
    277.18, // Db4
    261.63, // C4
    0,
    246.94, // B3
    196.0,  // G3
    0,
    261.63, // C4
    329.63, // E4 -> Phrygian twist
    311.13, // Eb4
    277.18, // Db4
    0,
    246.94, // B3
    196.0,  // G3
  ];

  constructor(settings: GameSettings) {
    this.settings = settings;
  }

  public isReady(): boolean {
    return this.ready && this.ctx?.state === 'running';
  }

  public updateSettings(settings: GameSettings): void {
    this.settings = settings;
    this.applyVolumes();
  }

  public unlock(): void {
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();

        // Master compressor to avoid clipping on jumpscare & protect headphones
        const compressor = this.ctx.createDynamicsCompressor();
        compressor.threshold.value = -10;
        compressor.knee.value = 18;
        compressor.ratio.value = 6;
        compressor.attack.value = 0.005;
        compressor.release.value = 0.14;
        compressor.connect(this.ctx.destination);

        this.masterGain = this.ctx.createGain();
        this.musicGain = this.ctx.createGain();
        this.sfxGain = this.ctx.createGain();

        this.musicGain.connect(this.masterGain);
        this.sfxGain.connect(this.masterGain);
        this.masterGain.connect(compressor);

        // Hallway slapback reverb convolver
        this.reverbNode = this.ctx.createConvolver();
        this.reverbNode.buffer = this.createHallwayImpulse(2.1, 2.8);
        this.reverbSend = this.ctx.createGain();
        this.reverbSend.gain.value = 0.34;
        this.reverbNode.connect(this.reverbSend);
        this.reverbSend.connect(this.sfxGain);

        this.noiseBuffer = this.createNoiseBuffer(2.5);

        this.setupDroneAndWind();
        this.setupHallwayBulbHum();
        this.ready = true;
      }

      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      this.applyVolumes();
    } catch {
      // Audio unavailable
    }
  }

  public applyVolumes(): void {
    if (!this.ctx || !this.masterGain || !this.musicGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.settings.master, now, 0.05);
    this.musicGain.gain.setTargetAtTime(
      this.settings.musicEnabled ? this.settings.music : 0,
      now,
      0.06,
    );
    this.sfxGain.gain.setTargetAtTime(this.settings.sfx, now, 0.04);
  }

  public updateListener(
    posX: number,
    posY: number,
    posZ: number,
    fwdX: number,
    fwdY: number,
    fwdZ: number,
    upX: number,
    upY: number,
    upZ: number,
  ): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const listener = this.ctx.listener;
    const now = this.ctx.currentTime;
    if (listener.positionX) {
      listener.positionX.setTargetAtTime(posX, now, 0.03);
      listener.positionY.setTargetAtTime(posY, now, 0.03);
      listener.positionZ.setTargetAtTime(posZ, now, 0.03);
      listener.forwardX.setTargetAtTime(fwdX, now, 0.03);
      listener.forwardY.setTargetAtTime(fwdY, now, 0.03);
      listener.forwardZ.setTargetAtTime(fwdZ, now, 0.03);
      listener.upX.setTargetAtTime(upX, now, 0.03);
      listener.upY.setTargetAtTime(upY, now, 0.03);
      listener.upZ.setTargetAtTime(upZ, now, 0.03);
    } else {
      const legacy = listener as unknown as {
        setPosition?: (x: number, y: number, z: number) => void;
        setOrientation?: (fx: number, fy: number, fz: number, ux: number, uy: number, uz: number) => void;
      };
      legacy.setPosition?.(posX, posY, posZ);
      legacy.setOrientation?.(fwdX, fwdY, fwdZ, upX, upY, upZ);
    }
  }

  private createNoiseBuffer(seconds: number): AudioBuffer {
    const ctx = this.ctx!;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private createHallwayImpulse(duration: number, decay: number): AudioBuffer {
    const ctx = this.ctx!;
    const len = Math.floor(ctx.sampleRate * duration);
    const impulse = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        // Subtle early reflections for hollow wood corridor feel
        const env = Math.pow(1 - t, decay);
        data[i] = (Math.random() * 2 - 1) * env * 0.55;
      }
    }
    return impulse;
  }

  private createSpatial(
    x: number,
    y: number,
    z: number,
    reverbAmt = 0.25,
    refDist = 1.6,
  ): SpatialHandle | null {
    if (!this.ctx || !this.sfxGain) return null;
    const gain = this.ctx.createGain();
    let panner: PannerNode | StereoPannerNode;

    if (this.settings.spatial3D && this.ctx.createPanner) {
      const p = this.ctx.createPanner();
      p.panningModel = 'HRTF';
      p.distanceModel = 'inverse';
      p.refDistance = refDist;
      p.maxDistance = 28;
      p.rolloffFactor = 1.25;
      p.positionX.value = x;
      p.positionY.value = y;
      p.positionZ.value = z;
      panner = p;
    } else if (this.ctx.createStereoPanner) {
      const sp = this.ctx.createStereoPanner();
      sp.pan.value = Math.max(-1, Math.min(1, x / 5.5));
      panner = sp;
    } else {
      return null;
    }

    gain.connect(panner);
    panner.connect(this.sfxGain);
    if (this.reverbNode && reverbAmt > 0) {
      const send = this.ctx.createGain();
      send.gain.value = reverbAmt;
      gain.connect(send);
      send.connect(this.reverbNode);
    }
    return { panner, gain };
  }

  private setupDroneAndWind(): void {
    const ctx = this.ctx!;
    if (!this.musicGain) return;

    // Deep ominous bowed-cello style sub drone
    this.droneFilter = ctx.createBiquadFilter();
    this.droneFilter.type = 'lowpass';
    this.droneFilter.frequency.value = 145;
    this.droneFilter.Q.value = 2.4;

    const oscA = ctx.createOscillator();
    oscA.type = 'sawtooth';
    oscA.frequency.value = 48.99; // G1

    const oscB = ctx.createOscillator();
    oscB.type = 'triangle';
    oscB.frequency.value = 73.42; // D2

    const oscC = ctx.createOscillator();
    oscC.type = 'sine';
    oscC.frequency.value = 51.91; // Ab1 (dissonant half-step tension)
    const cGain = ctx.createGain();
    cGain.gain.value = 0.08;

    this.droneSubGain = ctx.createGain();
    this.droneSubGain.gain.value = 0.14;

    oscA.connect(this.droneFilter);
    oscB.connect(this.droneFilter);
    oscC.connect(cGain);
    cGain.connect(this.droneFilter);
    this.droneFilter.connect(this.droneSubGain);
    this.droneSubGain.connect(this.musicGain);

    oscA.start();
    oscB.start();
    oscC.start();

    // Subtle night wind outside the left bedroom window (positioned at -3.2, 1.8, -0.3)
    if (this.noiseBuffer) {
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = this.noiseBuffer;
      windSrc.loop = true;

      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 260;
      windFilter.Q.value = 1.8;

      // Slow LFO modulating wind sweep
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.value = 0.13;
      lfoGain.gain.value = 110;
      lfo.connect(lfoGain);
      lfoGain.connect(windFilter.frequency);
      lfo.start();

      this.windGain = ctx.createGain();
      this.windGain.gain.value = 0.055;

      windSrc.connect(windFilter);
      windFilter.connect(this.windGain);
      if (ctx.createStereoPanner) {
        const windPan = ctx.createStereoPanner();
        windPan.pan.value = -0.72;
        this.windGain.connect(windPan);
        windPan.connect(this.musicGain);
      } else {
        this.windGain.connect(this.musicGain);
      }
      windSrc.start();
    }
  }

  private setupHallwayBulbHum(): void {
    const ctx = this.ctx!;
    this.bulbHandle = this.createSpatial(0.85, 2.75, -5.6, 0.1, 1.2);
    if (!this.bulbHandle) return;

    this.bulbOsc = ctx.createOscillator();
    this.bulbOsc.type = 'sawtooth';
    this.bulbOsc.frequency.value = 120;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 240;
    filter.Q.value = 4.5;

    this.bulbHandle.gain.gain.value = 0.012;
    this.bulbOsc.connect(filter);
    filter.connect(this.bulbHandle.gain);
    this.bulbOsc.start();
  }

  public tickAmbience(
    dt: number,
    tension: number,
    isPlaying: boolean,
    isSleeping: boolean,
    doorOpenAmt: number,
    motherPos: { x: number; y: number; z: number; active: boolean },
  ): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // Modulate drone cutoff & tension
    if (this.droneFilter && this.droneSubGain) {
      const targetFreq = isSleeping ? 95 + tension * 90 : 140 + tension * 210;
      const targetAmp = 0.13 + tension * 0.11 + doorOpenAmt * 0.06;
      this.droneFilter.frequency.setTargetAtTime(targetFreq, now, 0.18);
      this.droneSubGain.gain.setTargetAtTime(targetAmp, now, 0.22);
    }

    // Hallway bulb hum gets louder when door opens or flickers near mother
    if (this.bulbHandle) {
      const humTarget = (0.01 + doorOpenAmt * 0.025) * (0.7 + Math.random() * 0.55);
      this.bulbHandle.gain.gain.setTargetAtTime(humTarget, now, 0.08);
    }

    // Music box lullaby (plays more clearly when safe, detunes & slows under tension)
    if (this.settings.musicEnabled && this.musicGain) {
      const interval = 0.62 + tension * 0.38;
      this.lullabyTimer += dt;
      if (this.lullabyTimer >= interval) {
        this.lullabyTimer = 0;
        const note = this.lullabyNotes[this.lullabyStep % this.lullabyNotes.length];
        this.lullabyStep++;
        if (note > 0 && tension < 0.88) {
          this.playMusicBoxNote(note, tension, isSleeping);
        }
      }
    }

    if (!isPlaying) return;

    // Quiet bedside analog clock tick (positioned right of bed)
    this.clockTickTimer += dt;
    if (this.clockTickTimer >= 1.0) {
      this.clockTickTimer = 0;
      this.playClockTick();
    }

    // Subtle veladora candle crackle on left nightstand
    this.veladoraCrackleTimer += dt;
    if (this.veladoraCrackleTimer >= 0.45 + Math.random() * 0.8) {
      this.veladoraCrackleTimer = 0;
      this.playVeladoraCrackle();
    }

    // Occasional distant house wood creak
    this.woodCreakTimer -= dt;
    if (this.woodCreakTimer <= 0) {
      this.woodCreakTimer = 7 + Math.random() * 11;
      const sideX = Math.random() > 0.5 ? 2.8 : -2.6;
      this.playWoodSettle(sideX, 1.4, -3.5 - Math.random() * 6);
    }

    // Mother's faint eerie sigh / breath when near the door
    if (motherPos.active && doorOpenAmt > 0.08) {
      this.breathTimer += dt;
      if (this.breathTimer >= 1.65) {
        this.breathTimer = 0;
        this.playMotherBreath(motherPos.x, motherPos.y + 1.55, motherPos.z, 0.25 + doorOpenAmt * 0.55);
      }
    }

    // Heartbeat linked to tension
    if (tension > 0.22) {
      const interval = Math.max(0.32, 1.06 - tension * 0.68);
      this.heartTimer += dt;
      if (this.heartTimer >= interval) {
        this.heartTimer = 0;
        this.playHeartbeat(tension);
      }
    }
  }

  private playMusicBoxNote(freq: number, tension: number, isSleeping: boolean): void {
    if (!this.ctx || !this.musicGain) return;
    const now = this.ctx.currentTime;
    const detune = (Math.random() - 0.5) * (8 + tension * 52);

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    osc.detune.value = detune;

    const over = this.ctx.createOscillator();
    over.type = 'triangle';
    over.frequency.value = freq * 2.005;
    over.detune.value = detune * 1.4;

    const g = this.ctx.createGain();
    const vol = (isSleeping ? 0.055 : 0.075) * (1 - tension * 0.45);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.65);

    const oGain = this.ctx.createGain();
    oGain.gain.value = 0.22;

    osc.connect(g);
    over.connect(oGain);
    oGain.connect(g);
    g.connect(this.musicGain);

    osc.start(now);
    over.start(now);
    osc.stop(now + 1.7);
    over.stop(now + 1.7);
  }

  public playFootstep(x: number, y: number, z: number, proximity: number, latchLv: number): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const spatial = this.createSpatial(x, y, z, 0.48, 2.2);
    if (!spatial) return;

    const levelMod = 1 - Math.min(0.22, latchLv * 0.025);
    const amp = (0.24 + proximity * 0.42) * levelMod;

    // 1. Heel floor thud
    const thud = this.ctx.createOscillator();
    const thudGain = this.ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(86 + Math.random() * 18 + proximity * 24, now);
    thud.frequency.exponentialRampToValueAtTime(28, now + 0.14);

    thudGain.gain.setValueAtTime(0.001, now);
    thudGain.gain.linearRampToValueAtTime(amp, now + 0.012);
    thudGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.19);
    thud.connect(thudGain);
    thudGain.connect(spatial.gain);
    thud.start(now);
    thud.stop(now + 0.22);

    // 2. Wooden floorboard creak texture on ~50% of steps
    if (Math.random() < 0.55) {
      const creak = this.ctx.createOscillator();
      const cFilter = this.ctx.createBiquadFilter();
      const cGain = this.ctx.createGain();
      creak.type = 'sawtooth';
      const base = 260 + Math.random() * 160;
      creak.frequency.setValueAtTime(base, now + 0.02);
      creak.frequency.linearRampToValueAtTime(base * (0.78 + Math.random() * 0.42), now + 0.14);
      cFilter.type = 'bandpass';
      cFilter.frequency.value = 580 + Math.random() * 240;
      cFilter.Q.value = 5;

      cGain.gain.setValueAtTime(0.0001, now + 0.02);
      cGain.gain.linearRampToValueAtTime(amp * 0.13, now + 0.05);
      cGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

      creak.connect(cFilter);
      cFilter.connect(cGain);
      cGain.connect(spatial.gain);
      creak.start(now + 0.02);
      creak.stop(now + 0.18);
    }

    // 3. Soft slipper/hem rustle
    if (this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const nf = this.ctx.createBiquadFilter();
      nf.type = 'bandpass';
      nf.frequency.value = 1150;
      nf.Q.value = 1.6;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.linearRampToValueAtTime(amp * 0.09, now + 0.03);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
      n.connect(nf);
      nf.connect(ng);
      ng.connect(spatial.gain);
      n.start(now, Math.random() * 1.2, 0.14);
    }
  }

  public playDoorCreak(opening: boolean, x: number, y: number, z: number): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const spatial = this.createSpatial(x, y, z, 0.55, 2.0);
    if (!spatial) return;

    const dur = opening ? 0.92 : 0.68;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(opening ? 148 : 228, now);
    osc.frequency.linearRampToValueAtTime(opening ? 275 : 112, now + dur * 0.72);
    osc.frequency.linearRampToValueAtTime(opening ? 220 : 94, now + dur);

    // Subtle stick-slip jitter for authentic rusty hinge
    const lfo = this.ctx.createOscillator();
    const lfoG = this.ctx.createGain();
    lfo.frequency.value = opening ? 19 : 14;
    lfoG.gain.value = 18;
    lfo.connect(lfoG);
    lfoG.connect(osc.frequency);
    lfo.start(now);
    lfo.stop(now + dur + 0.05);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = opening ? 720 : 540;
    filter.Q.value = 4.2;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.16, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(filter);
    filter.connect(g);
    g.connect(spatial.gain);
    osc.start(now);
    osc.stop(now + dur + 0.05);

    // Latch click when door shuts
    if (!opening) {
      const click = this.ctx.createOscillator();
      const cg = this.ctx.createGain();
      click.type = 'triangle';
      click.frequency.setValueAtTime(320, now + dur * 0.85);
      click.frequency.exponentialRampToValueAtTime(95, now + dur * 0.85 + 0.05);
      cg.gain.setValueAtTime(0.19, now + dur * 0.85);
      cg.gain.exponentialRampToValueAtTime(0.0001, now + dur * 0.85 + 0.08);
      click.connect(cg);
      cg.connect(spatial.gain);
      click.start(now + dur * 0.85);
      click.stop(now + dur * 0.85 + 0.09);
    }
  }

  public playDoorKnobRattle(x: number, y: number, z: number): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const spatial = this.createSpatial(x, y, z, 0.35, 1.8);
    if (!spatial) return;

    [0, 0.14].forEach((offset) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(480 + offset * 420, now + offset);
      osc.frequency.exponentialRampToValueAtTime(160, now + offset + 0.055);
      const f = this.ctx!.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 920;
      g.gain.setValueAtTime(0.09, now + offset);
      g.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.07);
      osc.connect(f);
      f.connect(g);
      g.connect(spatial.gain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.08);
    });
  }

  public playMotherBreath(x: number, y: number, z: number, intensity: number): void {
    if (!this.ctx || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const spatial = this.createSpatial(x, y, z, 0.42, 1.8);
    if (!spatial) return;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(520, now);
    f.frequency.linearRampToValueAtTime(760, now + 0.55);
    f.Q.value = 3.2;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.095 * intensity, now + 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.05);

    src.connect(f);
    f.connect(g);
    g.connect(spatial.gain);
    src.start(now, Math.random() * 1.1, 1.1);
  }

  public playBlanketRustle(pullingUp: boolean): void {
    if (!this.ctx || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(pullingUp ? 420 : 680, now);
    f.frequency.linearRampToValueAtTime(pullingUp ? 780 : 360, now + 0.22);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);

    src.connect(f);
    f.connect(g);
    g.connect(this.sfxGain!);
    src.start(now, Math.random() * 1.5, 0.28);
  }

  public playFlashlightClick(on: boolean): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(on ? 1420 : 980, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.035);
    g.gain.setValueAtTime(0.13, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
    osc.connect(g);
    g.connect(this.sfxGain!);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  private playClockTick(): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const spatial = this.createSpatial(-1.85, 0.85, 0.95, 0.05, 1.4);
    if (!spatial) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1750, now);
    g.gain.setValueAtTime(0.015, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.018);
    osc.connect(g);
    g.connect(spatial.gain);
    osc.start(now);
    osc.stop(now + 0.025);
  }

  private playVeladoraCrackle(): void {
    if (!this.ctx || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const spatial = this.createSpatial(-2.1, 0.95, 0.45, 0.05, 1.2);
    if (!spatial) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 3200;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.012, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);
    src.connect(f);
    f.connect(g);
    g.connect(spatial.gain);
    src.start(now, Math.random() * 2, 0.04);
  }

  private playWoodSettle(x: number, y: number, z: number): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const spatial = this.createSpatial(x, y, z, 0.5, 2.0);
    if (!spatial) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(72, now + 0.24);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.05, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
    osc.connect(g);
    g.connect(spatial.gain);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  public playThunder(): void {
    if (!this.ctx || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const spatial = this.createSpatial(-3.6, 2.6, 0.2, 0.4, 3.0);
    if (!spatial) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(185, now);
    f.frequency.exponentialRampToValueAtTime(48, now + 2.4);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.32, now + 0.09);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 2.45);
    src.connect(f);
    f.connect(g);
    g.connect(spatial.gain);
    src.start(now, 0, 2.5);
  }

  private playHeartbeat(tension: number): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const beat = (delay: number, freq: number, amp: number) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + delay);
      osc.frequency.exponentialRampToValueAtTime(26, now + delay + 0.14);
      g.gain.setValueAtTime(0.0001, now + delay);
      g.gain.linearRampToValueAtTime(amp * tension, now + delay + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, now + delay + 0.19);
      osc.connect(g);
      g.connect(this.sfxGain!);
      osc.start(now + delay);
      osc.stop(now + delay + 0.21);
    };
    beat(0, 66, 0.22);
    beat(0.16, 54, 0.14);
  }

  public playRewardChime(): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const freqs = [392.0, 493.88, 587.33];
    freqs.forEach((f, idx) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.08);
      g.gain.setValueAtTime(0.0001, now + idx * 0.08);
      g.gain.linearRampToValueAtTime(0.12, now + idx * 0.08 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.08 + 0.45);
      osc.connect(g);
      g.connect(this.sfxGain!);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.48);
    });
  }

  public playNightClear(): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    [261.63, 329.63, 392.0, 523.25].forEach((f, i) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.value = f;
      g.gain.setValueAtTime(0.0001, now + i * 0.12);
      g.gain.linearRampToValueAtTime(0.15, now + i * 0.12 + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.12 + 1.2);
      osc.connect(g);
      g.connect(this.sfxGain!);
      osc.start(now + i * 0.12);
      osc.stop(now + i * 0.12 + 1.25);
    });
  }

  public playJumpscare(): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    // 1. Sub drop punch
    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = 'sawtooth';
    sub.frequency.setValueAtTime(120, now);
    sub.frequency.exponentialRampToValueAtTime(28, now + 0.72);
    sg.gain.setValueAtTime(0.45, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
    sub.connect(sg);
    sg.connect(this.sfxGain);
    sub.start(now);
    sub.stop(now + 0.82);

    // 2. Filtered noise scream burst
    if (this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.setValueAtTime(1600, now);
      f.frequency.exponentialRampToValueAtTime(620, now + 0.85);
      f.Q.value = 1.4;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.65, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.92);
      n.connect(f);
      f.connect(ng);
      ng.connect(this.sfxGain);
      n.start(now, 0, 0.95);
    }

    // 3. Dissonant formant shriek cluster
    [311, 466, 659, 988, 1480].forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = idx % 2 === 0 ? 'sawtooth' : 'square';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.linearRampToValueAtTime(freq * (idx % 2 === 0 ? 0.62 : 1.18), now + 0.85);
      g.gain.setValueAtTime(0.18, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.88);
      osc.connect(g);
      g.connect(this.sfxGain!);
      osc.start(now);
      osc.stop(now + 0.9);
    });
  }

  /** Sweeps a soft 3D wood knock left -> center -> right around the listener to test headphones */
  public playSpatialTest(): void {
    this.unlock();
    if (!this.ctx || this.ctx.state !== 'running') return;
    const steps: Array<[number, number, number, number]> = [
      [-3.4, 1.3, 0.2, 0],
      [-2.1, 1.4, -2.5, 0.38],
      [0.6, 1.4, -3.5, 0.76],
      [2.6, 1.4, -2.0, 1.14],
      [3.3, 1.3, 0.4, 1.52],
    ];
    steps.forEach(([x, y, z, delay]) => {
      window.setTimeout(() => {
        this.playFootstep(x, y, z, 0.82, 0);
      }, delay * 1000);
    });
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.ready = false;
  }
}
