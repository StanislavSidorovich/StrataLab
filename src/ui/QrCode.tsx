// A QR code drawn locally as an SVG (qrcode-generator, MIT): no image service, nothing leaves the page. Always dark on white,
// whatever the theme, because a scanner needs that, with the standard 4-module white quiet zone (it matters on a dark lesson screen,
// where the page around the code is dark too).
const QUIET = 4
import { useMemo } from 'react'
import qrcode from 'qrcode-generator'

export function QrCode({ text, size = 176, label }: { text: string; size?: number; label: string }) {
  const svg = useMemo(() => {
    try {
      const q = qrcode(0, 'M')
      q.addData(text)
      q.make()
      const n = q.getModuleCount()
      let d = ''
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + QUIET} ${r + QUIET}h1v1h-1z`
      return { d, box: n + 2 * QUIET }
    } catch {
      return null
    }
  }, [text])
  if (!svg) return null
  return (
    <svg role="img" aria-label={label} width={size} height={size} viewBox={`0 0 ${svg.box} ${svg.box}`} shapeRendering="crispEdges" data-testid="vote-qr" style={{ background: '#fff', borderRadius: 6 }}>
      <path d={svg.d} fill="#000" />
    </svg>
  )
}
