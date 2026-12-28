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
  {
    id: "sup-04",
    title: "Placing New Points: Inductive vs. Transductive, DBSCAN Core Rule and Small Trees",
    level: "Core",
    oneLine: "Transductive methods like DBSCAN label only seen data, so place new cases using the core-point rule or a small decision tree trained on cluster labels.",
    plain: [
      "Suppose you segment existing shoppers this month, and 50 new shoppers sign up next month. Re-clustering everyone from scratch can shift boundaries and rename every segment.",
      "Inductive clustering builds a model that directly scores unseen cases: k-means (nearest centroid), SOM (Self-Organizing Map, via BMU, Best Matching Unit), GMM (Gaussian Mixture Model), and fuzzy c-means.",
      "Transductive clustering labels only the fitted sample and has no built-in predict step: DBSCAN (Density-Based Spatial Clustering of Applications with Noise), HDBSCAN (Hierarchical DBSCAN), hierarchical clustering, and spectral clustering.",
      "Two ways forward: (1) DBSCAN core-point rule, where a new point joins the cluster of a core point within radius ε (epsilon); or (2) train a small decision tree on cluster labels to both place new points and explain clusters with simple rules.",
    ],
    formula: [
      "DBSCAN core rule: if new point q is within ε of >= 1 core point -> cluster of nearest core point; else -> noise.",
      "Explainable tree: train shallow classifier on X -> cluster label (decide whether to drop noise or keep it as a class).",
    ],
    example: [
      "DBSCAN (ε = 2.0) fitted on cafes leaves Core A at (0, 0) in Cluster 1, Border B at (1.5, 0) in Cluster 1, Noise N at (4.0, 0), and Core C at (8.0, 0) in Cluster 2.",
      "1. New cafe P1 at (1.2, 0.9): distance to Core A is √(1.2² + 0.9²) = √(1.44 + 0.81) = √2.25 = 1.50 ≤ 2.0 -> Cluster 1.",
      "2. New cafe P2 at (3.2, 0): distance to Noise N is 0.80 and to Border B is 1.70, yet distance to Core A is 3.2 and Core C is 4.8 (both > 2.0) -> Noise, because only core points pass on clusters.",
      "3. A depth-2 tree trained on cluster labels (noise left out) turns clusters into readable cuts and scores new cafes quickly, though it also routes future noise into some cluster.",
    ],
    trap: "Letting a nearby border or noise point pass its label in DBSCAN, or thinking high test accuracy on a cluster-label tree proves the clusters themselves are useful or true.",
    remember: [
      "The core-point rule does not update clusters; refit DBSCAN once many new points accumulate.",
      "Test accuracy on a cluster-label tree measures only how faithfully the tree copies the partition.",
    ],
  },
  {
    id: "sup-05",
    title: "Semi-Supervised Learning: Label Propagation, Self-Training and Confirmation Bias",
    level: "Core",
    oneLine: "Uses a few human labels plus many unlabeled cases under the cluster assumption via cluster-then-label, label propagation, or self-training.",
    plain: [
      "Labeling medical scans takes an expert's time, while thousands of unlabeled scans sit ready on disk. Semi-supervised learning uses both, assuming cases in the same dense cluster share a label (the cluster assumption).",
      "Three main methods: cluster-then-label (cluster all data, then name each cluster from its labeled members), label propagation (labels flow along a similarity graph), and self-training (a model labels its own most confident predictions).",
      "Label propagation stores a label vector F_i per case (1 for its known class, 0 for others; unlabeled start at 0), repeats Spread (average neighbors' F_j) and Reset (restore known labels) until convergence, and picks the largest entry of F_i.",
      "Self-training trains on known labels, predicts probabilities p on unlabeled cases, adds confident cases (such as p ≥ 0.9) as labels, and retrains. Watch out for confirmation bias: an early confident mistake becomes a label and reinforces itself.",
    ],
    formula: [
      "Label propagation: Start F_i = known label or (0, 0) -> Spread F_i <- mean of neighbors' F_j -> Reset known F_i -> Repeat until stable.",
      "Self-training: Train on labeled -> Predict p on unlabeled -> Add cases with p ≥ 0.9 -> Retrain (stop when none ≥ 0.9).",
    ],
    example: [
      "Chain graph 1 - 2 - 3 - 4 plus isolated scan 5; known labels: 1 = Pos (1, 0), 4 = Neg (0, 1); unlabeled 2, 3, 5 start at (0, 0).",
      "1. Round 1 Spread + Reset: F_2 = mean(F_1, F_3) = (0.50, 0.00); F_3 = mean(F_2, F_4) = (0.00, 0.50); 1 and 4 reset; isolated 5 stays (0, 0).",
      "2. Round 2 Spread + Reset: F_2 = ((1, 0) + (0, 0.50)) / 2 = (0.50, 0.25) -> Pos; F_3 = ((0.50, 0) + (0, 1)) / 2 = (0.25, 0.50) -> Neg.",
      "3. Disconnected node 5 has no path to any labeled scan, so it stays unlabeled.",
    ],
    trap: "Assuming unlabeled data always beat a classifier trained on the few labels alone: unlabeled data help when classes follow clusters (like rings), while self-training can drop accuracy through confirmation bias.",
    remember: [
      "Always reset known labels after every spread step in label propagation so seed labels keep feeding the graph.",
      "In self-training, a high confidence threshold (like p ≥ 0.9) does not guarantee a prediction is right.",
    ],
  },
  {
    id: "sup-06",
    title: "Self-Supervised Learning and the Four Ways to Learn",
    level: "Core",
    oneLine: "Pre-trains an encoder on unlabeled data with a data-made pretext task (zero human labels), then reuses that encoder on a real task with few labels.",
    plain: [
      "Think of practicing a language by covering one word in each newspaper sentence and guessing it: nobody had to grade your worksheets, yet you still learn how words fit together.",
      "Self-supervised learning works in two stages. Stage 1 pre-trains an encoder plus a pretext head on unlabeled data using labels created from the data itself (zero human labels). Stage 2 drops the pretext head, keeps the encoder, and fine-tunes a new small head on a few real labels.",
      "Three pretext tasks: masked or next-word prediction (BERT, Bidirectional Encoder Representations from Transformers; GPT, Generative Pre-trained Transformers), contrastive matching of two altered image views (SimCLR, Simple Framework for Contrastive Learning), and predicting k-means cluster IDs (DeepCluster).",
      { rows: [["Unsupervised", "No labels -> groups/maps (k-means, DBSCAN, SOM); watch out: no answer to check against"], ["Self-supervised", "Data-made labels -> reusable features (BERT, SimCLR, DeepCluster); watch out: pretext must teach useful features"], ["Semi-supervised", "Few human labels + many unlabeled -> classifier (label propagation, self-training); watch out: needs classes to follow clusters"], ["Supervised", "Every training case labeled -> classifier/regressor (tree on cluster labels); watch out: costly labels copy the labeler's view"]] },
    ],
    formula: [
      "Stage 1 (Pre-training, 0 human labels): Unlabeled data -> Pretext task -> Encoder + Pretext head.",
      "Stage 2 (Fine-tuning, few human labels): Labeled data -> Copied Encoder + New small head -> Real task.",
    ],
    example: [
      "A clinic has 100,000 unlabeled patient notes and only 50 notes labeled by doctors for rare side effects.",
      "1. Stage 1: hide random words in the 100,000 notes ('reports mild [MASK]') and train an encoder + pretext head with zero doctor labels.",
      "2. Stage 2: discard the word-guessing head, attach a small side-effect head to the copied encoder, and fine-tune on the 50 labeled notes.",
      "3. By contrast, semi-supervised learning would use those 50 doctor labels together with the 100,000 unlabeled notes directly from the start.",
    ],
    trap: "Confusing self-supervised learning with semi-supervised learning: Stage 1 of self-supervised learning uses zero human labels, whereas semi-supervised learning starts with a few human labels.",
    remember: [
      "After self-supervised pre-training, keep the encoder and drop the pretext head.",
      "The four ways to learn are ordered by the labels they need: none, data-made, few + unlabeled, all labeled.",
    ],
  },
]
