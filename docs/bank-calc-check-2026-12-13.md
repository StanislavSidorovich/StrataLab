# Bank check of 2026-12-13: calculation questions, SQL Server semantics, spot-read

Antigravity (Gemini) wrote the drafts `dbms-A` (103 mcq, lessons 9-13) and `dm` (220: 150 mcq, 50 tf, 20 essay) from the course slides and the digest. This is what was verified before they went into Lab (`src/data/examBanks/`). Public banks, `source: "own"` only.

## 1. DM: all 54 `calc: true` questions recomputed

`python scripts/dm-calc-check.py src/data/examBanks/dm.bank.json` recomputes each answer from the numbers in the stem or table (z-score with n-1, min-max, robust scaler, support / confidence / lift, Tufte's lie factor, K-Means assignment and SSE, silhouette, SOM BMU and weight update with h, quantization error, k-NN and 1-NN imputation, RFM score, leverage, break-even response rate, migration-table retention and net change, tree error rate and weighted entropy) and compares it with the option marked right. For the tables it also checks that row and column totals add up.

**Result: 0 mismatches.** Every right option, every `why` worked solution and every stem rounding is correct. The distractors were spot-checked too: the "typical slip" values in the wrong options (population sd, squared distance, reversed ratio, unweighted mean and so on) are the numbers those slips really give. Notes:

- Robust scaler (`dm-prep-08-005`, `-006`): quartiles depend on the method (linear interpolation vs median of halves). For these two data sets both give the same Q1 and Q3, so the answer does not depend on the method.
- `dm-prep-08-002`: the stem says sample sd (n-1); the population-sd slip (-1.68) is a listed distractor. Good.
- `dm-assoc-005` shows as 20% in the option and 0.20 in the script: same number.

| id | what | computed | stated right answer | result | note |
|---|---|---|---|---|---|
| dm-clust-04-001 | Euclid (1,5,2)-(3,2,8) | 7 | 7 | OK |  |
| dm-clust-04-002 | Manhattan | 9 | 9 | OK |  |
| dm-clust-04-003 | cosine distance | 0.2 | 0.20 | OK |  |
| dm-kmeans-01-001 | new centroids | [(np.float64(2.0), np.float64(2.0)), (np.float64(7.0), np.float64(6.0))] | C1 = (2, 2) and C2 = (7, 6) | OK | right: C1=(2,2), C2=(7,6) |
| dm-kmeans-01-002 | SSE | 44 | 44 | OK |  |
| dm-hier-01-003 | first merge pair | Hub2+Hub3 | false | OK | statement says Hub1+Hub2: false |
| dm-eval-03-001 | s(P1) | 0.6 | 0.60 | OK |  |
| dm-eval-03-002 | s(Q) | -0.4 | -0.40 | OK |  |
| dm-som-02-001 | BMU N2 update | [0.9, 0.1, 0.8] | N2 updates to [0.90, 0.10, 0.80] and N1 stays unchanged | OK | d2=[0.96, 0.24] |
| dm-som-02-002 | BMU update | [0.12, 0.88, 0.76, 0.12] | N2 updates to [0.12, 0.88, 0.76, 0.12] | OK | d2=[1.0, 0.28, 0.67] |
| dm-som-02-003 | N2 update (h=.5) | [0.55, 0.8, 0.3] | [0.55, 0.80, 0.30] | OK | d2=[0.08, 0.68, 1.44] |
| dm-som-02-004 | BMU distance | 0.5 | N1, with Euclidean distance 0.50 | OK | N1; {'N1': 0.5, 'N2': 1.0, 'N3': 0.6, 'N4': 1.3} |
| dm-som-02-005 | N2 update (h=.25) | [0.54, 0.46, 0.6] | [0.54, 0.46, 0.60] | OK | d2=[0.24, 0.32, 1.08] |
| dm-som-02-007 | N1 update | [0.8, 0.2, 0.6] | true | OK | statement true |
| dm-som-05-001 | BMU distances | 0.6 | x3 has the worst representation (BMU distance 0.60) | OK | [0.3, 0.5, 0.6] |
| dm-som-05-002 | quantization error | 0.5 | 0.50 | OK |  |
| dm-prep-05-001 | Premium mean | 130 | 130 | OK |  |
| dm-prep-05-002 | median | 22 | 22 | OK |  |
| dm-prep-05-003 | mean incl. 0 | 14 | 14 | OK |  |
| dm-prep-05-005 | mode | Silver | false | OK | statement says Gold: false |
| dm-prep-08-001 | z of 15 (sample sd) | 0 | 0 | OK |  |
| dm-prep-08-002 | z of 14 (n-1) | -1.5 | -1.5 | OK | population sd would give -1.68 |
| dm-prep-08-003 | min-max of 2000 | 1 | 1 | OK |  |
| dm-prep-08-004 | min-max of 350 | 0.25 | 0.25 | OK |  |
| dm-prep-08-005 | robust scaler | 3 | 3 | OK | median 16.0, Q1 12.0, Q3 20.0; Tukey halves give 3.0 (same: True) |
| dm-prep-08-006 | robust scaler | -0.75 | -0.75 | OK | median 22.0, Q1 14.0, Q3 30.0; Tukey halves give -0.75 (same: True) |
| dm-prep-08-007 | min-max of 45 | 0.25 | false | OK | statement says 0.375: false |
| dm-prep-08-008 | z of 35 | 1 | true | OK | statement says 1: true |
| dm-rfm-01-001 | leverage C | 3.5 | 3.50 | OK | totals: customers 1000, revenue 100000 OK |
| dm-rfm-01-002 | break-even response | 0.06 | 0.06 | OK |  |
| dm-rfm-02-001 | RFM of C1 | 3.67 | 3.67 | OK | R=5 F=4 M=2 |
| dm-rfm-03-001 | High retention / churn | 80.0% / 5.0% | 80.0% retention and 5.0% churn | OK | table sums verified; right option 80.0% and 5.0% |
| dm-rfm-03-002 | net base / Enterprise | +110 / -70 | Net base change of +110 customers; Enterprise changed by -70 | OK | table sums verified; right option +110 / -70 |
| dm-rfm-03-006 | Top retention / net | 80% / -50 | true | OK | statement true |
| dm-sup-01-001 | error rate | 0.18 | 0.18 | OK | n=250 |
| dm-sup-01-007 | weighted entropy after split | 0.75 | false | OK | gain 0.130 > 0: statement false |
| dm-sup-03-001 | 1-NN project | 16 | 16 | OK | Diogo |
| dm-sup-03-002 | 1-NN returns | 3.8 | 3.8 | OK | C |
| dm-sup-03-003 | 3-NN class | Low | Low risk | OK | [('Low', 2), ('High', 1)] [1.0, 1.41, 1.41]; 5-NN [('High', 3), ('Low', 2)] |
| dm-sup-03-004 | 3-NN class | Silver | Silver | OK | [('Silver', 2), ('Gold', 1)] [1.0, 1.41, 1.41] |
| dm-vis-04-001 | mean / median | 12, 8 | Mean = 12, Median = 8 | OK |  |
| dm-vis-06-001 | fences Spend | -18, 94 | [-18, 94] | OK |  |
| dm-vis-12-001 | lie factor | 5 | 5.00 | OK |  |
| dm-vis-12-002 | lie factor | 0.67 | 0.67, understating the true change outside [0.95, 1.05] | OK |  |
| dm-vis-12-003 | lie factor | 0.9778 | true | OK | statement true (inside [0.95,1.05]) |
| dm-vis-12-004 | lie factor | 1.2 | false | OK | statement false (1.20 outside) |
| dm-assoc-002 | support {Novel,Map} | 0.2 | 0.20 | OK |  |
| dm-assoc-003 | support | 0.375 | false | OK | statement says 0.75: false (0.75 is the confidence) |
| dm-assoc-005 | confidence | 0.2 | 20% | OK | 20% = 0.20 |
| dm-assoc-006 | confidence | 0.36 | 0.36 | OK |  |
| dm-assoc-007 | confidence | 0.6 | 0.60 | OK |  |
| dm-assoc-008 | confidence | 0.6 | true | OK | statement true |
| dm-assoc-010 | expected conf / lift | 0.25, 2 | Expected Confidence = 0.25, Lift = 2.00 | OK |  |
| dm-assoc-011 | lift | 0.8 | 0.80 | OK |  |

54 checked, 0 mismatches, calc questions not covered: []


## 2. DBMS-A: SQL Server semantics

- The 10 `sql.options` questions run on the exam library (`npm run bank:check`): the right option returns what the stem asks and each wrong one differs or fails.
- `dbms-l09-017` (ERROR: wrong option B returned the same rows as the right A): no member of the library data reviewed both book 1 and book 2, so A and B both returned 0 rows. Changed the books to 1 and 9 (member 1 reviewed both): A returns member 1, B returns nothing, C and D return members 1, 5, 6.
- `dbms-l09-020`: the right option (reviewed but never loaned) returned an empty result with this data. The question now asks loaned but never reviewed (`loans EXCEPT reviews` returns books 8, 10, 12, 15); the old right option is now a "reversed sets" distractor.
- The 8 questions with `code` + `table` were worked by hand: `l09-009` (1 row), `l09-013`, `l09-015` (AND before OR), `l10-009` (4 rows: a WHERE on the optional table turns the LEFT JOIN into an inner join), `l11-004` (NOT IN with a NULL deletes 0 rows), `l12-007` (WHILE with CONTINUE and BREAK prints 2, 4), `l12-008` (MAX 140), `l12-017` (a trigger reading `inserted` into scalar variables logs one row). All correct. Fixed two `why` texts that contradicted their option (`l12-007` A and D, `l11-004` D).
- `dbms-l13-016`: `SUM(BS) / SUM(BC)` is right on paper, but if the columns are integers T-SQL divides them as integers. Added a note to the `why` (cast one side to DECIMAL).
- The other ~85 non-code questions were read against SQL Server behaviour (UNIQUE allows one NULL, SCOPE_IDENTITY, IDENTITY_INSERT, TRUNCATE reseeds, TOP WITH TIES needs ORDER BY, one cascade path, INSTEAD OF before constraints, AFTER after constraints, inserted/deleted per statement, nested 32 levels, RECURSIVE_TRIGGERS off by default, SCHEMABINDING, Msg 4405). No factual error found.
- The report's "10 least sure": `l09-004`, `l10-004`, `l10-006`, `l10-011`, `l10-020`, `l11-003`, `l11-005` run and differ (the data has a NULL genre, ties between authors 2 and 5, a NULL member_id in loans, and shelf C1 holds no book); `l09-017` fixed (above); `l12-001` correct for SQL Server; `l13-017` correct (21/8 = 2.625, mean of 3, 2, 3 = 2.67).
- Style rebalance: the right option was the longest in 53 of 103 questions; it is now the longest in 14 (about 14%). 40 options were reworded (right ones shortened, wrong ones given the same kind of detail) without changing what they mean, `why` texts kept true. The 5 "options differ a lot in length" warnings are gone. Right answer position A 26, B 26, C 27, D 24.
- Topic id clash: `sql-subqueries` was in the starter bank ("Subqueries") and in dbms-A ("Subqueries in WHERE, FROM & SELECT"). Renamed dbms-A's to `sql-subqueries-forms`.

## 3. DM: the "15 least sure" and a spot-read of 20

Checked: `dm-vis-05-002` (kurtosis > 3 is heavy tails: correct; its `why` mentions that lecture 2 slide 29 swaps the labels), `dm-prep-02-002` (SMOTE interpolation and overlapping classes: correct), `dm-prep-08-002` (recomputed), `dm-prep-14-007` and `-011` (PCA order, t-SNE: correct), `dm-rfm-01-002` (recomputed), `dm-rfm-03-007` (essay: every row and column total of the 4x4 table adds up, 47,000 in total; +1,300 net, 75.5% retention, -700, 3,100 in vs 3,800 out, 29.6% and 4.5% all recompute; rubric has 4 points), `dm-clust-07-003` (Mean-Shift needs no K: correct), `dm-kmeans-01-002`, `dm-eval-03-001`, `dm-som-02-003`, `dm-som-05-002` (recomputed; q_e is the mean Euclidean BMU distance, the digest says the same), `dm-sup-01-001`, `-007` (recomputed), `dm-vis-11-002` (correct).

Spot-read of 20 random non-calc questions against `_digest/01-theory.md`: `dm-sup-01-003`, `-005`, `-008`, `dm-som-05-003`, `-06-002`, `-01-004`, `dm-rfm-03-004`, `dm-intro-10-001`, `dm-dbscan-01-003`, `dm-assoc-009`, `-012`, `dm-sup-03-007`, `dm-vis-10-001`, `-01-001`, `-08-001`, `-08-002`, `-11-004`, `dm-eval-01-001`, `-03-003`, `dm-prep-14-012`. No wrong fact. What I found:

- The RFM grid (`dm-rfm-03-004`: R=5, F=2 is Potential Loyalists; New R=5 F=1; Promising R=4 F=1; Loyal R=3-4 F=4-5), SOM evaluation (q_e, t_e, "minimizing q_e on a twisted map"), U-Matrix (dark = interior, bright = boundary), relevance vs redundancy (|r| > 0.8), internal validity (cohesion and separation) and the histogram vs bar chart rule all match the digest.
- **Decision trees are not in the lecture digest** (SUP-01 there is only supervised vs unsupervised, classification vs regression). `dm-sup-01-001`, `-003`, `-005`, `-007` (error rate of a tree, information gain, overfitting of a full tree, weighted entropy) come from past exams (2021-2C Q6/Q10, 2024 T/F 1), as `03-exam-format.md` says. They are fair for the exam but a student who only has the slides will not find them there. Kept; worth a line in the page.
- PCA ordering and t-SNE (`dm-prep-14-007`, `-011`, `-012`) are "mentioned in passing" in the lectures; the questions only use the textbook facts (PCA: orthogonal, ordered by variance; t-SNE: non-parametric, no projection for new rows). Kept.
- `dm-assoc-012` (lift 0.85, confidence 0.75: expected confidence 0.88) is a small calculation not marked `calc`. The arithmetic is right.
- **Style, not facts:** in `dm.bank.json` the right option is the longest in 75 of 150 mcq (50%, the report says so too). Not changed here (the checker warns above 50%). A student who picks the longest option scores about 50% on the mcq: worth a rewrite pass, as was done for dbms-A.

## 4. What is not covered

Nobody ran the DM questions that are not numeric against the original slides (only the digest); the digest is a summary. The 20 spot-read questions and the 15 flagged ones are covered; the other ~120 non-calc DM questions have not been read one by one.
