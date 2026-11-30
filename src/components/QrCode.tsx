import { useMemo } from 'react';
import qrcode from 'qrcode-generator';

/** Renders text as a crisp SVG QR code (dark modules on a white card for reliable scanning). */
export function QrCode({ value, size = 184, label }: { value: string; size?: number; label: string }) {
  const { count, path } = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(value);
    qr.make();
    const n = qr.getModuleCount();
    let d = '';
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
    }
    return { count: n, path: d };
  }, [value]);
  const quiet = 3;
  const box = count + quiet * 2;
  return (
    <svg
      viewBox={`${-quiet} ${-quiet} ${box} ${box}`}
      width={size}
      height={size}
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
      className="rounded-xl bg-white"
    >
      <path d={path} fill="#020617" />
    </svg>
  );
}
