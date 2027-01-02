// "What to review" on the result page of a mock exam: the topics the wrong, skipped and blank answers belong to, most points
// lost first, and where in Lab to practise each. Pure: the page passes what scorePaper gave.
import { bpmTheoryPlace } from './bpmExam'
import { courseHash } from './courseLink'
import { BI_CHAPTER_NAMES } from './biCourse'
import { DG_CHAPTER_NAMES } from './dgExam'
import type { ItemResult } from './examBank'

export interface ReviewTopic {
  topic: string
  wrong: number
  skipped: number
  /** not answered at all */
  blank: number
  /** wrong + skipped + blank */
  missed: number
  /** points not earned on those questions, a wrong answer's penalty included */
  lost: number
}

export interface ReviewLink {
  label: string
  href: string
}

/** Wrong, skipped and blank mcq / tf answers grouped by topic, the topic that cost most points first (ties: more questions, then id). Right answers and self-graded essays are not counted. */
export function reviewTopics(items: readonly ItemResult[]): ReviewTopic[] {
  const by = new Map<string, ReviewTopic>()
  for (const r of items) {
    if (r.state !== 'wrong' && r.state !== 'partial' && r.state !== 'skipped' && r.state !== 'blank') continue
    // a question joining two topics is listed under both, so either can be revised
    for (const topic of r.topics2 ? [r.topic, r.topics2] : [r.topic]) {
      const t = by.get(topic) ?? { topic, wrong: 0, skipped: 0, blank: 0, missed: 0, lost: 0 }
      t[r.state === 'partial' ? 'wrong' : r.state]++
      t.missed++
      t.lost += r.points - r.earned
      by.set(topic, t)
    }
  }
  return [...by.values()].map((t) => ({ ...t, lost: Math.round(t.lost * 1000) / 1000 })).sort((a, b) => b.lost - a.lost || b.missed - a.missed || a.topic.localeCompare(b.topic))
}

/** One practice section of the exam prep page (`#practice=exam`) and the tasks (their number in it, from 1) that train a topic best. */
interface Where {
  section: string
  tasks: [n: number, title: string][]
}

/** The sections of the exam prep page as it numbers them (section.n and title); the test keeps this in step with src/data/examPrep. */
export const SECTION_NAMES: Record<string, [n: number, title: string]> = {
  'select-null': [1, 'Selection and NULL'],
  joins: [2, 'JOINs'],
  subqueries: [3, 'Subqueries'],
  'group-by': [4, 'GROUP BY and HAVING'],
  change: [5, 'INSERT, UPDATE and DELETE'],
  constraints: [6, 'Constraints'],
  procedures: [7, 'Procedures and triggers'],
  'triggers-views': [8, 'Triggers, cursors and views'],
}

/** DBMS topic → practice section; a topic not listed (the modeling ones, a topic of a private bank) has no links. tests/mockReview.test.ts holds every id, number and title to src/data/examPrep. */
const DBMS: Record<string, Where> = {
  'select-null': { section: 'select-null', tasks: [[2, 'Cheap Crime or History'], [3, 'Members with no city'], [7, 'Members who brought nobody']] },
  joins: { section: 'joins', tasks: [[1, 'Who borrowed what in June'], [3, 'Fix the query: the member with no loans'], [8, 'June loans, every member']] },
  subqueries: { section: 'subqueries', tasks: [[1, 'Dearer than average'], [4, 'Members who never reviewed'], [8, 'The dearest book of each genre']] },
  'group-by': { section: 'group-by', tasks: [[1, 'Fix the query: members per city'], [5, 'Frequent borrowers'], [7, 'Recent ratings']] },
  change: { section: 'change', tasks: [[1, 'A new member'], [3, 'An id of your own'], [12, 'Members who never borrowed']] },
  constraints: { section: 'constraints', tasks: [[1, 'Which review gets in'], [4, 'Deleting a book'], [7, 'UNIQUE and NULL']] },
  procedures: { section: 'procedures', tasks: [[3, 'A procedure that lends a book'], [7, 'Log every new loan'], [13, 'How often does it fire?']] },
  views: { section: 'triggers-views', tasks: [[7, 'A summary per author, as a view'], [10, 'DELETE on a view of two tables'], [11, 'A trigger that inserts into its own table']] },
}
const only = (key: keyof typeof DBMS, ...ns: number[]): Where => ({ section: DBMS[key].section, tasks: DBMS[key].tasks.filter(([n]) => ns.includes(n)) })

