// The class page's last address in this tab, so a section test opened from it leads back to the class, not to the section.
let origin: string | null = null
export const setClassOrigin = (hash: string | null) => void (origin = hash)
export const classOrigin = () => origin
