// The "Aa" button in the header: light or dark theme, and the background of the centre and of
// the two side panels, each from a few pale tints or any colour. Rules and swatches in src/core/look.ts.
import { Moon, Sun } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { applyBorders, readBorders, type Borders } from '../core/borders'
import { chooseContrast, CONTRAST_LEVELS, contrastLabel, readContrast, showContrast } from '../core/contrast'
import { defaultZoom, fitZoom, loadZoom, ZOOM_KEY, ZOOM_STEPS, zoomLabel } from '../core/practiceZoom'
import { lookColor, lookVars, NO_LOOK, parseLook, setLookColor, SWATCHES, type Look, type LookPart } from '../core/look'
import { clampTint, hslToHex, lightnessRange, NO_TINT, parseTint, SAT_MAX_OF, TINT_KEY, tintColor, tintVars, type Hsl, type Tint, type TintPart } from '../core/tint'
import { toggleTheme, useLab } from './store'
import { TEXT_ZOOM_EVENT, useViewportWidth } from './useTextZoom'
import { projectFromHash } from '../core/triggerProject'
import { StageLookRows } from './project/StageLookRows'
import { hintSeen, markHintSeen } from '../core/onceHint'
import './appearanceTint.css'
import './panelColours.css'
import './contrast.css'

const LOOK_KEY = 'stratalab.look'

function readLook(): Look {
  try {
    return parseLook(localStorage.getItem(LOOK_KEY))
  } catch {
    return NO_LOOK
  }
}

