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
    oneLine: "Unlike unsupervised clustering, supervised learning predicts known labels as a category (Classification) or a number (Regression); decision trees classify by splitting data into purer groups.",
    plain: [
      "With labeled loan records, predicting Default (Yes/No) is Classification, while predicting loan amount in euros is Regression.",
      "A decision tree classifies by asking one threshold question at a time (such as Income < 2,000), cutting a 2D plot into straight, axis-aligned rectangles.",
      "To choose the best split, it measures Entropy H (how mixed a group is: 0 = one pure class, 1 = even 50/50 split of two classes) and picks the split with the largest Information Gain (drop in weighted entropy).",
    ],
    figure: { src: 'figures/dm/card-tree-split.svg', caption: "A one-split tree on 10 records and the cut it makes in the plane.", see: "the left part holds one class only, so its entropy is 0; a split is a straight line parallel to an axis." },
    formula: [
      "Entropy: H = -∑ p_c log₂(p_c), where p_c is the share of class c in the node",
      "H_after = (N_1 / N) × H_1 + (N_2 / N) × H_2,   Information Gain = H_parent - H_after",
      "Tree error rate = 1 - (∑ C_i) / N, where C_i is majority-class correct cases in leaf i",
    ],
    example: [
      "Parent node (N = 10: 6 Yes, 4 No) splits into Left (N_1 = 4: 4 Yes, 0 No) and Right (N_2 = 6: 2 Yes, 4 No).",
      "1. H_parent = -(0.6 log₂ 0.6 + 0.4 log₂ 0.4) ≈ 0.971; H_1 = 0 (pure); H_2 = -(2/6 log₂(2/6) + 4/6 log₂(4/6)) ≈ 0.918.",
      "2. H_after = (4/10) × 0 + (6/10) × 0.918 = 0 + 0.551 = 0.551; Information Gain = 0.971 - 0.551 = 0.420.",
      "3. Predicting each leaf's majority class gets 4 + 4 = 8 correct, so error rate = 1 - 8/10 = 0.20 (20%).",
    ],
    trap: "Confusing classification (predicting known discrete categories) with clustering (discovering unlabeled groups), or assuming a split reduced entropy without computing the weighted average H_after.",
    remember: ["Classification predicts categorical targets; Regression predicts continuous numeric targets.","Decision tree paths can be read directly as axis-aligned rectangular splits in 2D feature plots."],
  },
  {
    id: "sup-02",
    title: "Supervised after Unsupervised (Cluster-then-Predict)",
    level: "Basic",
    oneLine: "Handles new unseen points after transductive clustering (such as hierarchical clustering or DBSCAN) via a downstream supervised classifier, or via DBSCAN's direct core-point rule.",
    formula: [
      "Cluster-then-predict: Unlabeled X -> Clustering -> Cluster IDs -> Supervised Classifier (X -> Cluster ID) -> Score new points.",
      "DBSCAN direct rule: new point within ε of a core point joins that core point's cluster (nearest core point breaks ties); border and noise points cannot pass on a cluster.",
    ],
    example: [
      "After DBSCAN (ε = 1.0) groups 500 shoppers into 3 clusters plus noise, two new shoppers arrive:",
      "1. Direct core-point rule: Shopper A sits 0.6 from a Cluster 1 core point (0.6 <= 1.0) -> joins Cluster 1. Shopper B sits 0.4 from a noise point and 1.8 from every core point -> labeled noise.",
      "2. Cluster-then-predict: train a shallow decision tree on the cluster labels (either dropping noise or keeping it as a class) to score new shoppers and read segment rules.",
    ],
    trap: "Claiming DBSCAN has no direct way to place new points (it can use core points within ε, though clusters do not update until refitted), or treating high classifier accuracy on cluster labels as proof that the clusters are true or useful (it only shows how faithfully the classifier copies the partition).",
    remember: [
      "Inductive methods (K-Means, SOM, GMM, Fuzzy C-Means) score new cases natively; transductive methods (hierarchical, DBSCAN, HDBSCAN, spectral) do not.",
      "Refit the clustering when many new or shifted cases accumulate.",
    ],
    plain: [
      "Inductive clustering methods (K-Means via nearest centroid, SOM via BMU, GMM via responsibilities, Fuzzy C-Means via memberships) score new cases directly.",
      "Transductive methods (hierarchical clustering, DBSCAN, HDBSCAN, spectral clustering) only label the training sample they saw, and re-running them on new data can change existing clusters.",
      "There are two ways to place unseen points: train a supervised classifier (such as a shallow decision tree) on the cluster labels (cluster-then-predict, which also turns clusters into readable rules), or for DBSCAN, assign a new point directly to the cluster of a core point within radius ε (nearest core point breaks ties; otherwise noise).",
    ],
  },
]
