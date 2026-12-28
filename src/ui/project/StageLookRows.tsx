// The rows of the "Aa" menu that are for the trigger project page only.
import { STAGE_COLORS, STAGE_STRENGTHS } from '../../core/stageLook'
import { useStageLook } from './stageLookStore'

export function StageLookRows() {
  const { color, strength, shade, set } = useStageLook()
  const group = { border: '1px solid var(--line)' }
  return (
    <div data-testid="stage-look">
      <div className="mb-1.5" style={{ color: 'var(--muted)' }}>Stage colour (project page)</div>
      <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Stage colour">
        {STAGE_COLORS.map((c) => (
          <button key={c.id} type="button" role="radio" aria-checked={color === c.id} aria-label={c.name} title={c.name} data-testid={`stage-color-${c.id}`} className="w-6 h-6 rounded-full"
            style={{ background: c.hex, border: '1px solid var(--line)', boxShadow: color === c.id ? '0 0 0 2px var(--panel), 0 0 0 4px var(--accent)' : undefined }}
            onClick={() => set({ color: c.id })} />
        ))}
      </div>
      <div className="mt-2 inline-flex rounded-md overflow-hidden" role="radiogroup" aria-label="Strength of the stage row" style={group}>
        {STAGE_STRENGTHS.map((s) => (
          <button key={s} type="button" role="radio" aria-checked={strength === s} data-testid={`stage-strength-${s}`} className="px-3 py-1"
            style={strength === s ? { background: 'var(--accent-soft)', color: 'var(--accent)', fontWeight: 600 } : { color: 'var(--muted)' }}
            onClick={() => set({ strength: s })}>{s}%</button>
        ))}
      </div>
      <label className="mt-2 flex items-center gap-2">
        <input type="checkbox" checked={shade} onChange={(e) => set({ shade: e.target.checked })} data-testid="focus-step5" /> Focus on step 5
      </label>
    </div>
  )
}
