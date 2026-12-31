// "BI: Theory in short" (`#course=bi&theory=<chapter>&tab=<tab>`, src/ui/CourseTheory.tsx): seven chapters plus the "Exam
// sprint" page, on the screen shared with the other courses (src/core/dmShort.ts). Unofficial, in our own words with our own
// examples (invented organisations). The texts are theory.json and sprint.json beside this file, written by `npm run bi:theory`
// (never edit them); the pictures are figures/<name>.svg, drawn by scripts/bi-short-figures.py. Keep `id` (ch1 to ch7).
import { shortFormsLine } from '../../core/biShortForms'
import type { BiChapter, BiSprintFile } from '../../core/biTheoryImport'
import { scoresTable } from '../../core/biTheoryImport'
import { courseHash } from '../../core/courseLink'
import type { ShortChapter } from '../../core/dmShort'
import { pickOfTask, type PickTask } from '../../core/shortPick'
import theory from './theory.json'
import sprintFile from './sprint.json'

const list = (items: string[]) => `<ul>${items.map((i) => `<li>${i}</li>`).join('')}</ul>`
const reminderOf = (c: BiChapter) => ({ label: 'Need a reminder?', html: `<dl>${c.reminder.map((r) => `<div><dt>${r.term}</dt><dd>${r.is}</dd></div>`).join('')}</dl>` })
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** A task answered by choosing on screen, and its `question` and `answer` for the print. */
function taskOf(c: BiChapter, t: PickTask) {
  const lead = `<p><b>${esc(t.title)}.</b></p>${t.lead}`
  return {
    question: `${lead}<ol class="th-parts">${t.parts.map((p) => `<li>${esc(p.text)}${list(p.options.map(esc))}</li>`).join('')}</ol>`,
    answer: `<ol class="th-parts">${t.parts.map((p) => `<li><b>${esc(p.answer)}</b> ${esc(p.why)}</li>`).join('')}</ol>`,
    pick: { ...pickOfTask(t), lead, help: reminderOf(c) },
  }
}

/** The chapters that teach the order of activities lead to the trainer (src/ui/BiPipeline.tsx). */
const BUILD: Record<number, number> = { 5: 2, 6: 3 }
const buildLine = (n: number) =>
  BUILD[n] ? `<p class="bi-build">Try the order yourself: <a href="${courseHash({ course: 'bi', build: true, level: BUILD[n] })}">Build the pipeline</a>.</p>` : ''

function chapterOf(c: BiChapter): ShortChapter {
  // every tab explains its own abbreviations (core/biShortForms.ts)
  const words = (html: string) => shortFormsLine(html) + html
  const forms = shortFormsLine(c.tasks.map((t) => `${t.title} ${t.lead} ${t.parts.map((p) => `${p.text} ${p.options.join(' ')} ${p.why}`).join(' ')}`).join(' '))
  const [first, ...more] = c.tasks.map((t, i) => taskOf(c, i ? t : { ...t, lead: forms + t.lead }))
  const why = `<p class="th-why"><b>Why it matters.</b> ${c.why}</p>`
  const reminder = c.reminder.map((r) => ({ term: r.term, text: r.is }))
  const read = c.read ? `<p class="note"><b>Where to read in the course:</b> ${c.read}.</p>` : ''
  const mix = c.mix.map((m) => `${m.a} ${m.b} ${m.x} ${m.y}`).join(' ')
  return {
    id: `ch${c.n}`,
    num: String(c.n),
    title: c.title,
    minutes: c.minutes,
    ideasLabel: 'Main ideas',
    ideas: `${why}${shortFormsLine(`${c.why} ${c.ideas.join(' ')}`)}<ol class="ideas ideas-fig">${c.ideas.map((html, i) => `<li><div class="th-idea"><div>${html}</div><!--fig:ch${c.n}-idea${i + 1}--></div></li>`).join('')}</ol>`,
    topics: [...c.tabs.map((t) => ({ ...t, html: words(t.html) })), { id: 'howto', label: 'How to', title: c.howto.title, html: words(c.howto.html) + buildLine(c.n) }],
    mix: c.mix,
    mixIntro: `<p>Pairs that are easy to confuse, and what each one really is.</p>${shortFormsLine(mix)}`,
    question: first?.question ?? '',
    answer: first?.answer ?? '',
    pick: first?.pick,
    extraTasks: more,
    also: reminder,
    extra: `${shortFormsLine(reminder.map((r) => `${r.term} ${r.text}`).join(' '))}${read}` || undefined,
    // no links: the chapter's test card is above them (ChapterTestCard)
    links: [],
  }
}

export const BI_SPRINT = sprintFile as BiSprintFile

const sprint: ShortChapter = {
  id: 'sprint',
  num: '★',
  title: 'Exam sprint',
  minutes: 30,
  time: '30-60 min',
  single: true,
  ideasLabel: 'Exam sprint',
  ideas: `<p>For the last minutes before the exam: find the signal in the question, name the concept, and avoid the usual wrong answer.</p>${scoresTable(['Signal in the question', 'Concept to think of', 'Chapter', 'Typical wrong answer'], [])}`.replace('<tbody></tbody>', `<tbody>${BI_SPRINT.signals.map(([signal, concept, chapter, wrong]) => `<tr><th scope="row">${signal}</th><td data-h="Concept">${concept}</td><td data-h="Chapter">${chapter}</td><td data-h="Typical wrong answer">${wrong}</td></tr>`).join('')}</tbody>`),
  topics: [],
  mix: [],
  question: '',
  answer: '',
  also: [],
  links: [],
}

export const CHAPTERS: ShortChapter[] = [...(theory as BiChapter[]).map(chapterOf), sprint]
