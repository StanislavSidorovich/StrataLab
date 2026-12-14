// The Data Mining study cards, one file per part of the course (the same parts as the topics of `dm.bank.json`), and the explicit
// card-to-topic map the course page uses to show a topic's questions under its card. tests/dmCourse.test.ts checks the map against
// the bank: every card names an existing topic, and it lists topics without a card and cards whose topic has no question.
import { CARDS as intro } from './intro'
import { CARDS as vis } from './vis'
import { CARDS as prep } from './prep'
import { CARDS as reduct } from './reduct'
import { CARDS as assoc } from './assoc'
import { CARDS as rfm } from './rfm'
import { CARDS as clust } from './clust'
import { CARDS as som } from './som'
import { CARDS as superv } from './superv'
import type { DmCard } from './types'

export type { DmCard } from './types'

export const DM_CARDS: DmCard[] = [...intro, ...vis, ...prep, ...reduct, ...assoc, ...rfm, ...clust, ...som, ...superv]

/** card id -> bank topic id. Written out on purpose: a renamed topic must break the test, not silently drop a card. */
export const CARD_TOPIC: Record<string, string> = {
  'kmeans-01': 'kmeans-01',
  'hier-01': 'hier-01',
  'dbscan-01': 'dbscan-01',
  'kmeans-03': 'kmeans-03',
  'eval-03': 'eval-03',
  'clust-07': 'clust-07',
  'kmeans-02': 'kmeans-02',
  'clust-01': 'clust-01',
  'clust-02': 'clust-02',
  'clust-03': 'clust-03',
  'clust-04': 'clust-04',
  'hier-02': 'hier-02',
  'eval-01': 'eval-01',
  'eval-02': 'eval-02',
  'clust-08': 'clust-08',
  'dbscan-02': 'dbscan-02',
  'clust-05': 'clust-05',
  'clust-06': 'clust-06',
  'clust-09': 'clust-09',
  'eval-04': 'eval-04',
  'prep-14': 'prep-14',
  'prep-08': 'prep-08',
  'prep-05': 'prep-05',
  'prep-02': 'prep-02',
  'prep-01': 'prep-01',
  'prep-03': 'prep-03',
  'prep-04': 'prep-04',
  'prep-06': 'prep-06',
  'prep-07': 'prep-07',
  'prep-09': 'prep-09',
  'prep-10': 'prep-10',
  'prep-11': 'prep-11',
  'prep-12': 'prep-12',
  'prep-13': 'prep-13',
  'som-06': 'som-06',
  'som-02': 'som-02',
  'som-01': 'som-01',
  'som-03': 'som-03',
  'som-05': 'som-05',
  'som-04': 'som-04',
  'som-07': 'som-07',
  'rfm-03': 'rfm-03',
  'rfm-01': 'rfm-01',
  'rfm-02': 'rfm-02',
  'rfm-04': 'rfm-04',
  'sup-03': 'sup-03',
  'sup-01': 'sup-01',
  'sup-02': 'sup-02',
  'vis-08': 'vis-08',
  'vis-11': 'vis-11',
  'vis-12': 'vis-12',
  'vis-01': 'vis-01',
  'vis-02': 'vis-02',
  'vis-03': 'vis-03',
  'vis-04': 'vis-04',
  'vis-05': 'vis-05',
  'vis-06': 'vis-06',
  'vis-09': 'vis-09',
  'vis-10': 'vis-10',
  'vis-13': 'vis-13',
  'vis-07': 'vis-07',
  'assoc-03': 'assoc-03',
  'assoc-02': 'assoc-02',
  'assoc-04': 'assoc-04',
  'assoc-01': 'assoc-01',
  'assoc-05': 'assoc-05',
  'assoc-06': 'assoc-06',
  'assoc-07': 'assoc-07',
  'assoc-08': 'assoc-08',
  'intro-02': 'intro-02',
  'intro-03': 'intro-03',
  'intro-07': 'intro-07',
  'intro-10': 'intro-10',
  'intro-01': 'intro-01',
  'intro-04': 'intro-04',
  'intro-05': 'intro-05',
  'intro-06': 'intro-06',
  'intro-08': 'intro-08',
  'intro-09': 'intro-09',
}
