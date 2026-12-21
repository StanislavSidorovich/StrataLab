// The "Whole project" chapter of the Data Mining course page (`#course=dm&project=<stage>&t=<task>`): one path over the
// `customers` table, in six stages, each starting from a ready table so a learner can enter anywhere. Pure rules: the stages,
// their tables, and the notebook that walks the whole path. The theory, worked examples and tasks are src/data/dmProject/*.json
// (the Code tab's shape, read by src/core/dmCode.ts: one chapter per stage); the screen is src/ui/DmProject.tsx.
import type { PracticeSection } from '../data/practiceBook'
import { tasksOf, examplesOf } from '../data/practiceBook'
import { readsName } from './dmCode'
import type { LineNotes } from './annotated'

export const PROJECT_LABEL = 'Whole project: one path from the raw table to an answer'
export const PROJECT_QUESTION = 'Which groups of customers are there, and what service does each need?'
/** where the notebook (and Colab) read the tables from: the public site */
export const PROJECT_BASE = 'https://lab.quaera.app/'

export interface ProjectTable {
  name: string
  /** under public/ (a public path: notebooks read it, do not rename) */
  path: string
  rows: number
  cols: number
  /** what it is, in a few words */
  what: string
}

/** The raw table and the ready tables (scripts/dm-project-checkpoints.py makes them; tests/dmProject.test.ts holds the numbers to the files). */
export const PROJECT_RAW = 'customers'
export const PROJECT_TABLES: ProjectTable[] = [
  { name: PROJECT_RAW, path: 'datasets/dm/project/customers_raw.csv', rows: 442, cols: 8, what: 'the raw table, with 2 duplicate rows, "?" and gaps' },
  { name: 'customers_clean', path: 'datasets/dm/project/customers_clean.csv', rows: 440, cols: 8, what: 'no duplicates, no "?", no gaps' },
  { name: 'X_scaled', path: 'datasets/dm/project/customers_scaled.csv', rows: 440, cols: 6, what: 'six spend columns: log, then scaled to 0 to 1' },
  { name: 'customers_labeled', path: 'datasets/dm/project/customers_labeled.csv', rows: 440, cols: 11, what: 'customers_clean plus the cluster labels label_km, label_ward, label_db' },
]
export const PROJECT_FILES: Record<string, string> = Object.fromEntries(PROJECT_TABLES.map((t) => [t.name, t.path]))
export const tableInfo = (name: string) => PROJECT_TABLES.find((t) => t.name === name)

export interface ProjectStage {
  /** the chapter id in the JSON files and `&project=` of the address */
  id: string
  n: number
  title: string
  /** what comes in and what goes out, one short phrase each (the state strip) */
  from: string
  to: string
  /** the ready tables this stage starts from ("Start from here"): the tasks read them by name */
  start: string[]
}

export const PROJECT_STAGES: ProjectStage[] = [
  { id: 'explore', n: 1, title: 'Explore', from: '`customers` 442 × 8, raw', to: 'a list of what to fix (duplicates, "?", gaps, skew)', start: ['customers'] },
  { id: 'clean', n: 2, title: 'Clean', from: '`customers` 442 × 8', to: '`customers_clean` 440 × 8', start: ['customers'] },
  { id: 'scale', n: 3, title: 'Features and scaling', from: '`customers_clean` 440 × 8', to: '`X_scaled` 440 × 6', start: ['customers_clean'] },
  { id: 'kmeans', n: 4, title: 'k-means and Ward: choose k', from: '`X_scaled` 440 × 6', to: 'labels `label_km`, `label_ward` (k = 3)', start: ['X_scaled'] },
  { id: 'alt', n: 5, title: 'Alternatives: SOM and DBSCAN', from: '`X_scaled` 440 × 6', to: 'a map (SOM) and `label_db` (DBSCAN)', start: ['X_scaled'] },
  { id: 'profile', n: 6, title: 'Profiles and the answer', from: '`customers_labeled` 440 × 11', to: 'profile table, names, a service for each group', start: ['customers_labeled', 'X_scaled'] },
]
export const PROJECT_IDS = PROJECT_STAGES.map((s) => s.id)
export const stageOf = (id: string | null | undefined) => PROJECT_STAGES.find((s) => s.id === id) ?? null

