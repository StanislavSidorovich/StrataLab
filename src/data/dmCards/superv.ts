// Data Mining study cards, part "superv". Generated once from research/exam-bank/out/dm-cards.md, edited by hand since.
import type { DmCard } from './types'

export const CARDS: DmCard[] = [
  {
    id: "sup-03",
    title: "K-Nearest Neighbors (KNN) & KNN Imputation",
    level: "Exam+",
    oneLine: "Non-parametric distance-based method that predicts a query's class (or imputes a missing value) from its k closest training neighbors.",
    figure: { src: 'figures/dm/card-knn.svg', caption: "The card's example: four labelled points and the query Q.", see: "the circle grows until it holds k points. Here both k = 1 and k = 3 answer A." },
    formula: ["d(q, p) = √( ∑ (q_v − p_v)² )","Predict majority class (or mean/mode for imputation) among the k smallest distances."],
    example: ["Training points P1=(1,1, A), P2=(2,1, A), P3=(4,4, B), P4=(5,4, B); query Q=(2,2).","1. d(Q,P1)=√2 ≈ 1.41 (A); d(Q,P2)=√1 = 1.00 (A); d(Q,P3)=√8 ≈ 2.83 (B); d(Q,P4)=√13 ≈ 3.61 (B).","2. 1-NN picks P2 -> Class A.","3. 3-NN picks {P2(A), P1(A), P3(B)} -> 2 A vs 1 B -> Class A."],
    trap: "Confusing k in KNN (voting neighbors in supervised learning) with k in K-Means (clusters in unsupervised learning). Small k gives jagged, noisy boundaries; large k smooths boundaries.",
    remember: ["Always scale features before KNN so large-range columns do not dominate Euclidean distance.","1-NN imputation copies the value from the single closest neighbor on observed features."],
  },
  {
    id: "sup-01",
    title: "Supervised vs. Unsupervised Learning & Classification vs. Regression",
    level: "Exam+",
    oneLine: "Supervised learning trains on labeled targets for Classification (categorical target) or Regression (numeric target), unlike unlabeled Unsupervised learning.",
    formula: ["Weighted entropy after tree split: H_after = (N_1 / N) × H_1 + (N_2 / N) × H_2","Tree error rate = 1 − (∑ C_i) / N","where N is parent count, N_1, N_2 are child counts, H_1, H_2 are child entropies, and C_i are correctly classified cases per leaf."],
    example: ["A classification tree node (N = 10, H_parent = 0.971) splits into Left (N_1 = 4, H_1 = 0.500) and Right (N_2 = 6, H_2 = 0.800).","1. H_after = (4/10) × 0.500 + (6/10) × 0.800 = 0.200 + 0.480 = 0.680.","2. Information Gain = 0.971 − 0.680 = 0.291 (entropy decreased)."],
    trap: "Confusing classification (predicting known discrete categories) with clustering (discovering unlabeled groups), or assuming a split reduced entropy without computing the weighted average H_after.",
    remember: ["Classification predicts categorical targets; Regression predicts continuous numeric targets.","Decision tree paths can be read directly as axis-aligned rectangular splits in 2D feature plots."],
  },
  {
    id: "sup-02",
    title: "Supervised after Unsupervised (Cluster-then-Predict)",
    level: "Basic",
    oneLine: "Clusters unlabeled data first to generate cluster IDs, then trains a supervised classifier on those IDs to score new unseen points.",
    formula: ["Pipeline: Unlabeled Data -> Clustering (assigns cluster IDs) -> Supervised Classifier -> Predict cluster ID for new points."],
    example: ["After running DBSCAN on 1,000 customers to get 4 cluster labels, train a KNN or Decision Tree on those labels so new signups are assigned automatically."],
    trap: "Assuming Hierarchical Clustering or DBSCAN can natively classify new unseen points without a downstream supervised step.",
    remember: ["Clustering errors propagate into the downstream supervised classifier."],
  },
]
