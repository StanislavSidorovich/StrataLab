// The reading time of "Theory in short", for every place that names it.
import data from '../data/dmShort/chapters.json'

export const SHORT_MINUTES = data.reduce((n, c) => n + c.minutes, 0)
