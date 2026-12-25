// The colours of the code on the trigger project page, apart from the app's theme. Pure.
/** The colour sets of project.css, in the order of the menu. Only Dark is dark. */
export const CODE_THEMES = [['light', 'Light'], ['dark', 'Dark'], ['grey', 'Grey'], ['ssms', 'SSMS']] as const

export type CodeTheme = (typeof CODE_THEMES)[number][0]

/** `saved` is what the browser kept (anything, or null): without a choice of one's own the code follows the app. */
export const codeChoice = (saved: unknown): CodeTheme | null => CODE_THEMES.find(([id]) => id === saved)?.[0] ?? null
