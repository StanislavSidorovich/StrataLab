// What lab.quaera.app/class/dm shows: the Data Mining topics of the next class. This is the one line that changes before a class
// (tests/dmClass.test.ts checks it against the task files and the question bank).
//
// A group is the part of a task id between `dm-code-` and the number (`dm-code-kmeans-03` is group `kmeans`), and it is the
// start of the bank's topic ids (`kmeans-01`, `kmeans-02`...), so one word picks the tasks AND the questions of the end test.
// Groups: vis, prep, kmeans, hier, dbscan, eval, som (see DM_GROUPS).
export const DM_CLASS_GROUPS: readonly string[] = ['kmeans', 'hier']

/** Which kinds of task are done in class; the others (write it yourself) are linked at the end as work for home. */
export const DM_CLASS_KINDS: readonly string[] = ['fix', 'pick']

/** Questions in the end-of-class test (fewer when the topics hold fewer pick-one and true/false questions). */
export const DM_CLASS_TEST_SIZE = 10

/** What the page calls each group. */
export const DM_GROUPS: Record<string, string> = {
  vis: 'Exploration and visualization',
  prep: 'Preprocessing',
  kmeans: 'K-Means',
  hier: 'Hierarchical clustering',
  dbscan: 'DBSCAN',
  eval: 'Comparing clusterings',
  som: 'Self-Organizing Maps',
}
