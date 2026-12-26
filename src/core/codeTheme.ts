// The colours of the code on the trigger project page, apart from the app's theme. Pure.
/** The colour sets of project.css, in the order of the menu: light ones first, then the dark ones. */
export const CODE_THEMES = [
  ['light', 'Light', false], ['grey', 'Grey', false], ['ssms', 'SSMS', false], ['github', 'GitHub Light', false],
  ['dark', 'Dark', true], ['vscode', 'VS Code Dark', true], ['onedark', 'One Dark Pro', true], ['dracula', 'Dracula', true], ['dimmed', 'GitHub Dimmed', true], ['nord', 'Nord', true],
] as const

export type CodeTheme = (typeof CODE_THEMES)[number][0]

export const darkCode = (theme: CodeTheme) => CODE_THEMES.some(([id, , dark]) => id === theme && dark)

/** `saved` is what the browser kept (anything, or null): without a choice of one's own the code follows the app. */
export const codeChoice = (saved: unknown): CodeTheme | null => CODE_THEMES.find(([id]) => id === saved)?.[0] ?? null
