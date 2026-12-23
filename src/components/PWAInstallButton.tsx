import { Download, Smartphone } from 'lucide-react';
import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface PWAInstallButtonProps {
  compact?: boolean;
}

export function PWAInstallButton({ compact = false }: PWAInstallButtonProps) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [showGuide, setShowGuide] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: fullscreen)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(standalone);
    setIsIOS(/iphone|ipad|ipod/i.test(window.navigator.userAgent));

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setIsInstalled(true);
        setDeferredPrompt(null);
      }
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={
          compact
            ? 'inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-[#e6d6c3] bg-white/[0.06] border border-white/15 rounded-lg hover:bg-white/[0.12] transition-colors whitespace-nowrap shrink-0 cursor-pointer'
            : 'w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#e6d6c3] bg-white/[0.06] border border-white/15 rounded-lg hover:bg-white/[0.12] transition-colors whitespace-nowrap shrink-0 cursor-pointer'
        }
      >
        {deferredPrompt ? <Download className="w-3.5 h-3.5" /> : <Smartphone className="w-3.5 h-3.5" />}
        <span>{deferredPrompt ? 'Instalar en Android' : 'Instalar como App'}</span>
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-md bg-[#0e1017] border border-white/15 rounded-xl p-5 space-y-3 text-sm text-[#ddd4c8]">
            <h3 className="font-display text-lg font-bold text-[#e09f3e]">Instalar en modo horizontal</h3>
            {isIOS ? (
              <p className="text-xs leading-relaxed text-[#bdb3a6]">
                En Safari pulsa <strong>Compartir</strong> y elige <strong>Agregar a pantalla de inicio</strong> para abrirlo a pantalla completa.
              </p>
            ) : (
              <div className="space-y-2 text-xs leading-relaxed text-[#bdb3a6]">
                <p>
                  En Android Chrome abre el menú <strong>⋮</strong> y selecciona <strong>Instalar app</strong> o <strong>Agregar a la pantalla principal</strong>. Se ejecutará en pantalla completa horizontal y sin conexión.
                </p>
                <p className="text-[#9e9487]">
                  El proyecto también incluye configuración lista de Capacitor (<span className="font-mono text-[#e09f3e]">capacitor.config.json</span>) para compilar el APK nativo con Android Studio si lo deseas exportar.
                </p>
              </div>
            )}
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full py-2.5 rounded-lg bg-[#e09f3e] text-[#090a0f] text-xs font-bold hover:bg-[#eab354] transition-colors cursor-pointer"
            >
              Cerrar
            </button>
          </div>
        </div>
      )}
    </>
  );
}
