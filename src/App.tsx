import {
  Flashlight,
  Maximize2,
  Pause,
  RotateCw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { JumpscareCanvas } from './components/JumpscareCanvas';
import { HowToModal, SettingsModal, UpgradesModal } from './components/Modals';
import { PWAInstallButton } from './components/PWAInstallButton';
import { HorrorGameEngine } from './game/horrorEngine';
import {
  GameSettings,
  HudSnapshot,
  SaveData,
  UpgradeId,
  createDefaultSave,
  loadSave,
} from './game/types';

type ActiveModal = 'none' | 'upgrades' | 'settings' | 'howto';

const INITIAL_HUD: HudSnapshot = {
  screen: 'menu',
  night: 1,
  money: 0,
  earnedThisNight: 0,
  bestNight: 1,
  hourLabel: '12:00 AM',
  hourProgress: 0,
  sanity: 100,
  battery: 100,
  isSleeping: false,
  sleepBlend: 0,
  flashlightOn: false,
  doorOpenAmt: 0,
  checksSurvived: 0,
  streak: 0,
  gamepadConnected: false,
  gamepadName: '',
  pointerLocked: false,
  motherPhase: 'patrol',
  tension: 0,
  gameOverReason: '',
  toast: null,
  lastReward: null,
  audioReady: false,
  webglFallback: false,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<HorrorGameEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [save, setSave] = useState<SaveData>(() => loadSave() || createDefaultSave());
  const [modal, setModal] = useState<ActiveModal>('none');
  const [isTouchDevice, setIsTouchDevice] = useState(false);

  useEffect(() => {
    setIsTouchDevice('ontouchstart' in window || navigator.maxTouchPoints > 0);
  }, []);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const engine = new HorrorGameEngine(
      el,
      (snapshot) => setHud(snapshot),
      (nextSave) => setSave(nextSave),
    );
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const hasProgress = save.money > 0 || save.night > 1 || save.totalChecksPassed > 0;
  const showTouchControls =
    hud.screen === 'playing' &&
    (save.settings.touchMode === 'on' || (save.settings.touchMode === 'auto' && isTouchDevice));

  const lidScale = Math.min(0.51, hud.sleepBlend * 0.51);

  const handleStart = (reset: boolean) => {
    setModal('none');
    engineRef.current?.requestLandscapeFullscreen();
    engineRef.current?.startNight(reset);
  };

  const handleUpdateSettings = (partial: Partial<GameSettings>) => {
    engineRef.current?.updateSettings(partial);
  };

  const handleBuy = (id: UpgradeId) => {
    engineRef.current?.buyUpgrade(id);
  };

  const handleOpenModalFromPlay = (next: ActiveModal) => {
    if (hud.screen === 'playing') {
      engineRef.current?.setPaused(true);
    }
    setModal(next);
  };

  return (
    <div className="relative w-full h-[100dvh] overflow-hidden bg-[#05060b] text-[#f1ece6]">
      {/* Isolated WebGL mount container */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Graceful non-WebGL fallback */}
      {hud.webglFallback && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-gradient-to-b from-[#070912] via-[#130d12] to-[#05060b]">
          <div className="max-w-md px-6 text-center space-y-2">
            <h2 className="font-display text-2xl font-bold text-[#e09f3e]">Duerme o te castigará</h2>
            <p className="text-xs text-[#b5aba0]">
              WebGL no está disponible en este navegador. Habilita la aceleración por hardware para ver la escena 3D en tiempo real.
            </p>
          </div>
        </div>
      )}

      {/* Atmospheric radial vignette (no backdrop-blur over WebGL) */}
      <div
        className="absolute inset-0 pointer-events-none z-10"
        style={{
          background:
            'radial-gradient(ellipse at center, transparent 36%, rgba(4, 4, 9, 0.72) 78%, rgba(2, 2, 5, 0.94) 100%)',
          opacity: Math.min(1, 0.78 + hud.tension * 0.22 + hud.sleepBlend * 0.18),
        }}
      />

      {/* Compositor-only smooth eyelids when sleeping */}
      <div
        className="fixed top-0 left-0 w-full h-full bg-[#020205] z-10 pointer-events-none origin-top transition-transform duration-100"
        style={{ transform: `scaleY(${lidScale})` }}
      />
      <div
        className="fixed bottom-0 left-0 w-full h-full bg-[#020205] z-10 pointer-events-none origin-bottom transition-transform duration-100"
        style={{ transform: `scaleY(${lidScale})` }}
      />

      {/* Non-blocking portrait orientation hint for small phones */}
      <div className="portrait-rotate-notice fixed top-3 left-1/2 -translate-x-1/2 z-50 px-3.5 py-2 rounded-lg bg-[#19120b]/95 border border-[#e09f3e]/45 text-[#f3d19a] text-xs font-medium items-center gap-2 pointer-events-none whitespace-nowrap">
        <RotateCw className="w-3.5 h-3.5" />
        <span>Gira a horizontal para mejor experiencia</span>
      </div>

      {/* Subtle transient event toast */}
      {hud.toast && hud.screen !== 'jumpscare' && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-lg bg-[#0b0c12]/90 border border-white/15 text-xs font-semibold text-[#e6c992] pointer-events-none whitespace-nowrap">
          {hud.toast}
        </div>
      )}

      {/* IN-GAME MINIMAL LANDSCAPE HUD */}
      {hud.screen === 'playing' && (
        <>
          <header className="fixed top-0 left-0 right-0 z-20 flex items-center justify-between gap-4 px-4 py-3 pointer-events-none">
            {/* Left cluster: Night · Clock · Money · Nerves */}
            <div className="flex items-center gap-4 bg-[#08090f]/80 border border-white/10 rounded-lg px-3.5 py-2 pointer-events-auto">
              <div className="flex items-baseline gap-2.5 text-xs whitespace-nowrap">
                <span className="font-mono tabular-nums font-bold text-[#e09f3e]">
                  Noche {hud.night}
                </span>
                <span className="text-white/25" aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-[#f1ece6] font-semibold">
                  {hud.hourLabel}
                </span>
                <span className="text-white/25" aria-hidden="true">·</span>
                <span className="font-mono tabular-nums font-semibold text-[#98c9a3]">
                  ${hud.money}
                </span>
              </div>

              <div className="hidden sm:flex items-center gap-2 w-28">
                <span className="text-[11px] text-[#a59b90]">Nervios</span>
                <div className="flex-1 h-1.5 rounded-full bg-white/15 overflow-hidden">
                  <div
                    className={`h-full transition-transform duration-150 origin-left ${
                      hud.sanity < 30 ? 'bg-[#d94848]' : 'bg-[#e09f3e]'
                    }`}
                    style={{ transform: `scaleX(${Math.max(0, hud.sanity / 100)})` }}
                  />
                </div>
              </div>
            </div>

            {/* Right cluster: state text + quick utility buttons */}
            <div className="flex items-center gap-2 pointer-events-auto">
              <div className="hidden md:flex items-center gap-2.5 px-3 py-2 text-xs text-[#cfc6ba] bg-[#08090f]/80 border border-white/10 rounded-lg whitespace-nowrap">
                <span className={hud.isSleeping ? 'text-[#98c9a3] font-semibold' : 'text-[#e6c992] font-semibold'}>
                  {hud.isSleeping ? 'Durmiendo' : 'Despierto'}
                </span>
                <span className="text-white/25" aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-[#a59b90]">
                  Luz {Math.round(hud.battery)}%
                </span>
                {hud.gamepadConnected && (
                  <>
                    <span className="text-white/25" aria-hidden="true">·</span>
                    <span className="text-[#c8b5a0]">Mando</span>
                  </>
                )}
              </div>

              <button
                type="button"
                aria-label={save.settings.musicEnabled ? 'Silenciar música' : 'Activar música'}
                onClick={() => handleUpdateSettings({ musicEnabled: !save.settings.musicEnabled })}
                className="p-2 rounded-lg bg-[#08090f]/85 border border-white/10 hover:bg-white/10 text-[#e6dfd6] cursor-pointer"
              >
                {save.settings.musicEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-[#a59b90]" />}
              </button>

              <button
                type="button"
                aria-label="Pantalla completa horizontal"
                onClick={() => engineRef.current?.requestLandscapeFullscreen()}
                className="hidden sm:inline-flex p-2 rounded-lg bg-[#08090f]/85 border border-white/10 hover:bg-white/10 text-[#e6dfd6] cursor-pointer"
              >
                <Maximize2 className="w-4 h-4" />
              </button>

              <button
                type="button"
                aria-label="Pausa"
                onClick={() => engineRef.current?.setPaused(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#08090f]/85 border border-white/10 hover:bg-white/10 text-xs font-semibold text-[#f1ece6] cursor-pointer whitespace-nowrap"
              >
                <Pause className="w-3.5 h-3.5" />
                <span>Pausa</span>
              </button>
            </div>
          </header>

          {/* Subtle bottom-left desktop control hint */}
          {!showTouchControls && (
            <div className="fixed bottom-4 left-4 z-20 flex items-center gap-3 text-[11px] text-[#a89e93] bg-[#08090f]/70 border border-white/10 rounded-lg px-3 py-1.5 pointer-events-none whitespace-nowrap">
              <span>Arrastra o WASD para mirar</span>
              <span className="text-white/25" aria-hidden="true">·</span>
              <span>Mantén Espacio para dormir</span>
              <span className="text-white/25" aria-hidden="true">·</span>
              <span>F linterna</span>
            </div>
          )}

          {/* Bottom-right desktop quick action buttons (optional mouse play) */}
          {!showTouchControls && (
            <div className="fixed bottom-4 right-4 z-20 flex items-center gap-2">
              <button
                type="button"
                onClick={() => engineRef.current?.toggleFlashlight()}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  hud.flashlightOn
                    ? 'bg-[#d8e6f5] text-[#090b10] border-white/40'
                    : 'bg-[#08090f]/85 text-[#e6dfd6] border-white/15 hover:bg-white/10'
                }`}
              >
                <Flashlight className="w-3.5 h-3.5" />
                <span>Linterna</span>
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  engineRef.current?.setTouchSleep(true);
                }}
                onPointerUp={() => engineRef.current?.setTouchSleep(false)}
                onPointerLeave={() => engineRef.current?.setTouchSleep(false)}
                onPointerCancel={() => engineRef.current?.setTouchSleep(false)}
                className={`px-5 py-2.5 rounded-lg border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  hud.isSleeping
                    ? 'bg-[#314a39] text-[#dff5e4] border-[#78b387]/50'
                    : 'bg-[#e09f3e] text-[#0b0c12] border-[#f2c170]/50 hover:bg-[#eab354]'
                }`}
              >
                {hud.isSleeping ? 'Escondido' : 'Dormir'}
              </button>
            </div>
          )}

          {/* Landscape Touch Controls for Android / Mobile */}
          {showTouchControls && (
            <div className="fixed bottom-4 left-4 right-4 z-20 flex items-end justify-between pointer-events-none">
              <div className="text-[11px] text-[#c7bdb1] bg-[#08090f]/75 border border-white/10 rounded-lg px-3 py-1.5 whitespace-nowrap">
                Desliza para mirar · Nervios {Math.round(hud.sanity)}%
              </div>

              <div className="flex flex-col items-end gap-2.5 pointer-events-auto">
                <button
                  type="button"
                  onClick={() => engineRef.current?.toggleFlashlight()}
                  className={`inline-flex items-center gap-2 px-4 py-3 rounded-xl border text-xs font-bold min-h-[44px] cursor-pointer ${
                    hud.flashlightOn
                      ? 'bg-[#d8e6f5] text-[#090b10] border-white/50'
                      : 'bg-[#08090f]/85 text-[#e6dfd6] border-white/20'
                  }`}
                >
                  <Flashlight className="w-4 h-4" />
                  <span>Linterna {Math.round(hud.battery)}%</span>
                </button>

                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    engineRef.current?.setTouchSleep(true);
                  }}
                  onPointerUp={() => engineRef.current?.setTouchSleep(false)}
                  onPointerLeave={() => engineRef.current?.setTouchSleep(false)}
                  onPointerCancel={() => engineRef.current?.setTouchSleep(false)}
                  className={`min-w-[148px] min-h-[60px] px-6 py-4 rounded-xl border-2 text-sm font-bold tracking-wide cursor-pointer ${
                    hud.isSleeping
                      ? 'bg-[#2c4734] text-[#e1f6e6] border-[#78b387]/70'
                      : 'bg-[#e09f3e]/95 text-[#090a0f] border-[#f4c676]/80'
                  }`}
                >
                  {hud.isSleeping ? 'Durmiendo' : 'Dormir'}
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* LIVE 3D TITLE SCREEN (Left-anchored scrim so doorway & candle breathe on right) */}
      {hud.screen === 'menu' && modal === 'none' && (
        <main className="fixed inset-0 z-20 flex items-center bg-gradient-to-r from-[#04050a]/95 via-[#04050a]/72 to-transparent p-6 sm:p-10 lg:p-14">
          <div className="w-full max-w-md space-y-5">
            <div className="space-y-2.5">
              <p className="text-xs text-[#c8a773] tracking-wide">
                Terror 3D · Audio espacial · Horizontal
              </p>
              <h1
                className="font-display font-bold text-[#f4efe9] leading-[1.08]"
                style={{ fontSize: 'clamp(2.1rem, 4.4vw, 3.6rem)', textWrap: 'balance' }}
              >
                Duerme o te castigará
              </h1>
              <p className="text-xs sm:text-sm text-[#bfb5a8] leading-relaxed max-w-[42ch]">
                No puedes salir de tu cuarto. Ella recorre el pasillo largo sin avisar. Cuando abra la puerta, finge dormir bajo la cobija.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#a99f93]">
              <span>
                Mejor noche <strong className="font-mono tabular-nums text-[#f1ece6]">{save.bestNight}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Dinero <strong className="font-mono tabular-nums text-[#98c9a3]">${save.money}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>Usa audífonos</span>
            </div>

            <div className="flex flex-col gap-2.5 max-w-[300px]">
              <button
                type="button"
                onClick={() => handleStart(false)}
                className="w-full py-3 px-5 rounded-lg bg-[#e09f3e] hover:bg-[#eab354] text-[#0b0c12] text-sm font-bold transition-colors cursor-pointer"
              >
                {hasProgress ? `Continuar · Noche ${save.night}` : 'Jugar'}
              </button>

              {hasProgress && (
                <button
                  type="button"
                  onClick={() => handleStart(true)}
                  className="w-full py-2.5 px-5 rounded-lg bg-white/[0.06] border border-white/15 hover:bg-white/[0.12] text-xs font-semibold text-[#e6dfd6] transition-colors cursor-pointer"
                >
                  Nueva partida
                </button>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    engineRef.current?.unlockAudio();
                    setModal('upgrades');
                  }}
                  className="py-2.5 px-3 rounded-lg bg-white/[0.06] border border-white/12 hover:bg-white/[0.12] text-xs font-semibold text-[#f1ece6] transition-colors cursor-pointer"
                >
                  Mejoras
                </button>
                <button
                  type="button"
                  onClick={() => {
                    engineRef.current?.unlockAudio();
                    setModal('settings');
                  }}
                  className="py-2.5 px-3 rounded-lg bg-white/[0.06] border border-white/12 hover:bg-white/[0.12] text-xs font-semibold text-[#f1ece6] transition-colors cursor-pointer"
                >
                  Ajustes
                </button>
              </div>

              <div className="flex items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    engineRef.current?.unlockAudio();
                    setModal('howto');
                  }}
                  className="flex-1 py-2 px-3 rounded-lg text-xs font-medium text-[#b5aba0] hover:text-[#f1ece6] transition-colors cursor-pointer text-left"
                >
                  Cómo jugar
                </button>
                <PWAInstallButton compact />
              </div>
            </div>
          </div>
        </main>
      )}

      {/* PAUSE MODAL */}
      {hud.screen === 'paused' && modal === 'none' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-xs bg-[#0c0d14] border border-white/15 rounded-xl p-5 space-y-2.5 text-center">
            <h2 className="font-display text-2xl font-bold text-[#f1ece6]">Pausa</h2>
            <p className="text-xs text-[#a59b90] pb-1 font-mono tabular-nums">
              Noche {hud.night} · {hud.hourLabel} · ${hud.money}
            </p>
            <button
              type="button"
              onClick={() => engineRef.current?.setPaused(false)}
              className="w-full py-2.5 rounded-lg bg-[#e09f3e] text-[#0b0c12] text-sm font-bold hover:bg-[#eab354] cursor-pointer"
            >
              Reanudar
            </button>
            <button
              type="button"
              onClick={() => handleOpenModalFromPlay('upgrades')}
              className="w-full py-2.5 rounded-lg bg-white/[0.06] border border-white/12 text-xs font-semibold text-[#f1ece6] hover:bg-white/[0.12] cursor-pointer"
            >
              Mejoras
            </button>
            <button
              type="button"
              onClick={() => handleOpenModalFromPlay('settings')}
              className="w-full py-2.5 rounded-lg bg-white/[0.06] border border-white/12 text-xs font-semibold text-[#f1ece6] hover:bg-white/[0.12] cursor-pointer"
            >
              Ajustes y audio
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.returnToMenu()}
              className="w-full py-2.5 rounded-lg bg-[#38181b]/70 border border-[#7c2f36]/60 text-xs font-semibold text-[#f0b4b4] hover:bg-[#4b2024] cursor-pointer"
            >
              Volver al menú
            </button>
          </div>
        </div>
      )}

      {/* NIGHT CLEAR MODAL (6:00 AM survived!) */}
      {hud.screen === 'nightclear' && modal === 'none' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/82 p-4">
          <div className="w-full max-w-md bg-[#0c0d14] border border-[#e09f3e]/40 rounded-xl p-6 text-center space-y-4">
            <p className="text-xs font-mono text-[#e09f3e]">6:00 AM</p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#f4efe9]">
              Sobreviviste la noche
            </h2>
            <p className="text-xs text-[#b5aba0]">
              Ganaste <strong className="font-mono tabular-nums text-[#98c9a3]">${hud.earnedThisNight}</strong> y desbloqueaste la Noche {hud.night}.
            </p>
            <div className="flex items-center justify-center gap-6 py-2 border-y border-white/10 text-xs">
              <div>
                <div className="text-[#9b9187]">Revisiones</div>
                <div className="font-mono tabular-nums text-base font-bold text-[#f1ece6]">{hud.checksSurvived}</div>
              </div>
              <div>
                <div className="text-[#9b9187]">Dinero total</div>
                <div className="font-mono tabular-nums text-base font-bold text-[#98c9a3]">${hud.money}</div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setModal('upgrades')}
                className="py-2.5 rounded-lg bg-white/[0.06] border border-white/15 text-xs font-semibold text-[#f1ece6] hover:bg-white/[0.12] cursor-pointer"
              >
                Mejoras
              </button>
              <button
                type="button"
                onClick={() => handleStart(false)}
                className="py-2.5 rounded-lg bg-[#e09f3e] text-[#0b0c12] text-xs font-bold hover:bg-[#eab354] cursor-pointer"
              >
                Noche {hud.night}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* GAME OVER MODAL */}
      {hud.screen === 'gameover' && modal === 'none' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/86 p-4">
          <div className="w-full max-w-md bg-[#0e090c] border border-[#7f2a31]/65 rounded-xl p-6 text-center space-y-4">
            <p className="text-xs text-[#e07a82]">Castigo</p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#f4efe9]">
              Te vio despierto
            </h2>
            <p className="text-xs text-[#c2b3b5] leading-relaxed">{hud.gameOverReason}</p>
            <div className="flex items-center justify-center gap-6 py-2 border-y border-white/10 text-xs">
              <div>
                <div className="text-[#9f9193]">Noche</div>
                <div className="font-mono tabular-nums text-base font-bold text-[#e09f3e]">{hud.night}</div>
              </div>
              <div>
                <div className="text-[#9f9193]">Dinero guardado</div>
                <div className="font-mono tabular-nums text-base font-bold text-[#98c9a3]">${hud.money}</div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setModal('upgrades')}
                className="py-2.5 rounded-lg bg-white/[0.06] border border-white/15 text-xs font-semibold text-[#f1ece6] hover:bg-white/[0.12] cursor-pointer"
              >
                Mejoras
              </button>
              <button
                type="button"
                onClick={() => handleStart(false)}
                className="py-2.5 rounded-lg bg-[#e09f3e] text-[#0b0c12] text-xs font-bold hover:bg-[#eab354] cursor-pointer"
              >
                Reintentar noche
              </button>
            </div>
            <button
              type="button"
              onClick={() => engineRef.current?.returnToMenu()}
              className="text-xs text-[#a39496] hover:text-[#f1ece6] cursor-pointer"
            >
              Volver al menú principal
            </button>
          </div>
        </div>
      )}

      {/* SUB-MODALS */}
      {modal === 'upgrades' && (
        <UpgradesModal save={save} onBuy={handleBuy} onClose={() => setModal('none')} />
      )}
      {modal === 'settings' && (
        <SettingsModal
          settings={save.settings}
          onUpdate={handleUpdateSettings}
          onTestAudio={() => engineRef.current?.testSpatialAudio()}
          onResetSave={() => engineRef.current?.resetSaveData()}
          onClose={() => setModal('none')}
        />
      )}
      {modal === 'howto' && <HowToModal onClose={() => setModal('none')} />}

      {/* FULLSCREEN PROCEDURAL JUMPSCARE */}
      <JumpscareCanvas
        active={hud.screen === 'jumpscare'}
        reduceFlash={save.settings.reduceFlash}
      />
    </div>
  );
}