const DBMS_TOPICS: Record<string, Where> = {
  // the practice-task bank (dbms.bank.json): one topic per section
  'sql-select-null': DBMS['select-null'],
  'sql-joins': DBMS.joins,
  'sql-subqueries': DBMS.subqueries,
  'sql-group-by': DBMS['group-by'],
  'sql-change': DBMS.change,
  'sql-constraints': DBMS.constraints,
  'sql-procedures': DBMS.procedures,
  'sql-triggers-views': { section: 'triggers-views', tasks: DBMS.views.tasks },
  // the slides bank (dbms-slides.bank.json)
  'sql-select-where': DBMS['select-null'],
  'sql-expressions-cast': DBMS['select-null'],
  'sql-three-valued-logic': DBMS['select-null'],
  'sql-comma-self-joins': DBMS.joins,
  'sql-and-or-precedence': DBMS['select-null'],
  'sql-set-operations': { section: 'select-null', tasks: [[10, 'Every place we know'], [11, 'Lent in April and in June'], [12, 'Lent but never reviewed']] },
  'sql-fk-delete-order': only('constraints', 4),
  'sql-inner-cross-joins': DBMS.joins,
  'sql-outer-joins': DBMS.joins,
  'sql-outer-join-pitfalls': DBMS.joins,
  'sql-subqueries-forms': DBMS.subqueries,
  'sql-aggregations-having': DBMS['group-by'],
  'sql-group-max-ties': { section: 'group-by', tasks: [[8, 'The busiest borrowers, without TOP']] },
  'sql-not-in-null-trap': { section: 'select-null', tasks: [[7, 'Members who brought nobody']] },
  'sql-insert-identity': DBMS.change,
  'sql-delete-truncate-drop': DBMS.change,
  'sql-update-set': DBMS.change,
  'sql-dml-atomicity-fk': DBMS.change,
  'sql-constraints-udt': DBMS.constraints,
  'sql-referential-integrity': DBMS.constraints,
  'tsql-variables-control-flow': DBMS.procedures,
  'tsql-procedures-functions': DBMS.procedures,
  'trg-after-vs-instead-of': DBMS.procedures,
  'trg-inserted-deleted-sets': DBMS.procedures,
  'trg-reject-nest-vs-constraint': DBMS.procedures,
  'tsql-cursors': { section: 'procedures', tasks: [[12, 'Fine late returns, one loan at a time']] },
  'trg-recursive-triggers': { section: 'triggers-views', tasks: [[11, 'A trigger that inserts into its own table'], [14, 'A trigger that fires itself, and stops']] },
  'sql-views-cte': DBMS.views,
  'sql-updatable-views-triggers': DBMS.views,
  'sql-view-aggregation-rewrite': DBMS.views,
}

/** The practice-page links that train a topic of a mock exam: the section first, then two or three tasks. Empty for a topic with no mapping, and for a Data Mining topic only the course page's link. */
export function reviewLinks(course: string, topicId: string, part?: string): ReviewLink[] {
  // Data Governance and Business Intelligence: the chapter of "Theory in short" of the topic
  if (course === 'dg' || course === 'bi') {
    const n = part && Object.hasOwn(course === 'dg' ? DG_CHAPTER_NAMES : BI_CHAPTER_NAMES, part) ? part.slice(2) : null
    return n ? [{ label: `Theory in short: chapter ${n}`, href: courseHash({ course, theory: part! }) }] : []
  }
  // BPM: the chapter of "Theory in short" that treats the topic
  if (course === 'bpm') {
    const at = bpmTheoryPlace(topicId, part)
    return at ? [{ label: `Theory in short: chapter ${at[0].slice(2)}`, href: courseHash({ course: 'bpm', theory: at[0], tab: at[1] }) }] : []
  }
  // Data Mining: the topic's page of the course (`#course=dm&topic=`), which holds its study card; a topic with no questions has the card too.
  if (course === 'dm') return /^[a-z0-9-]{1,40}$/i.test(topicId) ? [{ label: 'Study card and questions on this topic', href: courseHash({ course: 'dm', topic: topicId }) }] : []
  if (course !== 'dbms') return []
  const w = Object.hasOwn(DBMS_TOPICS, topicId) ? DBMS_TOPICS[topicId] : undefined
  if (!w) return []
  return [
    { label: `Section ${SECTION_NAMES[w.section][0]}: ${SECTION_NAMES[w.section][1]}`, href: `#practice=exam&section=${w.section}` },
    ...w.tasks.map(([n, title]) => ({ label: `Task ${SECTION_NAMES[w.section][0]}.${n}: ${title}`, href: `#practice=exam&section=${w.section}&t=${n}` })),
  ]
}

/** Every mapped DBMS topic, for the test that checks the practice page still has what it points at. */
export const mappedDbmsTopics = (): { topic: string; section: string; tasks: [number, string][] }[] => Object.entries(DBMS_TOPICS).map(([topic, w]) => ({ topic, section: w.section, tasks: w.tasks }))