export function AppearanceButton({ className = '' }: { className?: string }) {
  const theme = useLab((s) => s.theme)
  const [look, setLook] = useState(readLook)
  const [borders, setBorders] = useState<Borders>(readBorders)
  const practice = useLab((s) => s.practiceBook !== null)
  // the size the user chose (null: never chose, the default shows and nothing is stored, so a later default can change)
  const [chosenZoom, setZoom] = useState<number | null>(() => {
    try {
      return loadZoom(localStorage)
    } catch {
      return null
    }
  })
  const zoom = chosenZoom ?? defaultZoom(practice)
  const shown = fitZoom(zoom, useViewportWidth())
  const [contrast, setContrast] = useState(readContrast)
  const [tint, setTint] = useState<Tint>(() => {
    try {
      return parseTint(localStorage.getItem(TINT_KEY))
    } catch {
      return NO_TINT
    }
  })
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  // Once, on the first practice page: the button says what it is for, until pressed or the page is left.
  const [hint, setHint] = useState(false)
  useEffect(() => {
    if (!practice) return setHint(false)
    if (hintSeen('text-size')) return
    markHintSeen('text-size')
    setHint(true)
  }, [practice])

  useEffect(() => {
    const style = document.documentElement.style
    for (const [name, value] of Object.entries(lookVars(look, theme))) {
      if (value) style.setProperty(name, value)
      else style.removeProperty(name)
    }
    try {
      localStorage.setItem(LOOK_KEY, JSON.stringify(look))
    } catch {
      /* private mode: the look is not remembered */
    }
  }, [look, theme])

  // Callout and accent colours: the panel only writes CSS variables (--note-border, --note-bg, --accent, --accent-soft).
  useEffect(() => {
    const style = document.documentElement.style
    for (const [name, value] of Object.entries(tintVars(tint, theme))) {
      if (value) style.setProperty(name, value)
      else style.removeProperty(name)
    }
    try {
      localStorage.setItem(TINT_KEY, JSON.stringify(tint))
    } catch {
      /* private mode: the colours hold for this session only */
    }
  }, [tint, theme])

  useEffect(() => applyBorders(borders), [borders])

  // Shown, not saved: only a click remembers a level, so a system asking for more contrast stays a default.
  useEffect(() => showContrast(contrast), [contrast])

  // --practice-zoom is the zoom of the whole workbench (App.tsx puts it on the root). --lesson-aa is what the lesson slide's editor
  // font has always followed: the chosen size, 1 when none was chosen, so the 120% default does not change the slide (lesson.css).
  useEffect(() => {
    const style = document.documentElement.style
    style.setProperty('--practice-zoom', String(zoom))
    style.setProperty('--lesson-aa', String(chosenZoom ?? 1))
    window.dispatchEvent(new Event(TEXT_ZOOM_EVENT))
    try {
      if (chosenZoom === null) localStorage.removeItem(ZOOM_KEY)
      else localStorage.setItem(ZOOM_KEY, String(chosenZoom))
    } catch {
      /* private mode: the size is not remembered */
    }
  }, [zoom, chosenZoom])

  useEffect(() => {
    if (!open) return
    const onDown = (e: Event) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('touchstart', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('touchstart', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const colorRow = (which: LookPart, label: string) => {
    const current = lookColor(look, which, theme)
    return (
      <div>
        <div className="mb-1.5" style={{ color: 'var(--muted)' }}>{label}</div>
        <div className="flex flex-wrap items-center gap-1.5">
          {SWATCHES[which][theme].map((c, i) => (
            <button
              key={c}
              type="button"
              className="w-6 h-6 rounded-full"
              style={{ background: c, border: '1px solid var(--line)', boxShadow: current === c ? '0 0 0 2px var(--panel), 0 0 0 4px var(--accent)' : undefined }}
              title={i === 0 ? 'Default' : c}
              aria-label={i === 0 ? `${label}: default` : `${label}: ${c}`}
              aria-pressed={current === c}
              onClick={() => setLook((l) => setLookColor(l, which, theme, c))}
            />
          ))}
          <label
            className="relative w-6 h-6 rounded-full flex items-center justify-center cursor-pointer overflow-hidden"
            style={{ background: current, border: '1px dashed var(--muted)', color: 'var(--muted)' }}
            title="Any colour…"
          >
            <span aria-hidden>+</span>
            <input type="color" className="absolute inset-0 opacity-0 cursor-pointer" aria-label={`${label}: any colour`} value={current} onChange={(e) => setLook((l) => setLookColor(l, which, theme, e.target.value))} />
          </label>
        </div>
      </div>
    )
  }

  const tintRow = (part: TintPart, label: string) => {
    const c = tintColor(tint, part, theme)
    const [lo, hi] = lightnessRange(part, theme, c.h, c.s)
    const set = (patch: Partial<Hsl>) => setTint((t) => ({ ...t, [part]: { ...t[part], [theme]: clampTint(part, theme, { ...tintColor(t, part, theme), ...patch }) } }))
    const sliders: { key: keyof Hsl; name: string; min: number; max: number }[] = [
      { key: 'h', name: 'Hue', min: 0, max: 360 },
      { key: 's', name: 'Saturation', min: 0, max: SAT_MAX_OF[part] },
      { key: 'l', name: 'Lightness', min: lo, max: hi },
    ]
    return (
      <div>
        <div className="mb-1.5 flex items-center gap-2" style={{ color: 'var(--muted)' }}>
          <span className="inline-block w-4 h-4 rounded" style={{ background: hslToHex(c), border: '1px solid var(--line)' }} aria-hidden />
          {label}
        </div>
        <div className="tint-sliders">
          {sliders.map(({ key, name, min, max }) => (
            <label key={key}>
              <span>{name}</span>
              <input type="range" min={min} max={max} value={c[key]} aria-label={`${label}: ${name.toLowerCase()}`} onChange={(e) => set({ [key]: Number(e.target.value) })} />
              <output>{c[key]}</output>
            </label>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className={`relative ${className}`} ref={root}>
      <button
        className="btn btn-ghost font-semibold whitespace-nowrap"
        style={hint ? { background: 'var(--accent-soft)', color: 'var(--accent)', boxShadow: 'inset 0 0 0 2px var(--accent)' } : undefined}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          setHint(false)
          setOpen((o) => !o)
        }}
        aria-label="Appearance"
        title="Appearance: text size, light or dark theme, editor and panel colours"
      >
        {hint && (
          <span className="hidden sm:inline" data-testid="text-size-hint">
            Text size:{' '}
          </span>
        )}
        Aa
      </button>
      {open && (
        <div
          role="dialog"
          aria-label="Appearance"
          className="absolute right-0 top-10 z-50 rounded-lg p-3 shadow-lg flex flex-col gap-3 w-[min(19rem,calc(100vw_/_var(--root-zoom,1)_-_1rem))] max-h-[calc(100vh_/_var(--root-zoom,1)_-_4rem)] overflow-y-auto"
          style={{ background: 'var(--panel)', border: '1px solid var(--line)', color: 'var(--text)' }}
        >
          <div>
            <div className="mb-1.5" style={{ color: 'var(--muted)' }}>Theme</div>
            <div className="inline-flex rounded-md overflow-hidden" role="radiogroup" aria-label="Theme" style={{ border: '1px solid var(--line)' }}>
              {(['light', 'dark'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  role="radio"
                  aria-checked={theme === t}
                  className="flex items-center gap-1.5 px-3 py-1"
                  style={theme === t ? { background: 'var(--accent-soft)', color: 'var(--accent)', fontWeight: 600 } : { color: 'var(--muted)' }}
                  onClick={() => theme !== t && toggleTheme()}
                >
                  {t === 'dark' ? <Moon size={14} aria-hidden /> : <Sun size={14} aria-hidden />}
                  {t === 'dark' ? 'Dark' : 'Light'}
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="mb-1.5" style={{ color: 'var(--muted)' }}>Borders</div>
            <div className="inline-flex rounded-md overflow-hidden" role="radiogroup" aria-label="Borders" style={{ border: '1px solid var(--line)' }}>
              {(['strong', 'soft'] as const).map((b) => (
                <button
                  key={b}
                  type="button"
                  role="radio"
                  aria-checked={borders === b}
                  className="px-3 py-1"
                  style={borders === b ? { background: 'var(--accent-soft)', color: 'var(--accent)', fontWeight: 600 } : { color: 'var(--muted)' }}
                  onClick={() => setBorders(b)}
                >
                  {b === 'strong' ? 'Strong' : 'Soft'}
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="mb-1.5" style={{ color: 'var(--muted)' }}>Text size</div>
            {/* seven steps do not fit the panel's width in one row: two rows of four */}
            <div className="inline-grid grid-cols-4 rounded-md overflow-hidden" role="radiogroup" aria-label="Text size" style={{ border: '1px solid var(--line)' }}>
              {ZOOM_STEPS.map((z) => (
                <button
                  key={z}
                  type="button"
                  role="radio"
                  aria-checked={zoom === z}
                  className="px-3 py-1"
                  style={zoom === z ? { background: 'var(--accent-soft)', color: 'var(--accent)', fontWeight: 600 } : { color: 'var(--muted)' }}
                  onClick={() => setZoom(z)}
                >
                  {zoomLabel(z)}
                </button>
              ))}
            </div>
            <div className="mt-1.5" style={{ color: 'var(--muted)', fontSize: 12 }}>
              {shown < zoom ? `This window is narrow: shown at ${zoomLabel(shown)} so nothing is cut off.` : 'The whole workbench: menus, tabs, panels, editor and results.'}
            </div>
          </div>
          <div>
            <div className="mb-1.5" style={{ color: 'var(--muted)' }}>Text contrast</div>
            <div className="inline-flex rounded-md overflow-hidden" role="radiogroup" aria-label="Text contrast" style={{ border: '1px solid var(--line)' }}>
              {CONTRAST_LEVELS.map((c) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={contrast === c}
                  className="px-3 py-1"
                  style={contrast === c ? { background: 'var(--accent-soft)', color: 'var(--accent)', fontWeight: 600 } : { color: 'var(--muted)' }}
                  onClick={() => {
                    chooseContrast(c)
                    setContrast(c)
                  }}
                >
                  {contrastLabel(c)}
                </button>
              ))}
            </div>
          </div>
          {projectFromHash(location.hash) && <StageLookRows />}
          {colorRow('editor', 'Centre (SQL editor, buttons in the work area)')}
          {colorRow('left', 'Left panel (tree, top bar, dialogs)')}
          {colorRow('right', 'Right panel (tables, AI helper)')}
          {colorRow('grid', 'Data grid (results, build tables)')}
          {tintRow('callout', 'Note colour ("New:" callouts)')}
          {tintRow('accent', 'Accent (buttons, links, active tab)')}
          {tintRow('term', 'New terms (code a "New:" note introduces)')}
          {tintRow('code', 'Inline code (the rest of the code in text)')}
          <div style={{ color: 'var(--muted)', fontSize: 12 }}>Colours are kept separately for the light and dark theme, in this browser.</div>
          <button type="button" className="btn self-start" onClick={() => {
              setLook(NO_LOOK)
              setTint(NO_TINT)
              setBorders('strong')
              setZoom(null)
            }}>
            Reset to default
          </button>
        </div>
      )}
    </div>
  )
}
