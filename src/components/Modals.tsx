import { Headphones, RotateCcw, Volume2, X } from 'lucide-react';
import { GameSettings, SaveData, UPGRADES, UpgradeId, getUpgradeCost } from '../game/types';
import { PWAInstallButton } from './PWAInstallButton';

interface UpgradesModalProps {
  save: SaveData;
  onBuy: (id: UpgradeId) => void;
  onClose: () => void;
}

export function UpgradesModal({ save, onBuy, onClose }: UpgradesModalProps) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-3 sm:p-5">
      <div className="w-full max-w-4xl max-h-[90dvh] bg-[#0c0d14] border border-white/15 rounded-xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-white/10">
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#f1ece6]">Mejoras</h2>
            <span className="text-xs text-[#a59b90]">
              Cuarto y personaje · Disponible:{' '}
              <strong className="font-mono tabular-nums text-[#d8b46d]">${save.money}</strong>
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar mejoras"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-xs font-semibold text-[#e6dfd6] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <X className="w-3.5 h-3.5" />
            <span>Cerrar</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto subtle-scroll p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {UPGRADES.map((u) => {
            const curLv = save.upgrades[u.id] || 0;
            const maxed = curLv >= u.maxLv;
            const cost = getUpgradeCost(u, curLv);
            const canBuy = !maxed && save.money >= cost;

            return (
              <div
                key={u.id}
                className="flex flex-col justify-between gap-3 p-4 rounded-lg bg-white/[0.035] border border-white/10"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-[#a59b90]">
                    <span>{u.group}</span>
                    <span className="font-mono tabular-nums">
                      Nv. {curLv}/{u.maxLv}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-[#f1ece6] leading-snug">{u.name}</h3>
                  <p className="text-xs text-[#a59b90] leading-relaxed">{u.desc}</p>
                  <div className="pt-1 flex gap-1" aria-label={`Nivel ${curLv} de ${u.maxLv}`}>
                    {Array.from({ length: u.maxLv }).map((_, i) => (
                      <span
                        key={i}
                        className={`h-1 flex-1 rounded-sm ${i < curLv ? 'bg-[#e09f3e]' : 'bg-white/10'}`}
                      />
                    ))}
                  </div>
                  <p className="text-[11px] text-[#c8a773] pt-0.5">{u.effectLabel}</p>
                </div>

                <button
                  type="button"
                  disabled={!canBuy}
                  onClick={() => onBuy(u.id)}
                  className={`w-full py-2.5 px-3 rounded-lg text-xs font-bold transition-colors whitespace-nowrap tabular-nums ${
                    maxed
                      ? 'bg-[#2a3b2e] text-[#b9dfc1] cursor-default'
                      : canBuy
                        ? 'bg-[#e09f3e] text-[#0b0c12] hover:bg-[#eab354] cursor-pointer'
                        : 'bg-white/[0.05] text-[#6d665f] cursor-not-allowed'
                  }`}
                >
                  {maxed ? 'Nivel máximo' : `Mejorar · $${cost}`}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

interface SettingsModalProps {
  settings: GameSettings;
  onUpdate: (partial: Partial<GameSettings>) => void;
  onTestAudio: () => void;
  onResetSave: () => void;
  onClose: () => void;
}

export function SettingsModal({
  settings,
  onUpdate,
  onTestAudio,
  onResetSave,
  onClose,
}: SettingsModalProps) {
  const toggleRow = (label: string, hint: string, active: boolean, onToggle: () => void) => (
    <div className="flex items-center justify-between gap-3 py-2.5 border-b border-white/[0.07]">
      <div className="min-w-0">
        <div className="text-xs font-semibold text-[#f1ece6]">{label}</div>
        <div className="text-[11px] text-[#9b9187]">{hint}</div>
      </div>
      <button
        type="button"
        onClick={onToggle}
        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors shrink-0 whitespace-nowrap cursor-pointer ${
          active ? 'bg-[#e09f3e] text-[#090a0f]' : 'bg-white/[0.08] text-[#bcb2a7] hover:bg-white/[0.14]'
        }`}
      >
        {active ? 'Activado' : 'Desactivado'}
      </button>
    </div>
  );

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-3 sm:p-5">
      <div className="w-full max-w-3xl max-h-[90dvh] bg-[#0c0d14] border border-white/15 rounded-xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-white/10">
          <h2 className="font-display text-lg sm:text-xl font-bold text-[#f1ece6]">Ajustes y Audio</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ajustes"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-xs font-semibold text-[#e6dfd6] cursor-pointer whitespace-nowrap shrink-0"
          >
            <X className="w-3.5 h-3.5" />
            <span>Cerrar</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto subtle-scroll p-5 grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-4">
            <h3 className="text-xs font-bold text-[#c8a773] flex items-center gap-2">
              <Volume2 className="w-3.5 h-3.5" />
              Mezcla de sonido
            </h3>

            {[
              { label: 'Volumen general', value: settings.master, key: 'master' as const },
              { label: 'Música y ambiente', value: settings.music, key: 'music' as const },
              { label: 'Pasos y efectos', value: settings.sfx, key: 'sfx' as const },
            ].map((item) => (
              <label key={item.key} className="block space-y-1.5">
                <div className="flex justify-between text-xs text-[#cfc6ba]">
                  <span>{item.label}</span>
                  <span className="font-mono tabular-nums">{Math.round(item.value * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(item.value * 100)}
                  onChange={(e) => onUpdate({ [item.key]: Number(e.target.value) / 100 })}
                  className="horror-slider w-full"
                />
              </label>
            ))}

            <label className="block space-y-1.5 pt-1">
              <div className="flex justify-between text-xs text-[#cfc6ba]">
                <span>Sensibilidad de cámara</span>
                <span className="font-mono tabular-nums">{settings.sensitivity.toFixed(1)}×</span>
              </div>
              <input
                type="range"
                min={40}
                max={200}
                value={Math.round(settings.sensitivity * 100)}
                onChange={(e) => onUpdate({ sensitivity: Number(e.target.value) / 100 })}
                className="horror-slider w-full"
              />
            </label>

            <button
              type="button"
              onClick={onTestAudio}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-white/[0.06] border border-white/15 hover:bg-white/[0.12] text-xs font-semibold text-[#f1ece6] cursor-pointer"
            >
              <Headphones className="w-3.5 h-3.5 text-[#e09f3e]" />
              <span>Probar audio espacial 3D</span>
            </button>
          </div>

          <div className="space-y-1">
            {toggleRow(
              'Audio espacial HRTF',
              'Recomendado con audífonos para ubicar los pasos.',
              settings.spatial3D,
              () => onUpdate({ spatial3D: !settings.spatial3D }),
            )}
            {toggleRow(
              'Música ambiental',
              'Cajita musical y tensión sonora de fondo.',
              settings.musicEnabled,
              () => onUpdate({ musicEnabled: !settings.musicEnabled }),
            )}
            {toggleRow(
              'Invertir eje vertical',
              'Invierte arriba y abajo al mirar.',
              settings.invertY,
              () => onUpdate({ invertY: !settings.invertY }),
            )}
            {toggleRow(
              'Vibración de mando',
              'Pulsos en pasos cercanos y puerta.',
              settings.haptics,
              () => onUpdate({ haptics: !settings.haptics }),
            )}
            {toggleRow(
              'Reducir destellos',
              'Suaviza el flash de rayos y susto.',
              settings.reduceFlash,
              () => onUpdate({ reduceFlash: !settings.reduceFlash }),
            )}

            <div className="flex items-center justify-between gap-3 py-2.5 border-b border-white/[0.07]">
              <div>
                <div className="text-xs font-semibold text-[#f1ece6]">Controles táctiles</div>
                <div className="text-[11px] text-[#9b9187]">Botones de Dormir y Linterna.</div>
              </div>
              <div className="flex items-center gap-1 bg-white/[0.06] p-0.5 rounded-lg shrink-0">
                {(['auto', 'on', 'off'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onUpdate({ touchMode: m })}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                      settings.touchMode === m ? 'bg-[#e09f3e] text-[#090a0f]' : 'text-[#bdb3a6]'
                    }`}
                  >
                    {m === 'auto' ? 'Auto' : m === 'on' ? 'Sí' : 'No'}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-4 flex flex-col gap-2">
              <PWAInstallButton />
              <button
                type="button"
                onClick={onResetSave}
                className="inline-flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-semibold text-[#df9696] bg-[#36171a]/60 hover:bg-[#4c1e23] transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reiniciar progreso guardado</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

interface HowToModalProps {
  onClose: () => void;
}

export function HowToModal({ onClose }: HowToModalProps) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-3 sm:p-5">
      <div className="w-full max-w-2xl max-h-[90dvh] bg-[#0c0d14] border border-white/15 rounded-xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-white/10">
          <h2 className="font-display text-lg sm:text-xl font-bold text-[#f1ece6]">Cómo jugar</h2>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-xs font-semibold text-[#e6dfd6] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>Cerrar</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto subtle-scroll p-5 grid grid-cols-1 md:grid-cols-2 gap-5 text-xs text-[#c7bdb1] leading-relaxed">
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-[#e09f3e]">Reglas de supervivencia</h3>
            <p>
              No puedes salir de tu cuarto. Ella recorre el pasillo largo en silencio y sin aviso previo.
            </p>
            <p>
              <strong className="text-[#f1ece6]">Usa audífonos:</strong> escucha los pasos cruzando el pasillo, la sombra bajo la puerta y el parpadeo del foco.
            </p>
            <p>
              Cuando oigas girar la perilla, mantén presionado <strong className="text-[#f1ece6]">Dormir</strong> para esconderte bajo la cobija. Si te encuentra despierto o con la linterna encendida, recibirás el castigo.
            </p>
            <p>
              Aguanta hasta las <strong className="text-[#f1ece6]">6:00 AM</strong>. Cada revisión superada te da dinero para mejorar tu cuarto y tus nervios.
            </p>
          </div>

          <div className="space-y-2.5">
            <h3 className="text-sm font-bold text-[#e09f3e]">Controles compatibles</h3>
            <div className="py-2 border-b border-white/[0.07]">
              <strong className="text-[#f1ece6]">Teclado:</strong> WASD o Flechas para mirar · Espacio, Shift o E para dormir · F linterna · P o Esc pausa · M música.
            </div>
            <div className="py-2 border-b border-white/[0.07]">
              <strong className="text-[#f1ece6]">Ratón:</strong> Arrastra para mirar (o usa bloquear puntero) · Clic derecho para dormir.
            </div>
            <div className="py-2 border-b border-white/[0.07]">
              <strong className="text-[#f1ece6]">Táctil horizontal:</strong> Desliza en la pantalla para mirar · Mantén el botón Dormir con el pulgar derecho.
            </div>
            <div className="py-2">
              <strong className="text-[#f1ece6]">Gamepad:</strong> Sticks para mirar · A, B o gatillos para dormir · X o RB linterna · Start pausa.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
