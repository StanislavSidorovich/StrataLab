// The chapters and the reading time of "Theory in short", for every place that names them.
import data from '../data/dmShort/chapters.json'

export const SHORT_CHAPTERS = data.length
export const SHORT_MINUTES = data.reduce((n, c) => n + c.minutes, 0)