/** The ids of a stage's tasks, in order (none when the files have not loaded). */
export const stageTaskIds = (sections: readonly PracticeSection[], id: string) => {
  const s = sections.find((x) => x.id === `code-${id}`)
  return s ? tasksOf(s).map((t) => t.id) : []
}

/**
 * Project task -> the bank topic whose page shows it in the "Project" row. Written out on purpose, as CARD_TOPIC: a new or renamed
 * task must break tests/dmProject.test.ts, not silently miss its topic. null: the task stays in the project only.
 */
export const PROJECT_TASK_TOPIC: Record<string, string | null> = {
  'dm-proj-explore-01': 'prep-14',
  'dm-proj-explore-02': 'prep-14',
  'dm-proj-explore-03': 'prep-03',
  'dm-proj-explore-04': 'prep-03',
  'dm-proj-explore-05': 'vis-03',
  'dm-proj-explore-06': 'vis-05',
  'dm-proj-clean-01': 'prep-03',
  'dm-proj-clean-02': 'prep-14',
  'dm-proj-clean-03': 'prep-05',
  'dm-proj-clean-04': 'prep-05',
  'dm-proj-clean-05': 'prep-05',
  'dm-proj-scale-07': 'vis-03',
  'dm-proj-scale-01': 'prep-09',
  'dm-proj-scale-02': 'vis-09',
  'dm-proj-scale-03': 'prep-08',
  'dm-proj-scale-04': 'prep-08',
  'dm-proj-scale-05': 'prep-08',
  'dm-proj-scale-06': 'prep-09',
  'dm-proj-kmeans-01': 'kmeans-01',
  'dm-proj-kmeans-02': 'eval-02',
  'dm-proj-kmeans-03': 'eval-03',
  'dm-proj-kmeans-04': 'kmeans-01',
  'dm-proj-kmeans-05': 'hier-02',
  'dm-proj-kmeans-06': 'eval-01',
  'dm-proj-kmeans-07': 'kmeans-03',
  'dm-proj-alt-01': 'som-06',
  'dm-proj-alt-02': 'som-05',
  'dm-proj-alt-03': 'dbscan-01',
  'dm-proj-alt-04': 'dbscan-02',
  'dm-proj-alt-05': 'dbscan-02',
  'dm-proj-alt-06': 'dbscan-01',
  'dm-proj-profile-01': 'clust-07',
  'dm-proj-profile-02': 'clust-07',
  'dm-proj-profile-03': 'clust-07',
  'dm-proj-profile-04': 'clust-07',
  'dm-proj-profile-05': 'eval-03',
  'dm-proj-profile-06': 'eval-01',
  'dm-proj-profile-07': 'clust-07',
  'dm-proj-profile-08': 'clust-07',
}

export interface TopicProjectTask {
  id: string
  title: string
  stage: ProjectStage
  /** 1-based place among the stage's tasks (`&t=`) */
  t: number
}

/** The project tasks of a topic, in the project's order. */
export function projectTasksOfTopic(sections: readonly PracticeSection[], topic: string): TopicProjectTask[] {
  return PROJECT_STAGES.flatMap((stage) => {
    const section = sections.find((s) => s.id === `code-${stage.id}`)
    return (section ? tasksOf(section) : []).flatMap((task, i) => (PROJECT_TASK_TOPIC[task.id] === topic ? [{ id: task.id, title: task.title, stage, t: i + 1 }] : []))
  })
}

/** The tables a cell reads by name, with their files (what the page loads before it runs). */
export const tablesRead = (code: string) => Object.keys(PROJECT_FILES).filter((name) => readsName(code, name))

