// The overview that opens before a chapter of the Data Mining course (`#course=dm&chapter=<id>`), in the shape of the DBMS "Why
// this topic" card: what it builds on, one problem with the customers data, where it shows up at work, what is inside, the exam
// trap. The Introduction's overview is also the map of the whole course. Facts come from the study cards (src/data/dmCards), the
// question bank and the project's tables; every number here is held to them by tests/dmWhy.test.ts. Plain English, short
// sentences, a term is explained where it first appears. Shown by src/ui/DmOverview.tsx.

export interface DmWhy {
  /** one line in the course map */
  line: string
  buildsOn: string
  problem: string
  atWork: string
  trap: string
}

/** What the exam looks like, as the mock exam page says it. */
export const DM_EXAM_FACTS = '30 questions in 45 minutes, marked out of 20. A wrong answer costs a quarter of a right one.'

export const DM_WHY: Record<string, DmWhy> = {
  intro: {
    line: 'Name the question and the steps before you touch the data.',
    buildsOn: 'Start here.',
    problem: 'A wholesale distributor keeps one table: 442 rows, where each row should be one customer, with yearly spend on six kinds of goods. The question is: which groups of customers are there, and what service does each need?',
    atWork: 'A project starts with a business question, not with an algorithm. CRISP-DM, the usual six-step process for a data project, goes from understanding the business to putting the result to use.',
    trap: 'In CRISP-DM, "Assess Model" checks the technical measures. "Evaluate Results" checks the business goals. They are different steps.',
  },
  vis: {
    line: 'Look at the data before you change it: types, spread, charts, correlation.',
    buildsOn: 'Builds on the business question from the Introduction.',
    problem: 'For detergents and paper goods, the median customer spends 813 a year and the largest spends 40,827. The median is the middle value when all are sorted. An average alone would hide this long tail.',
    atWork: 'Before any report or model, an analyst checks what each column is, what is missing, what is extreme and which columns move together.',
    trap: 'A correlation of 0 means no straight-line link, not no link. A U-shaped curve can give 0.',
  },
  prep: {
    line: 'Clean the table: gaps, odd values, scales, categories.',
    buildsOn: 'Builds on the list of faults found by looking at the data.',
    problem: 'The customers table has 2 repeated rows: every value matches another row, so we treat them as one customer saved twice. It also has some "?" marks and empty cells. After the repeats are dropped, 21 of 440 customers still have at least one gap.',
    atWork: 'Most of an analyst\'s time goes into cleaning. Wrong input gives a wrong result, however good the model is ("garbage in, garbage out").',
    trap: 'Filling gaps with the mean misleads on skewed data (a long tail on one side). Use the median there.',
  },
  reduct: {
    line: 'Drop rows and columns that add nothing.',
    buildsOn: 'Builds on a cleaned table.',
    problem: 'In data preparation we dropped 2 repeated rows. The table has no customer ID, so that was a decision, not a proof: two customers could have spent the same. All six amounts match, so one customer saved twice is far more likely. With an ID you could check.',
    atWork: 'Fewer, cleaner columns make a model faster and easier to explain. Too many columns make distances between rows less useful (the "curse of dimensionality").',
    trap: 'A column that is at least 90% empty can still matter, if being filled in is itself the signal (for example, a complaint date: most customers have none, and that tells you something).',
  },
  assoc: {
    line: 'Find items that are bought together.',
    buildsOn: 'Builds on a clean table of single purchases.',
    problem: 'The customers table holds yearly totals, so it cannot say which goods were in one order. For rules such as "bread, so also milk" the distributor needs a list of baskets: one set of items per order.',
    atWork: 'Shops use such rules to place products, plan offers and suggest "bought together" items.',
    trap: 'A rule with high confidence (how often Y comes with X) can still be bad: if Y is in most baskets anyway, lift is below 1. Lift compares the two.',
  },
  rfm: {
    line: 'Score existing buyers by Recency, Frequency and Monetary value.',
    buildsOn: 'Builds on purchase history: who bought, when and for how much.',
    problem: 'The customers table says how much each customer spent in a year, but not when they last bought or how often. RFM needs all three: Recency (days since the last purchase), Frequency and Monetary (total spend).',
    atWork: 'Marketing uses RFM to pick whom to reward, whom to win back and whom to leave alone.',
    trap: 'Few days since the last purchase is good, so it gets the high score 5. Do not rank Recency the same way as Frequency.',
  },
  clust: {
    line: 'Group similar customers when nobody has named the groups.',
    buildsOn: 'Builds on scaled features from data preparation.',
    problem: 'Nobody has told the distributor which kinds of customer it has. Clustering puts customers with similar spending into groups, using a distance between their rows.',
    atWork: 'Customer segments, unusual cases: any "which kinds are there?" question with no labelled answers.',
    trap: 'Do not choose the number of groups k by the lowest SSE (the total squared distance from each point to its group centre). It always falls as k grows.',
  },
  som: {
    line: 'Draw many-column data as a flat map.',
    buildsOn: 'Builds on scaled data and the idea of distance from clustering.',
    problem: 'Six spend columns cannot be drawn on one flat chart. A self-organising map (SOM) places similar customers on nearby cells of a small grid, so the structure can be seen.',
    atWork: 'Exploring many columns at once: where groups sit, which column is high in which area, which areas are empty.',
    trap: 'On a U-matrix (a picture of distances between neighbouring cells), high values are borders between groups, not centres of groups.',
  },
  superv: {
    line: 'Predict a label for a new case from labelled ones.',
    buildsOn: 'Builds on the groups found by clustering.',
    problem: 'The groups are made and a new customer arrives. Hierarchical clustering and DBSCAN cannot place a new point by themselves. A classifier, a model trained on the group labels, can.',
    atWork: 'Scoring new customers, spotting fraud, predicting who will leave.',
    trap: 'The k of k-nearest neighbours (how many neighbours vote) is not the k of k-means (how many clusters).',
  },
}

