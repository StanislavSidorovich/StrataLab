// The colours of the code on the trigger project page, apart from the app's theme. Pure.
export type CodeTheme = 'light' | 'dark'

/** `saved` is what the browser kept (anything, or null): without a choice of one's own the code follows the app. */
export const codeChoice = (saved: unknown): CodeTheme | null => (saved === 'light' || saved === 'dark' ? saved : null)
