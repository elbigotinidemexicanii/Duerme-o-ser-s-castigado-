import * as THREE from 'three';
import { HorrorAudioEngine } from './audioEngine';
import { BuiltScene, DOOR_CENTER, buildHorrorScene } from './sceneBuilder';
import { ProceduralTextureSet, createProceduralTextures } from './textures';
import {
  GameSettings,
  HudSnapshot,
  MotherPhase,
  SaveData,
  ScreenMode,
  UpgradeId,
  createDefaultSave,
  formatHour,
  getNightDurationSeconds,
  getUpgradeCost,
  loadSave,
  persistSave,
  UPGRADES,
} from './types';

// Pre-allocated math vectors (zero GC in render loop)
const _fwd = new THREE.Vector3();
const _up = new THREE.Vector3();
const _spotTarget = new THREE.Vector3();
const _tempEuler = new THREE.Euler(0, 0, 0, 'YXZ');

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class HorrorGameEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private onSaveChange: (save: SaveData) => void;

  private renderer: THREE.WebGLRenderer | null = null;
  private textures: ProceduralTextureSet | null = null;
  private built: BuiltScene | null = null;
  private audio: HorrorAudioEngine;
  private isSoftwareGl = false;
  private webglFallback = false;

  private save: SaveData;
  private screen: ScreenMode = 'menu';

  // Core simulation state
  private nightElapsed = 0;
  private nightDuration = 72;
  private lastClockString = '12:00';
  private earnedThisNight = 0;
  private checksSurvived = 0;
  private streak = 0;
  private lastReward: number | null = null;
  private gameOverReason = '';

  // Mother AI state
  private motherPhase: MotherPhase = 'patrol';
  private phaseTimer = 8;
  private patrolDir = 1;
  private motherX = -4.5;
  private motherZ = -4.25;
  private motherTargetY = 0;
  private doorOpenAmt = 0;
  private stepAccum = 0;
  private lungeTimer = 0;
  private menuGhostX = -5.0;
  private menuGhostDir = 1;

  // Player state
  private sleepBlend = 0;
  private isSleeping = false;
  private wasSleeping = false;
  private flashlightOn = false;
  private battery = 100;
  private sanity = 100;
  private targetYaw = -0.22;
  private targetPitch = -0.04;
  private currentYaw = -0.22;
  private currentPitch = -0.04;

  // Environment FX
  private totalTime = 0;
  private lightningTimer = 14;
  private lightningFlash = 0;
  private thunderDelay = -1;
  private toast: string | null = null;
  private toastTimer = 0;

  // Inputs
  private keys: Record<string, boolean> = {};
  private touchSleepHeld = false;
  private draggingPointerId: number | null = null;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private pointerLocked = false;
  private rightMouseHeld = false;
  private gamepadConnected = false;
  private gamepadName = '';
  private prevPadStart = false;
  private prevPadFlash = false;

  // Loop management
  private frameId = 0;
  private timeoutId = 0;
  private lastTimestamp = 0;
  private hudEmitAccum = 0;
  private disposed = false;

  constructor(
    container: HTMLElement,
    onHudUpdate: (snapshot: HudSnapshot) => void,
    onSaveChange: (save: SaveData) => void,
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.onSaveChange = onSaveChange;
    this.save = loadSave();
    this.audio = new HorrorAudioEngine(this.save.settings);

    this.initRenderer();
    this.bindEvents();
    this.onSaveChange(this.cloneSave());
    this.emitHud();

    this.lastTimestamp = performance.now();
    this.scheduleNextFrame();
  }

  private cloneSave(): SaveData {
    return {
      ...this.save,
      upgrades: { ...this.save.upgrades },
      settings: { ...this.save.settings },
    };
  }

  private initRenderer(): void {
    try {
      this.isSoftwareGl = detectSoftwareWebGL();
      const canvas = document.createElement('canvas');
      canvas.style.width = '100%';
      canvas.style.height = '100%';
      canvas.style.display = 'block';
      this.container.innerHTML = '';
      this.container.appendChild(canvas);

      canvas.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
        this.webglFallback = true;
        this.emitHud();
      });
      canvas.addEventListener('webglcontextrestored', () => {
        this.webglFallback = false;
        this.emitHud();
      });

      const renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: !this.isSoftwareGl,
        powerPreference: 'high-performance',
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.18;
      renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      renderer.shadowMap.enabled = !this.isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.setSize(this.container.clientWidth || window.innerWidth, this.container.clientHeight || window.innerHeight);

      this.renderer = renderer;
      const maxAniso = renderer.capabilities.getMaxAnisotropy();
      this.textures = createProceduralTextures(maxAniso);
      this.built = buildHorrorScene(renderer, this.textures, this.isSoftwareGl);
      this.built.applyUpgradesVisual(this.save.upgrades);

      if (!this.isSoftwareGl) {
        renderer.compile(this.built.scene, this.built.camera);
      }
      this.webglFallback = false;
    } catch {
      this.webglFallback = true;
    }
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
    window.addEventListener('mousemove', this.handleMouseMoveLocked);
    window.addEventListener('mouseup', this.handleMouseUp);
    window.addEventListener('contextmenu', this.handleContextMenu);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);
    this.container.addEventListener('pointerdown', this.handlePointerDown);
    this.container.addEventListener('mousedown', this.handleMouseDown);
  }

  private handleResize = (): void => {
    if (!this.renderer || !this.built) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.built.camera.aspect = w / h;
    this.built.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    this.audio.unlock();
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    this.keys[e.code] = true;

    if (e.code === 'KeyM' && !e.repeat) {
      this.updateSettings({ musicEnabled: !this.save.settings.musicEnabled });
      this.showToast(this.save.settings.musicEnabled ? 'Música ambiental activada' : 'Música silenciada');
    }
    if ((e.code === 'KeyF' || e.code === 'KeyL') && !e.repeat && this.screen === 'playing') {
      this.toggleFlashlight();
    }
    if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) {
      if (this.screen === 'playing') this.setPaused(true);
      else if (this.screen === 'paused') this.setPaused(false);
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys[e.code] = false;
  };

  private handlePointerDown = (e: PointerEvent): void => {
    this.audio.unlock();
    if (this.screen !== 'playing') return;
    if (e.button === 2) return;
    this.draggingPointerId = e.pointerId;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.screen !== 'playing' || this.pointerLocked) return;
    if (this.draggingPointerId !== e.pointerId) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    const sens = 0.0042 * this.save.settings.sensitivity;
    const inv = this.save.settings.invertY ? -1 : 1;
    this.applyLookDelta(-dx * sens, -dy * sens * 0.85 * inv);
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (this.draggingPointerId === e.pointerId) {
      this.draggingPointerId = null;
    }
  };

  private handleMouseDown = (e: MouseEvent): void => {
    if (this.screen !== 'playing') return;
    if (e.button === 2) {
      this.rightMouseHeld = true;
    }
  };

  private handleMouseUp = (e: MouseEvent): void => {
    if (e.button === 2) {
      this.rightMouseHeld = false;
    }
  };

  private handleContextMenu = (e: MouseEvent): void => {
    if (this.screen === 'playing') e.preventDefault();
  };

  private handleMouseMoveLocked = (e: MouseEvent): void => {
    if (!this.pointerLocked || this.screen !== 'playing') return;
    const sens = 0.0024 * this.save.settings.sensitivity;
    const inv = this.save.settings.invertY ? -1 : 1;
    this.applyLookDelta(-e.movementX * sens, -e.movementY * sens * 0.85 * inv);
  };

  private handlePointerLockChange = (): void => {
    this.pointerLocked = document.pointerLockElement === this.renderer?.domElement;
    this.emitHud();
  };

  private applyLookDelta(dYaw: number, dPitch: number): void {
    // Player sits in bed facing roughly the room (-0.22 yaw centers door + toys nicely)
    this.targetYaw = THREE.MathUtils.clamp(this.targetYaw + dYaw, -1.18, 0.92);
    this.targetPitch = THREE.MathUtils.clamp(this.targetPitch + dPitch, -0.45, 0.42);
  }

  // --- Public UI Controls ---
  public unlockAudio(): void {
    this.audio.unlock();
    this.emitHud();
  }

  public testSpatialAudio(): void {
    this.audio.playSpatialTest();
    this.showToast('Prueba 3D: pasos de izquierda a derecha');
  }

  public requestLandscapeFullscreen(): void {
    try {
      const el = document.documentElement as HTMLElement & {
        webkitRequestFullscreen?: () => Promise<void>;
      };
      if (!document.fullscreenElement) {
        if (el.requestFullscreen) void el.requestFullscreen().catch(() => {});
        else if (el.webkitRequestFullscreen) void el.webkitRequestFullscreen();
      }
      const orientation = screen.orientation as ScreenOrientation & {
        lock?: (mode: string) => Promise<void>;
      };
      orientation?.lock?.('landscape')?.catch(() => {});
    } catch {
      // Orientation lock optional
    }
  }

  public togglePointerLock(): void {
    if (!this.renderer) return;
    try {
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock();
      } else {
        void this.renderer.domElement.requestPointerLock?.();
      }
    } catch {
      // Pointer lock unavailable in some embedded views
    }
  }

  public setTouchSleep(held: boolean): void {
    this.audio.unlock();
    this.touchSleepHeld = held;
  }

  public toggleFlashlight(): void {
    if (this.screen !== 'playing' || this.isSleeping) return;
    if (!this.flashlightOn && this.battery <= 2) {
      this.showToast('Sin batería en la linterna');
      return;
    }
    this.flashlightOn = !this.flashlightOn;
    this.audio.playFlashlightClick(this.flashlightOn);
    this.emitHud();
  }

  public startNight(resetProgress = false): void {
    this.audio.unlock();
    if (resetProgress) {
      this.save = createDefaultSave();
      persistSave(this.save);
      this.onSaveChange(this.cloneSave());
      this.built?.applyUpgradesVisual(this.save.upgrades);
    }

    this.screen = 'playing';
    this.nightElapsed = 0;
    this.nightDuration = getNightDurationSeconds(this.save.night);
    this.lastClockString = '12:00';
    this.built?.updateClockDisplay('12:00');
    this.earnedThisNight = 0;
    this.checksSurvived = 0;
    this.streak = 0;
    this.lastReward = null;
    this.sanity = 100;
    this.battery = 100;
    this.flashlightOn = false;
    this.sleepBlend = 0;
    this.isSleeping = false;
    this.wasSleeping = false;
    this.touchSleepHeld = false;
    this.rightMouseHeld = false;
    this.doorOpenAmt = 0;

    // Start mother patrolling down the cross-hallway
    this.motherPhase = 'patrol';
    this.phaseTimer = Math.max(5.5, 9.5 - this.save.night * 0.55 + this.lv('latch') * 0.65);
    this.motherX = -4.8;
    this.motherZ = -4.25;
    this.patrolDir = 1;
    this.stepAccum = 0;

    // Smooth look reset toward the doorway
    this.targetYaw = -0.22;
    this.targetPitch = -0.02;

    this.showToast(`Noche ${this.save.night} — Escucha el pasillo.`);
    this.emitHud();
  }

  public setPaused(paused: boolean): void {
    if (this.screen !== 'playing' && this.screen !== 'paused') return;
    this.screen = paused ? 'paused' : 'playing';
    if (paused && document.pointerLockElement) {
      document.exitPointerLock();
    }
    this.emitHud();
  }

  public returnToMenu(): void {
    if (document.pointerLockElement) document.exitPointerLock();
    this.screen = 'menu';
    this.flashlightOn = false;
    this.touchSleepHeld = false;
    this.rightMouseHeld = false;
    this.doorOpenAmt = 0;
    this.sleepBlend = 0;
    this.isSleeping = false;
    this.targetYaw = -0.22;
    this.targetPitch = -0.02;
    this.emitHud();
  }

  public buyUpgrade(id: UpgradeId): boolean {
    const def = UPGRADES.find((u) => u.id === id);
    if (!def) return false;
    const curLv = this.lv(id);
    if (curLv >= def.maxLv) return false;
    const cost = getUpgradeCost(def, curLv);
    if (this.save.money < cost) return false;

    this.save.money -= cost;
    this.save.upgrades[id] = curLv + 1;
    persistSave(this.save);
    this.built?.applyUpgradesVisual(this.save.upgrades);
    this.audio.playRewardChime();
    this.onSaveChange(this.cloneSave());
    this.showToast(`${def.name} · Nivel ${curLv + 1}`);
    this.emitHud();
    return true;
  }

  public updateSettings(partial: Partial<GameSettings>): void {
    this.save.settings = { ...this.save.settings, ...partial };
    this.audio.updateSettings(this.save.settings);
    persistSave(this.save);
    this.onSaveChange(this.cloneSave());
    this.emitHud();
  }

  public resetSaveData(): void {
    this.save = createDefaultSave();
    persistSave(this.save);
    this.audio.updateSettings(this.save.settings);
    this.built?.applyUpgradesVisual(this.save.upgrades);
    this.onSaveChange(this.cloneSave());
    this.showToast('Progreso reiniciado');
    this.emitHud();
  }

  private lv(id: UpgradeId): number {
    return this.save.upgrades[id] || 0;
  }

  private showToast(msg: string, duration = 2.6): void {
    this.toast = msg;
    this.toastTimer = duration;
    this.emitHud();
  }

  private vibrate(weak: number, strong: number, ms: number): void {
    if (!this.save.settings.haptics) return;
    try {
      const pads = navigator.getGamepads?.();
      const pad = pads?.[0] as (Gamepad & {
        vibrationActuator?: {
          playEffect?: (type: string, params: { duration: number; weakMagnitude: number; strongMagnitude: number }) => Promise<void>;
        };
      }) | undefined;
      void pad?.vibrationActuator?.playEffect?.('dual-rumble', {
        duration: ms,
        weakMagnitude: weak,
        strongMagnitude: strong,
      });
    } catch {
      // Vibration optional
    }
  }

  private pollGamepad(dt: number): boolean {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = pads && (pads[0] || pads[1] || pads[2] || pads[3]);
    if (!pad) {
      if (this.gamepadConnected) {
        this.gamepadConnected = false;
        this.gamepadName = '';
      }
      return false;
    }

    if (!this.gamepadConnected) {
      this.gamepadConnected = true;
      this.gamepadName = pad.id.slice(0, 26);
    }

    const deadzone = (v: number) => (Math.abs(v) < 0.16 ? 0 : (v - Math.sign(v) * 0.16) / 0.84);
    const lx = deadzone(pad.axes[0] || 0);
    const ly = deadzone(pad.axes[1] || 0);
    const rx = deadzone(pad.axes[2] || 0);
    const ry = deadzone(pad.axes[3] || 0);

    if (this.screen === 'playing') {
      const sens = 1.65 * this.save.settings.sensitivity;
      const inv = this.save.settings.invertY ? -1 : 1;
      this.applyLookDelta(-(lx + rx) * sens * dt, -(ly + ry) * sens * 0.72 * inv * dt);
    }

    const startPressed = Boolean(pad.buttons[9]?.pressed);
    if (startPressed && !this.prevPadStart) {
      if (this.screen === 'playing') this.setPaused(true);
      else if (this.screen === 'paused') this.setPaused(false);
    }
    this.prevPadStart = startPressed;

    const flashPressed = Boolean(pad.buttons[2]?.pressed || pad.buttons[5]?.pressed);
    if (flashPressed && !this.prevPadFlash && this.screen === 'playing') {
      this.toggleFlashlight();
    }
    this.prevPadFlash = flashPressed;

    return Boolean(
      pad.buttons[0]?.pressed ||
      pad.buttons[1]?.pressed ||
      (pad.buttons[6] && pad.buttons[6].value > 0.35) ||
      (pad.buttons[7] && pad.buttons[7].value > 0.35),
    );
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl && this.renderer) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush?.();
      const poll = () => {
        if (this.disposed) return;
        const state = sync && gl.getSyncParameter ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (sync && state === gl.UNSIGNALED) {
          this.timeoutId = window.setTimeout(poll, 8);
        } else {
          if (sync) gl.deleteSync(sync);
          this.timeoutId = window.setTimeout(() => this.tick(performance.now()), 80);
        }
      };
      this.timeoutId = window.setTimeout(poll, 8);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private tick = (now: number): void => {
    if (this.disposed) return;
    const dt = Math.min(0.06, Math.max(0.001, (now - this.lastTimestamp) / 1000));
    this.lastTimestamp = now;
    this.totalTime += dt;

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) {
        this.toast = null;
      }
    }

    const padSleep = this.pollGamepad(dt);

    if (this.screen === 'playing') {
      this.stepGameplay(dt, padSleep);
    } else if (this.screen === 'jumpscare') {
      this.lungeTimer -= dt;
      if (this.lungeTimer <= 0) {
        this.screen = 'gameover';
        this.emitHud();
      }
    } else if (this.screen === 'menu') {
      this.stepMenuAmbient(dt);
    }

    this.updateSceneAndLighting(dt);

    if (this.renderer && this.built) {
      this.renderer.render(this.built.scene, this.built.camera);
    }

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.08) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }

    this.scheduleNextFrame();
  };

  private stepMenuAmbient(dt: number): void {
    // Live spooky bedroom background with mother slowly drifting down the far cross-hallway
    this.currentYaw = -0.22 + Math.sin(this.totalTime * 0.28) * 0.14;
    this.currentPitch = -0.02 + Math.sin(this.totalTime * 0.19) * 0.04;
    this.menuGhostX += this.menuGhostDir * dt * 0.72;
    if (this.menuGhostX > 5.2) this.menuGhostDir = -1;
    if (this.menuGhostX < -5.2) this.menuGhostDir = 1;
    this.motherX = this.menuGhostX;
    this.motherZ = -4.25;
    this.doorOpenAmt = THREE.MathUtils.damp(this.doorOpenAmt, 0.18 + Math.sin(this.totalTime * 0.45) * 0.06, 2.5, dt);

    this.audio.tickAmbience(dt, 0.15, false, false, this.doorOpenAmt, {
      x: this.motherX,
      y: 0,
      z: this.motherZ,
      active: false,
    });
  }

  private stepGameplay(dt: number, padSleep: boolean): void {
    // 1. Advance 12:00 AM -> 6:00 AM clock
    this.nightElapsed += dt;
    const progress = Math.min(1, this.nightElapsed / this.nightDuration);
    const curHourStr = formatHour(progress).replace(' AM', '');
    if (curHourStr !== this.lastClockString) {
      this.lastClockString = curHourStr;
      this.built?.updateClockDisplay(curHourStr);
    }
    if (progress >= 1) {
      this.completeNight();
      return;
    }

    // 2. Keyboard look
    const lookSpeed = 1.65 * this.save.settings.sensitivity * dt;
    const inv = this.save.settings.invertY ? -1 : 1;
    if (this.keys.KeyA || this.keys.ArrowLeft) this.applyLookDelta(lookSpeed, 0);
    if (this.keys.KeyD || this.keys.ArrowRight) this.applyLookDelta(-lookSpeed, 0);
    if (this.keys.KeyW || this.keys.ArrowUp) this.applyLookDelta(0, lookSpeed * 0.72 * inv);
    if (this.keys.KeyS || this.keys.ArrowDown) this.applyLookDelta(0, -lookSpeed * 0.72 * inv);

    // Smooth camera damping
    this.currentYaw = THREE.MathUtils.damp(this.currentYaw, this.targetYaw, 11, dt);
    this.currentPitch = THREE.MathUtils.damp(this.currentPitch, this.targetPitch, 11, dt);

    // 3. Sleep / Hide under woven cobija
    const keySleep = Boolean(
      this.keys.Space || this.keys.ShiftLeft || this.keys.ShiftRight || this.keys.KeyE,
    );
    const wantSleep = keySleep || this.touchSleepHeld || this.rightMouseHeld || padSleep;
    if (wantSleep && this.flashlightOn) {
      this.flashlightOn = false;
      this.audio.playFlashlightClick(false);
    }

    const sleepSpeed = 3.0 + this.lv('breathing') * 0.72;
    this.sleepBlend = THREE.MathUtils.clamp(this.sleepBlend + (wantSleep ? 1 : -1) * sleepSpeed * dt, 0, 1);
    this.isSleeping = this.sleepBlend >= 0.66;
    if (this.isSleeping !== this.wasSleeping) {
      this.audio.playBlanketRustle(this.isSleeping);
      this.wasSleeping = this.isSleeping;
    }

    // 4. Flashlight battery drain / slow recharge when off
    if (this.flashlightOn) {
      this.battery = Math.max(0, this.battery - 5.2 * dt);
      if (this.battery <= 0) {
        this.flashlightOn = false;
        this.audio.playFlashlightClick(false);
        this.showToast('La linterna se apagó');
      }
    } else {
      this.battery = Math.min(100, this.battery + 3.4 * dt);
    }

    // 5. Unpredictable Mother AI
    this.stepMotherAI(dt);

    // 6. Sanity / Nervios management
    const proximity = this.getMotherProximity();
    const tension = Math.max(proximity * 0.9, this.doorOpenAmt);

    const calmMult = Math.max(0.42, 1 - this.lv('nightlight') * 0.095 - this.lv('nerves') * 0.065);
    if (this.isSleeping) {
      // Hiding recovers nerves slowly when she isn't right on top of you
      const rec = this.doorOpenAmt > 0.25 ? -0.8 : 5.2;
      this.sanity = THREE.MathUtils.clamp(this.sanity + rec * dt, 0, 100);
    } else {
      // Awake drains nerves faster when she is near the doorway
      const drain = (1.6 + tension * 5.6 + (this.flashlightOn ? -0.8 : 0)) * calmMult;
      this.sanity = THREE.MathUtils.clamp(this.sanity - drain * dt, 0, 100);
    }

    if (this.sanity <= 0) {
      this.triggerJumpscare('Tus nervios cedieron en la oscuridad.');
      return;
    }

    // 7. Ambient horror soundtrack & HRTF updates
    this.audio.tickAmbience(dt, tension, true, this.isSleeping, this.doorOpenAmt, {
      x: this.motherX,
      y: 0,
      z: this.motherZ,
      active: proximity > 0.45,
    });
  }

  private getMotherProximity(): number {
    const dist = Math.hypot(this.motherX - DOOR_CENTER.x, this.motherZ - DOOR_CENTER.z);
    return THREE.MathUtils.clamp(1 - (dist - 0.5) / 10.5, 0, 1);
  }

  private stepMotherAI(dt: number): void {
    const latchBonus = this.lv('latch') * 0.32;
    const nightSpeed = 1 + (this.save.night - 1) * 0.14;

    if (this.motherPhase === 'patrol') {
      this.phaseTimer -= dt;
      this.doorOpenAmt = Math.max(0, this.doorOpenAmt - dt * 1.8);
      this.motherZ = THREE.MathUtils.damp(this.motherZ, -4.25, 3, dt);
      this.motherX += this.patrolDir * (1.25 * nightSpeed) * dt;
      if (this.motherX > 5.0) this.patrolDir = -1;
      if (this.motherX < -5.0) this.patrolDir = 1;

      this.stepAccum += dt;
      if (this.stepAccum >= Math.max(0.55, 0.92 / nightSpeed)) {
        this.stepAccum = 0;
        const prox = this.getMotherProximity();
        this.audio.playFootstep(this.motherX, 0.1, this.motherZ, prox * 0.65, this.lv('latch'));
      }

      if (this.phaseTimer <= 0) {
        // 30% chance of a fakeout pass-by on night 1+, 70% real approach
        const doFakeout = Math.random() < (this.save.night >= 2 ? 0.34 : 0.22);
        if (doFakeout) {
          this.motherPhase = 'fakeout';
          this.phaseTimer = 3.2;
        } else {
          this.motherPhase = 'approaching';
          this.motherX = 0.75;
          this.motherZ = -12.6;
          this.phaseTimer = Math.max(2.6, 5.2 - this.save.night * 0.28 + latchBonus);
        }
      }
    } else if (this.motherPhase === 'fakeout') {
      // Glides right past the door crack to make your heart stop!
      this.motherX = THREE.MathUtils.damp(this.motherX, DOOR_CENTER.x, 2.2, dt);
      this.motherZ = -4.05;
      this.phaseTimer -= dt;
      this.stepAccum += dt;
      if (this.stepAccum >= 0.72) {
        this.stepAccum = 0;
        this.audio.playFootstep(this.motherX, 0.1, this.motherZ, 0.78, this.lv('latch'));
        this.vibrate(0.12, 0.08, 70);
      }
      if (this.phaseTimer <= 0) {
        this.motherPhase = 'patrol';
        this.patrolDir = Math.random() > 0.5 ? 1 : -1;
        this.phaseTimer = Math.max(3.8, 6.8 - this.save.night * 0.35 + latchBonus);
      }
    } else if (this.motherPhase === 'approaching') {
      const targetZ = -3.72;
      const moveSpeed = (2.15 + this.save.night * 0.22) * (1 - Math.min(0.24, this.lv('latch') * 0.035));
      this.motherZ = Math.min(targetZ, this.motherZ + moveSpeed * dt);
      this.motherX = THREE.MathUtils.damp(this.motherX, DOOR_CENTER.x, 5, dt);

      const prox = this.getMotherProximity();
      this.stepAccum += dt;
      const stepGap = Math.max(0.36, 0.85 - prox * 0.44);
      if (this.stepAccum >= stepGap) {
        this.stepAccum = 0;
        this.audio.playFootstep(this.motherX, 0.1, this.motherZ, 0.35 + prox * 0.65, this.lv('latch'));
        if (prox > 0.55) this.vibrate(0.14 * prox, 0.16 * prox, 75);
      }

      if (this.motherZ >= targetZ - 0.02) {
        this.motherPhase = 'listening';
        this.phaseTimer = Math.max(0.95, 1.85 - this.save.night * 0.12 + latchBonus);
        this.audio.playDoorKnobRattle(DOOR_CENTER.x + 0.35, 1.05, DOOR_CENTER.z);
        this.vibrate(0.28, 0.36, 120);
      }
    } else if (this.motherPhase === 'listening') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        this.motherPhase = 'checking';
        this.phaseTimer = Math.max(2.1, 2.85 + Math.random() * 0.9);
        this.audio.playDoorCreak(true, DOOR_CENTER.x - 0.4, 1.25, DOOR_CENTER.z);
        this.vibrate(0.2, 0.45, 180);
      }
    } else if (this.motherPhase === 'checking') {
      const openRate = Math.max(1.25, 2.35 - this.lv('latch') * 0.16);
      this.doorOpenAmt = Math.min(1, this.doorOpenAmt + dt * openRate);
      this.phaseTimer -= dt;

      // Slight grace margin from blanket upgrade
      const stealthThreshold = Math.max(0.4, 0.62 - this.lv('blanket') * 0.036);
      const caughtFlashlight = this.flashlightOn && this.doorOpenAmt > 0.22;
      const caughtAwake = this.doorOpenAmt > 0.46 && this.sleepBlend < stealthThreshold;

      if (caughtFlashlight) {
        this.triggerJumpscare('Tu linterna la alertó en cuanto abrió la puerta.');
        return;
      }
      if (caughtAwake) {
        this.triggerJumpscare('Te encontró despierto cuando revisó tu cuarto.');
        return;
      }

      if (this.phaseTimer <= 0) {
        this.motherPhase = 'leaving';
        this.phaseTimer = 2.6;
        this.audio.playDoorCreak(false, DOOR_CENTER.x - 0.4, 1.25, DOOR_CENTER.z);
        this.grantCheckReward();
      }
    } else if (this.motherPhase === 'leaving') {
      this.doorOpenAmt = Math.max(0, this.doorOpenAmt - dt * 1.9);
      this.motherZ = Math.max(-9.5, this.motherZ - dt * 1.85);
      this.phaseTimer -= dt;
      this.stepAccum += dt;
      if (this.stepAccum >= 0.78) {
        this.stepAccum = 0;
        this.audio.playFootstep(this.motherX, 0.1, this.motherZ, 0.42 * this.getMotherProximity(), this.lv('latch'));
      }
      if (this.phaseTimer <= 0) {
        this.motherPhase = 'patrol';
        this.motherX = Math.random() > 0.5 ? -4.4 : 4.4;
        this.patrolDir = this.motherX < 0 ? 1 : -1;
        this.phaseTimer = Math.max(4.4, 9.2 - this.save.night * 0.58 + latchBonus);
      }
    }
  }

  private grantCheckReward(): void {
    this.checksSurvived++;
    this.streak++;
    const mult = 1 + this.lv('veladora') * 0.18 + this.lv('nerves') * 0.16 + Math.min(0.6, (this.streak - 1) * 0.12);
    const reward = Math.round((45 + this.save.night * 22) * mult);
    this.save.money += reward;
    this.earnedThisNight += reward;
    this.lastReward = reward;
    this.save.totalChecksPassed++;
    this.sanity = Math.min(100, this.sanity + 14);
    persistSave(this.save);
    this.onSaveChange(this.cloneSave());
    this.audio.playRewardChime();
    this.showToast(`Cerró la puerta · +$${reward}`);
    this.emitHud();
  }

  private completeNight(): void {
    if (document.pointerLockElement) document.exitPointerLock();
    const bonus = Math.round((120 + this.save.night * 55) * (1 + this.lv('nerves') * 0.16));
    this.save.money += bonus;
    this.earnedThisNight += bonus;
    this.save.totalNightsSurvived++;
    this.save.night++;
    this.save.bestNight = Math.max(this.save.bestNight, this.save.night);
    persistSave(this.save);
    this.onSaveChange(this.cloneSave());
    this.audio.playNightClear();
    this.vibrate(0.2, 0.3, 250);
    this.screen = 'nightclear';
    this.flashlightOn = false;
    this.doorOpenAmt = 0;
    this.emitHud();
  }

  private triggerJumpscare(reason: string): void {
    if (document.pointerLockElement) document.exitPointerLock();
    this.gameOverReason = reason;
    this.motherPhase = 'lunge';
    this.screen = 'jumpscare';
    this.lungeTimer = 1.05;
    this.flashlightOn = false;
    this.audio.playJumpscare();
    this.vibrate(1.0, 1.0, 680);
    this.emitHud();
  }

  private updateSceneAndLighting(dt: number): void {
    if (!this.built) return;
    const b = this.built;
    const t = this.totalTime;

    // 1. Storm lightning through the bedroom window
    this.lightningTimer -= dt;
    if (this.lightningTimer <= 0) {
      this.lightningTimer = 18 + Math.random() * 24;
      this.lightningFlash = this.save.settings.reduceFlash ? 0.9 : 3.6;
      this.thunderDelay = 0.8 + Math.random() * 1.4;
    }
    if (this.lightningFlash > 0) {
      this.lightningFlash = Math.max(0, this.lightningFlash - dt * 6.5);
    }
    if (this.thunderDelay > 0) {
      this.thunderDelay -= dt;
      if (this.thunderDelay <= 0 && this.screen === 'playing') {
        this.audio.playThunder();
      }
    }
    b.lightningLight.intensity = this.lightningFlash;
    b.moonLight.intensity = 0.85 + Math.sin(t * 0.45) * 0.14;

    // 2. Veladora warm flickering flames
    const velPower = 1.55 + this.lv('veladora') * 0.35;
    const flicker = Math.sin(t * 9.3) * 0.16 + Math.sin(t * 17.7) * 0.08 + (Math.random() - 0.5) * 0.06;
    b.veladoraLight.intensity = velPower + flicker;
    b.veladoraFlames.forEach((flame, idx) => {
      flame.scale.set(1 + Math.sin(t * 13 + idx) * 0.1, 1 + Math.sin(t * 18 + idx * 2) * 0.22, 1);
    });

    // 3. Star projector rotating softly
    if (b.starDomeGroup.visible) {
      b.starDomeGroup.rotation.y += dt * 0.32;
      b.starProjectorLight.intensity = 0.55 + this.lv('nightlight') * 0.16 + Math.sin(t * 1.4) * 0.08;
    }

    // 4. Bedroom subtle environmental motion (curtains, mobile, dust, creepy bear head)
    b.curtainLeft.rotation.z = Math.sin(t * 1.1) * 0.045;
    b.curtainRight.rotation.z = Math.sin(t * 1.1 + 0.9) * 0.04;
    b.mobileGroup.rotation.y = Math.sin(t * 0.38) * 0.32;
    b.dustPoints.rotation.y = t * 0.02;
    // On night 2+ the stitched teddy bear subtly turns its head toward the player!
    const targetBearYaw = this.save.night >= 2 ? 0.45 + Math.sin(t * 0.5) * 0.08 : 0;
    b.teddyHead.rotation.y = THREE.MathUtils.damp(b.teddyHead.rotation.y, targetBearYaw, 1.5, dt);

    // 5. Door swing + light crack shadow blocker
    b.doorPivot.rotation.y = -this.doorOpenAmt * 1.32;
    const motherDistFromDoor = Math.abs(this.motherX - DOOR_CENTER.x) + Math.abs(this.motherZ - (DOOR_CENTER.z - 0.95));
    const shadowCoverage = THREE.MathUtils.clamp(1 - motherDistFromDoor / 2.2, 0, 1) * (1 - this.doorOpenAmt);
    (b.doorShadowBlocker.material as THREE.MeshBasicMaterial).opacity = shadowCoverage * 0.88;
    b.doorShadowBlocker.position.x = THREE.MathUtils.clamp(this.motherX, 0.28, 1.22);

    // 6. Hallway tungsten bulb strobes wildly as La Madre approaches beneath it
    const nearBulb = Math.abs(this.motherZ + 5.85) < 2.2 ? 1 : 0;
    const strobe =
      nearBulb && Math.sin(t * 31) > 0.35
        ? 0.28
        : this.motherPhase === 'checking' && Math.random() < 0.08
          ? 0.9
          : 1.0;
    b.hallBulbLight.intensity = (2.6 + this.doorOpenAmt * 0.9) * strobe;
    (b.hallBulbMesh.material as THREE.MeshBasicMaterial).color.setHex(strobe < 0.5 ? 0x5c3c1e : 0xffd085);
    b.hallSpillLight.intensity = 0.12 + this.doorOpenAmt * 4.4 * strobe;

    // 7. Position & animate La Madre
    const m = b.mother;
    m.root.position.set(this.motherX, 0, this.motherZ);

    // Face along travel direction or straight into the bedroom when checking
    if (this.motherPhase === 'patrol' || this.motherPhase === 'fakeout' || this.screen === 'menu') {
      const dir = this.screen === 'menu' ? this.menuGhostDir : this.patrolDir;
      this.motherTargetY = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    } else {
      this.motherTargetY = 0; // Face +Z straight into the child's room
    }
    m.root.rotation.y = THREE.MathUtils.damp(m.root.rotation.y, this.motherTargetY, 6, dt);

    // Walk sway + unsettling head tilt when peeking in
    const walking = this.motherPhase === 'patrol' || this.motherPhase === 'approaching' || this.motherPhase === 'fakeout';
    m.body.position.y = walking ? Math.abs(Math.sin(t * 5.6)) * 0.055 : Math.sin(t * 1.4) * 0.02;
    const peekTilt = this.motherPhase === 'checking' ? 0.34 + Math.sin(t * 2.2) * 0.07 : 0;
    m.head.rotation.z = THREE.MathUtils.damp(m.head.rotation.z, peekTilt, 5, dt);
    m.head.rotation.x = this.motherPhase === 'checking' ? 0.14 : 0;

    // Arms: left reaches around doorframe when checking; right holds taper candle aloft
    m.armLeft.rotation.x = THREE.MathUtils.damp(
      m.armLeft.rotation.x,
      this.motherPhase === 'checking' ? -1.15 : 0.05 * Math.sin(t * 4),
      5,
      dt,
    );
    m.armRight.rotation.x = THREE.MathUtils.damp(
      m.armRight.rotation.x,
      this.motherPhase === 'checking' || this.motherPhase === 'approaching' ? -0.92 : -0.45,
      4,
      dt,
    );
    m.candleLight.intensity = 1.15 + Math.sin(t * 15) * 0.25;
    m.candleFlame.scale.setScalar(0.9 + Math.sin(t * 21) * 0.16);

    // Subtle glowing eye intensity spike when opening door
    const eyeCol = this.motherPhase === 'checking' || this.motherPhase === 'lunge' ? 0xff3b5c : 0x7c1528;
    (m.eyeLeft.material as THREE.MeshBasicMaterial).color.setHex(eyeCol);
    (m.eyeRight.material as THREE.MeshBasicMaterial).color.setHex(eyeCol);

    // 8. Camera pose, breathing bob & woven cobija animation
    const cam = b.camera;
    const breathBob = this.isSleeping ? Math.sin(t * 1.55) * 0.022 : Math.sin(t * 2.3) * 0.012;
    cam.position.x = -0.92 + this.sleepBlend * 0.08;
    cam.position.y = 1.32 - this.sleepBlend * 0.56 + breathBob;
    cam.position.z = 1.65 - this.sleepBlend * 0.26;
    _tempEuler.set(
      this.currentPitch - this.sleepBlend * 0.26,
      this.currentYaw,
      this.isSleeping ? Math.sin(t * 0.9) * 0.02 : 0,
    );
    cam.quaternion.setFromEuler(_tempEuler);

    // Pull woven blanket visibly upward as player hides
    b.blanketGroup.position.y = 0.74 + this.sleepBlend * 0.22;
    b.blanketGroup.position.z = 0.68 + this.sleepBlend * 0.52;
    b.blanketGroup.rotation.x = this.sleepBlend * 0.36;

    // 9. Attach player flashlight SpotLight smoothly to camera direction
    cam.getWorldDirection(_fwd);
    _up.set(0, 1, 0).applyQuaternion(cam.quaternion);
    b.flashlight.position.copy(cam.position);
    b.flashlight.position.y -= 0.08;
    _spotTarget.copy(cam.position).addScaledVector(_fwd, 6.0);
    b.flashlightTarget.position.copy(_spotTarget);
    b.flashlight.intensity = this.flashlightOn ? 5.2 * (this.battery < 18 ? 0.55 + Math.random() * 0.45 : 1) : 0;

    // 10. Update Web Audio HRTF Listener orientation
    this.audio.updateListener(
      cam.position.x,
      cam.position.y,
      cam.position.z,
      _fwd.x,
      _fwd.y,
      _fwd.z,
      _up.x,
      _up.y,
      _up.z,
    );
  }

  private emitHud(): void {
    const progress = Math.min(1, this.nightElapsed / Math.max(1, this.nightDuration));
    const tension = this.screen === 'playing' ? Math.max(this.getMotherProximity() * 0.9, this.doorOpenAmt) : 0;
    this.onHudUpdate({
      screen: this.screen,
      night: this.save.night,
      money: this.save.money,
      earnedThisNight: this.earnedThisNight,
      bestNight: this.save.bestNight,
      hourLabel: formatHour(progress),
      hourProgress: progress,
      sanity: this.sanity,
      battery: this.battery,
      isSleeping: this.isSleeping,
      sleepBlend: this.sleepBlend,
      flashlightOn: this.flashlightOn,
      doorOpenAmt: this.doorOpenAmt,
      checksSurvived: this.checksSurvived,
      streak: this.streak,
      gamepadConnected: this.gamepadConnected,
      gamepadName: this.gamepadName,
      pointerLocked: this.pointerLocked,
      motherPhase: this.motherPhase,
      tension,
      gameOverReason: this.gameOverReason,
      toast: this.toast,
      lastReward: this.lastReward,
      audioReady: this.audio.isReady(),
      webglFallback: this.webglFallback,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.timeoutId);

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    window.removeEventListener('mousemove', this.handleMouseMoveLocked);
    window.removeEventListener('mouseup', this.handleMouseUp);
    window.removeEventListener('contextmenu', this.handleContextMenu);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
    this.container.removeEventListener('pointerdown', this.handlePointerDown);
    this.container.removeEventListener('mousedown', this.handleMouseDown);

    this.audio.dispose();
    this.built?.dispose();
    this.textures?.dispose();
    this.renderer?.dispose();
  }
}