/** Half a line per topic: the question it answers. */
export const DM_TOPIC_ANSWERS: Record<string, string> = {
  'intro-01': 'How data mining, ML, AI and BI differ.',
  'intro-02': 'What a model learns compared with a program.',
  'intro-03': 'Which kind of algorithm and which measure fit.',
  'intro-04': 'Learning with labels, without, or by reward.',
  'intro-05': 'Describe, group, associate, classify or predict?',
  'intro-06': 'How CRISP-DM, SEMMA, KDD and others compare.',
  'intro-07': 'The six steps of a project and their order.',
  'intro-08': 'The five steps of the SAS cycle.',
  'intro-09': 'The path from a database to knowledge.',
  'intro-10': 'What to look at before modelling.',
  'vis-01': 'What is a row, what is a column, what is raw.',
  'vis-02': 'Is it a name, a rank or a real quantity?',
  'vis-03': 'Can this table be trusted as it is?',
  'vis-04': 'What is a typical value?',
  'vis-05': 'How spread out and how lopsided?',
  'vis-06': 'Which values of one column are extreme?',
  'vis-07': 'Does the data follow a normal curve?',
  'vis-08': 'Which columns repeat each other?',
  'vis-09': 'How strong is a straight-line link?',
  'vis-10': 'How strong is a link between ranks?',
  'vis-11': 'Which chart fits which variable?',
  'vis-12': 'Does the chart exaggerate the change?',
  'vis-13': 'How a full exploration goes on one dataset.',
  'prep-01': 'Which values are numbers and which are codes?',
  'prep-02': 'Why prepare data at all?',
  'prep-03': 'Which entries are impossible or placeholders?',
  'prep-04': 'Why is a value missing?',
  'prep-05': 'What to put in a gap, or whether to drop it.',
  'prep-06': 'Do the columns contradict each other?',
  'prep-07': 'What to do with extreme values.',
  'prep-08': 'How to put columns on one scale.',
  'prep-09': 'How to pull a long tail in.',
  'prep-10': 'Which new column says more than the old ones?',
  'prep-11': 'How to turn categories into numbers.',
  'prep-12': 'How to cut a number into intervals.',
  'prep-13': 'How to merge too many categories.',
  'prep-14': 'Which rows and columns can go?',
  'assoc-01': 'What a rule over baskets looks like.',
  'assoc-02': 'How often do the items appear together?',
  'assoc-03': 'Given X, how often is Y there too?',
  'assoc-04': 'Is that better than chance?',
  'assoc-05': 'The two steps of rule mining.',
  'assoc-06': 'Which itemsets can be skipped at once?',
  'assoc-07': 'How frequent itemsets are found level by level.',
  'assoc-08': 'Is the rule worth acting on?',
  'rfm-01': 'What Recency, Frequency and Monetary mean.',
  'rfm-02': 'How a customer gets a score from 1 to 5.',
  'rfm-03': 'Which segment, and what to do with it.',
  'rfm-04': 'How to tier customers by spend.',
  'clust-01': 'How grouping differs from predicting.',
  'clust-02': 'What makes a grouping good?',
  'clust-03': 'The four stages and which variables to use.',
  'clust-04': 'How far apart are two rows?',
  'clust-05': 'Similarity by straight-line correlation.',
  'clust-06': 'Similarity by rank correlation.',
  'clust-07': 'Which method family, and how to describe groups.',
  'clust-08': 'Can a point belong partly to several groups?',
  'clust-09': 'Groups as overlapping bell curves.',
  'kmeans-01': 'How k-means forms groups around centres.',
  'kmeans-02': 'What to use with outliers or categories.',
  'kmeans-03': 'How many clusters, and where to start.',
  'hier-01': 'How a tree of clusters is built and cut.',
  'hier-02': 'How the distance between two clusters is set.',
  'dbscan-01': 'Dense regions, edges and noise.',
  'dbscan-02': 'How to set the radius and the minimum points.',
  'eval-01': 'Judging groups with or without true labels.',
  'eval-02': 'How tight are the clusters?',
  'eval-03': 'Is each point in the right cluster?',
  'eval-04': 'How many components for a mixture model?',
  'som-01': 'What the map is and how it is wired.',
  'som-02': 'How the map learns: find, neighbours, move.',
  'som-03': 'Which size, shape and starting weights.',
  'som-04': 'How learning slows and neighbours matter less.',
  'som-05': 'Is the map any good?',
  'som-06': 'How to read the pictures of a map.',
  'som-07': 'Which variant for spatial data or hard groups.',
  'sup-01': 'Predict a category or a number?',
  'sup-02': 'How clusters can label new cases.',
  'sup-03': 'Classify or fill a gap from the closest cases.',
}
