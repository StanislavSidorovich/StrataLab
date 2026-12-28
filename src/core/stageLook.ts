// The look of the stages of a trigger project, chosen under "Aa": the colour of the stage heads and of Check, how strong the
// band behind a head is, and "Focus on step 5" (the page around the code gets a shade darker, on unless switched off). Kept in
// this browser. Pure.

export const STAGE_COLORS = [
  { id: 'slate', name: 'Blue slate', hex: '#3f5b8c' },
  { id: 'indigo', name: 'Indigo', hex: '#4f46a5' },
  { id: 'sea', name: 'Sea', hex: '#0f6e7c' },
  { id: 'graphite', name: 'Graphite', hex: '#475569' },
] as const
export type StageColor = (typeof STAGE_COLORS)[number]['id']

/** How much of the colour the band of a stage head holds, percent. */
export const STAGE_STRENGTHS = [8, 14, 22] as const
export type StageStrength = (typeof STAGE_STRENGTHS)[number]

export interface StageLook {
  color: StageColor
  strength: StageStrength
  /** "Focus on step 5" */
  shade: boolean
}

export const DEFAULT_STAGE_LOOK: StageLook = { color: 'slate', strength: 14, shade: true }

export function parseStageLook(text: string | null): StageLook {
  let v: Partial<Record<keyof StageLook, unknown>> = {}
  try {
    v = (JSON.parse(text ?? '{}') ?? {}) as typeof v
  } catch {
    /* the default */
  }
  return {
    color: STAGE_COLORS.some((c) => c.id === v.color) ? (v.color as StageColor) : DEFAULT_STAGE_LOOK.color,
    strength: (STAGE_STRENGTHS as readonly unknown[]).includes(v.strength) ? (v.strength as StageStrength) : DEFAULT_STAGE_LOOK.strength,
    // not the old `focus`: it was off by default and was written along with any choice of colour, so it says nothing
    shade: v.shade !== false,
  }
}

export const stageHex = (color: StageColor) => STAGE_COLORS.find((c) => c.id === color)!.hex

/** Whether stage 5 is what the screen is about: on when it takes 55% of the window, off again only under 40%, so the shade does
 *  not flicker at the border between two stages. */
export function focusOnCode(was: boolean, part: number): boolean {
  return was ? part >= 0.4 : part >= 0.55
}
