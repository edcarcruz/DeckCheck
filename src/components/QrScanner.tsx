import { useEffect, useRef, useState } from 'react';
import { Camera, CameraOff, Loader2, RefreshCw, X } from 'lucide-react';
import { cameraAvailable, cameraFailure, createDecoder, type CameraFailure } from '../utils/qrScan';
import { extractSyncCode } from '../utils/sync';

const MESSAGES: Record<CameraFailure, { title: string; body: string; retry: boolean }> = {
  unsupported: {
    title: 'Camera isn’t available here',
    body: 'This browser can’t open the camera on this page. Type the code in instead, or open the join link from your camera app.',
    retry: false,
  },
  denied: {
    title: 'Camera access is blocked',
    body: 'Allow camera access for this site in your browser or phone settings, then try again. You can always type the code in instead.',
    retry: true,
  },
  'no-camera': { title: 'No camera found', body: 'This device doesn’t seem to have a camera. Type the code in instead.', retry: false },
  busy: {
    title: 'Camera is in use',
    body: 'Another app or tab is using the camera. Close it and try again.',
    retry: true,
  },
  stopped: { title: 'Camera stopped', body: 'The camera was interrupted. Try again.', retry: true },
  other: { title: 'Couldn’t start the camera', body: 'Something went wrong opening the camera. Try again, or type the code in instead.', retry: true },
};

const SCAN_INTERVAL_MS = 150;

/**
 * Full-screen camera view that reads a DeckCheck sync QR code. Calls `onCode` once with a valid code, then
 * the parent closes it, which stops the camera. Nothing is recorded or uploaded: frames are decoded in memory.
 */
export function QrScanner({ onCode, onClose }: { onCode: (code: string) => void; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<'starting' | 'scanning' | CameraFailure>('starting');
  const [hint, setHint] = useState<string | null>(null);
  const onCodeRef = useRef(onCode);
  onCodeRef.current = onCode;
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let stopped = false;
    let stream: MediaStream | null = null;
    let timer = 0;
    let hintTimer = 0;
    const stop = () => {
      stopped = true;
      window.clearTimeout(timer);
      window.clearTimeout(hintTimer);
      stream?.getTracks().forEach((t) => t.stop());
      if (videoRef.current) videoRef.current.srcObject = null;
    };
    setStatus('starting');
    setHint(null);

    (async () => {
      if (!cameraAvailable()) {
        setStatus('unsupported');
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (stopped) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();
        stream.getVideoTracks()[0]?.addEventListener('ended', () => {
          if (!stopped) {
            stop();
            setStatus('stopped');
          }
        });
        const decode = await createDecoder();
        if (stopped) return;
        setStatus('scanning');

        const tick = async () => {
          if (stopped) return;
          try {
            if (video.readyState >= 2) {
              const text = await decode(video);
              if (text && !stopped) {
                const code = extractSyncCode(text);
                if (code) {
                  stop();
                  navigator.vibrate?.(30);
                  onCodeRef.current(code);
                  return;
                }
                setHint('That QR code isn’t a DeckCheck sync code.');
                window.clearTimeout(hintTimer);
                hintTimer = window.setTimeout(() => setHint(null), 2500);
              }
            }
          } catch {
            /* a bad frame: just try the next one */
          }
          if (!stopped) timer = window.setTimeout(tick, SCAN_INTERVAL_MS);
        };
        void tick();
      } catch (err) {
        if (!stopped) setStatus(cameraFailure(err));
      }
    })();

    return stop;
  }, [attempt]);

  useEffect(() => {
    closeRef.current?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const failed = status !== 'starting' && status !== 'scanning';
  const msg = failed ? MESSAGES[status] : null;

  return (
    <div className="fixed inset-0 z-[70] bg-black" role="dialog" aria-modal="true" aria-label="Scan sync QR code">
      <video ref={videoRef} className={`absolute inset-0 h-full w-full object-cover ${failed ? 'hidden' : ''}`} playsInline muted autoPlay />

      <div className="absolute inset-x-0 top-0 flex items-center justify-between bg-gradient-to-b from-black/70 to-transparent px-4 pb-6 pt-[max(1rem,env(safe-area-inset-top))]">
        <p className="flex items-center gap-2 text-sm font-semibold text-white">
          <Camera size={18} /> Scan sync QR code
        </p>
        <button
          ref={closeRef}
          onClick={onClose}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur hover:bg-white/25"
          aria-label="Close camera"
        >
          <X size={22} />
        </button>
      </div>

      {!failed && (
        <>
          <div
            className="absolute left-1/2 top-1/2 h-64 w-64 -translate-x-1/2 -translate-y-1/2 rounded-3xl"
            style={{ boxShadow: '0 0 0 9999px rgba(0,0,0,0.55)' }}
            aria-hidden="true"
          >
            {(['left-0 top-0 border-l-4 border-t-4 rounded-tl-3xl', 'right-0 top-0 border-r-4 border-t-4 rounded-tr-3xl', 'bottom-0 left-0 border-b-4 border-l-4 rounded-bl-3xl', 'bottom-0 right-0 border-b-4 border-r-4 rounded-br-3xl'] as const).map((c) => (
              <span key={c} className={`absolute h-10 w-10 border-emerald-400 ${c}`} />
            ))}
          </div>
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-6 pb-[max(2rem,env(safe-area-inset-bottom))] pt-16 text-center">
            <p className="flex items-center justify-center gap-2 text-sm text-white" aria-live="polite">
              {status === 'starting' ? (
                <>
                  <Loader2 size={16} className="animate-spin" /> Starting camera…
                </>
              ) : (
                'Point the camera at the QR code on your other device'
              )}
            </p>
            {hint && (
              <p role="status" className="mx-auto mt-3 w-fit rounded-full bg-amber-500/90 px-3 py-1 text-xs font-semibold text-amber-950">
                {hint}
              </p>
            )}
            <button onClick={onClose} className="mt-4 min-h-11 rounded-xl px-5 text-sm font-medium text-white/90 hover:bg-white/10">
              Type the code instead
            </button>
          </div>
        </>
      )}

      {msg && (
        <div className="absolute inset-0 flex items-center justify-center px-6">
          <div className="w-full max-w-sm rounded-3xl border border-slate-800 bg-slate-900 p-6 text-center">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-800 text-slate-300">
              <CameraOff size={26} />
            </span>
            <h2 className="mt-4 text-lg font-bold text-slate-100">{msg.title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">{msg.body}</p>
            <div className="mt-5 space-y-2">
              {msg.retry && (
                <button
                  onClick={() => setAttempt((n) => n + 1)}
                  className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 text-sm font-semibold text-emerald-950 hover:bg-emerald-400"
                >
                  <RefreshCw size={16} /> Try again
                </button>
              )}
              <button
                onClick={onClose}
                className="min-h-12 w-full rounded-xl border border-slate-700 text-sm font-medium text-slate-200 hover:bg-slate-800"
              >
                Type the code instead
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