/** A line of code with its note as a trailing comment (a notebook has no side column). */
export function withNotes(code: string, notes: LineNotes | undefined): string {
  if (!notes || notes.length !== code.split('\n').length) return code
  const lines = code.split('\n')
  const width = Math.min(60, Math.max(...lines.map((l, i) => (notes[i] ? l.length : 0))))
  return lines.map((l, i) => (notes[i] ? `${l.padEnd(width)}  # ${notes[i]}` : l)).join('\n')
}

export interface NotebookCell {
  kind: 'markdown' | 'code'
  source: string
}

const readCsv = (name: string) => `${name} = pd.read_csv(BASE + '${PROJECT_FILES[name]}')`

/**
 * The notebook of the whole path: the question, a setup cell, then each stage's worked examples in order (each stage leaves
 * the table the next one starts from), and last the learner's own solved tasks, each with the ready tables it reads loaded
 * first (so it runs whatever happened above). `solved` is the code of the tasks the learner got right, by task id; with none
 * the notebook is the worked path alone.
 */
export function projectNotebookCells(sections: readonly PracticeSection[], solved: Readonly<Record<string, string>>): NotebookCell[] {
  const cells: NotebookCell[] = []
  const md = (source: string) => cells.push({ kind: 'markdown', source })
  const code = (source: string) => cells.push({ kind: 'code', source })
  md(`# Data Mining: the whole project\n\n**Question:** ${PROJECT_QUESTION}\n\nOne path over the \`customers\` table (UCI Wholesale customers, M. Cardoso, https://doi.org/10.24432/C5030X, CC BY 4.0, adapted by Quaera): explore, clean, scale, cluster, compare, profile. Built with Quaera Lab (lab.quaera.app, Data Mining, "Whole project"). Every random step uses \`random_state=42\`, so you get the numbers the page shows.`)
  code(
    [
      '# Needs: pandas, numpy, matplotlib, seaborn, scikit-learn, minisom (Colab has all but minisom).',
      '%pip install -q minisom',
      'import numpy as np',
      'import pandas as pd',
      'import matplotlib.pyplot as plt',
      'import seaborn as sns',
      '',
      `BASE = '${PROJECT_BASE}'  # the public copies of the tables`,
      readCsv(PROJECT_RAW),
      'customers.shape',
    ].join('\n'),
  )
  for (const stage of PROJECT_STAGES) {
    const section = sections.find((s) => s.id === `code-${stage.id}`)
    if (!section) continue
    md(`## Stage ${stage.n}: ${stage.title}\n\n${stage.from} → ${stage.to}\n\nStart from here (ready table), if you skipped what is above: ${stage.start.map((n) => `\`${readCsv(n)}\``).join(' and ')}. The cells below build it as they go.`)
    // the page keeps the three label columns in one ready table; here they are still separate results of stages 4 and 5
    if (stage.id === 'profile') {
      md('### Put the labels next to the customers')
      code("customers_labeled = customers_clean.assign(label_km=label_km, label_ward=label_ward, label_db=label_db)\ncustomers_labeled.shape")
    }
    for (const ex of examplesOf(section)) {
      md(`### ${ex.title}`)
      code(withNotes(ex.code, ex.notes))
    }
  }
  const mine = sections.flatMap((s) => tasksOf(s).filter((t) => (solved[t.id] ?? '').trim() !== '').map((t) => ({ section: s, task: t, code: solved[t.id].trim() })))
  if (mine.length) {
    md('## Your own solutions\n\nThe tasks you solved on the page, each after loading the ready tables it reads, so every cell runs on its own.')
    for (const m of mine) {
      md(`### ${m.task.title}\n\n${m.task.question}`)
      const loads = tablesRead(m.code).filter((n) => n !== PROJECT_RAW).map(readCsv)
      code([...loads, ...(loads.length ? [''] : []), m.code].join('\n'))
    }
  }
  return cells
}

export const notebookFileName = 'quaera-data-mining-project.ipynb'
