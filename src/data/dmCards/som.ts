// Data Mining study cards, part "som". Generated once from research/exam-bank/out/dm-cards.md, edited by hand since.
import type { DmCard } from './types'

export const CARDS: DmCard[] = [
  {
    id: "som-06",
    title: "SOM Visualizations (U-Matrix, Component Planes, Hit Maps, Linked Maps)",
    level: "Exam+",
    oneLine: "Reads a trained SOM across shared grid views: U-Matrix (borders), Component Planes (features), Hit Maps (counts), Overlays, Trajectories, and Linked Maps.",
    figure: { src: 'figures/dm/card-umatrix.svg', caption: "A U-matrix of a map trained on data with two groups.", see: "light areas are clusters (neighbouring units are alike); the dark ridge between them is the border." },
    formula: [
      "U(j) = (1 / |N(j)|) ∑(k ∈ N(j)) ||w_j - w_k|| (mean distance from prototype w_j to its grid neighbors N(j))",
      "Shading convention: light = low value (group interior on U-Matrix; low value on Component Planes and Hit Maps); dark = high value (border ridge on U-Matrix; high value on Component Planes and Hit Maps).",
    ],
    example: [
      "On a trained SOM grid:",
      "1. Unit A has 2 grid neighbors with prototype distances 0.20 and 0.30 -> U(A) = (0.20 + 0.30) / 2 = 0.25 (low, shaded light: inside a group).",
      "2. Unit B has 3 grid neighbors with prototype distances 0.80, 1.00, and 0.90 -> U(B) = (0.80 + 1.00 + 0.90) / 3 = 2.70 / 3 = 0.90 (high, shaded dark: a border ridge between groups).",
    ],
    trap: "Reading dark high-U cells as cluster centers: dark U-Matrix ridges mark large prototype jumps (borders between groups), while light low-U areas mark interiors where neighboring units are alike.",
    remember: [
      "Because every grid view shares the same unit layout, read the U-Matrix, Component Planes, Hit Map, and Overlays together.",
      "Hit counts are not strictly proportional to data density (magnification), and Overlays of non-input variables show association only, not causation.",
    ],
    plain: [
      "Think of transparent map sheets stacked over the same town: every grid view puts each unit j in the exact same spot so you can read them side by side.",
      "A U-Matrix (Unified Distance Matrix) colors each unit by its average prototype distance to its grid neighbors: light means low U (units sit close together inside a group) and dark means high U (a large jump marking a border ridge).",
      "Component Planes show one input feature's prototype values across the grid (light = low, dark = high); matching shading across two planes signals positive correlation, and opposite shading signals negative correlation.",
      "A Hit Map counts how many cases have each unit as their BMU (light = few, dark = many, grey = empty). Overlays paint variables left out of training (showing association only), Trajectories trace a case's BMU over time, and Linked Maps connect a grid region to the underlying cases (such as placing a new case on its BMU).",
    ],
  },
  {
    id: "som-02",
    title: "SOM Training Algorithm, Two-Phase Training & Magnification/Border Effects",
    level: "Exam+",
    oneLine: "Turns the three SOM ideas into a step-by-step update: find the closest unit, pull it and its grid neighbors toward the input, and shrink the step and reach over time.",
    plain: [
      "Imagine adjusting a net draped over stones: pick the knot closest to a stone, pull that knot and nearby knots toward it, and use smaller pulls as the net settles.",
      "At step t, measure straight-line distance ||x_t - w_j|| from input x_t to each unit's prototype w_j and pick the smallest (argmin_j means 'unit index j with the minimum') as BMU (Best Matching Unit) c.",
      "Move unit c and its grid neighbors toward x_t using learning rate alpha (written α(t), the step share) and neighborhood weight h_cj(t) based on grid distance ||r_c - r_j|| and neighborhood radius sigma (written σ(t)).",
      "Training runs in two phases: the ordering phase (large radius σ and α, about 1,000 steps, to untangle the map) and the convergence phase (small radius σ and α, at least 500 steps per unit, to fine-tune prototypes).",
      "Watch two map distortions: border effects (edge units have fewer grid neighbors and get pulled inward) and magnification (dense areas get slightly fewer units than their share of cases, while sparse areas get more).",
    ],
    figure: { src: 'figures/dm/card-som-update.svg', caption: "One training step on a 4 × 4 map. The star is the input; BMU is the best matching unit, the nearest neuron.", see: "the BMU and its grid neighbours move towards the input; neurons further away on the grid stay." },
    formula: [
      "d_j = ||x_t - w_j|| (Euclidean distance in data space),   BMU c = argmin_j(d_j)",
      "w_j(t+1) = w_j(t) + α(t) × h_cj(t) × (x_t - w_j(t))",
      "where x_t = input at step t, w_j = prototype of unit j, r_j = fixed grid position of unit j, α(t) ∈ (0, 1) = decaying learning rate, and h_cj(t) = neighborhood kernel controlled by radius σ(t).",
    ],
    example: [
      "Two neighboring units have prototypes w_1 = [1, 2] and w_2 = [5, 5]; input x_t = [2, 4]; learning rate α = 0.5, with h_11 = 1 for the BMU and h_12 = 0.5 for neighbor unit 2.",
      "1. Competition: d_1 = √((2 - 1)² + (4 - 2)²) = √(1 + 4) = √5 ≈ 2.24; d_2 = √((2 - 5)² + (4 - 5)²) = √(9 + 1) = √10 ≈ 3.16. Unit 1 is closest (BMU c = 1).",
      "2. Adaptation (BMU): w_1(t+1) = [1, 2] + 0.5 × 1 × ([2, 4] - [1, 2]) = [1, 2] + [0.5, 1.0] = [1.5, 3.0].",
      "3. Adaptation (neighbor): w_2(t+1) = [5, 5] + 0.5 × 0.5 × ([2, 4] - [5, 5]) = [5, 5] + [-0.75, -0.25] = [4.25, 4.75].",
    ],
    trap: "Assuming unit counts match raw data density: in 1D maps, unit density is proportional to (∝) p(x)^(2/3), where p(x) is data density, and in general dense regions get fewer units than their share while sparse regions get more.",
    remember: [
      "Training runs in two phases: the ordering phase (large α and σ to untangle the grid) followed by the convergence phase (small α and σ to fine-tune prototypes).",
      "Batch SOM training updates all prototypes together as h-weighted averages of assigned cases, needs no learning rate α, and does not depend on input order.",
    ],
  },
  {
    id: "som-01",
    title: "Self-Organizing Maps (SOM): Concept, Architecture & Biological Inspiration",
    level: "Core",
    oneLine: "Like K-Means, a Self-Organizing Map (SOM) groups data around prototypes, but places them on a 2D map so similar groups sit side by side.",
    plain: [
      "Picture a shop floor where similar products sit on neighboring shelves: a Self-Organizing Map (SOM) stretches a 2D grid of units over your data so similar cases land on nearby grid spots (preserving topology).",
      "A SOM is a neural network with two layers: an input layer holding one record's features, linked to a map (also called a lattice) of units. It has no output layer and no target.",
      "Each unit j lives in two spaces at once: a fixed position r_j on the 2D grid, and a learned prototype (weight vector) w_j with one number per input feature.",
      "During training, the unit whose prototype is closest to the input wins (BMU, Best Matching Unit), shares the win with its grid neighbors, and moves their prototypes toward the input.",
    ],
    formula: [
      "Three steps: Competition (closest unit, BMU, wins), Cooperation (grid neighbors around the BMU join in), Adaptation (BMU and grid neighbors move their prototypes w_j toward input x).",
    ],
    example: [
      "Mapping 3-feature customer data [Age, Income, Spend] onto a 5x5 SOM creates 25 units. Each unit j keeps a fixed grid address r_j (such as row 2, column 3) while its 3-number prototype w_j = [w_Age, w_Income, w_Spend] moves in data space to match customers.",
    ],
    trap: "Confusing a unit's fixed 2D grid position r_j with its high-dimensional prototype w_j, assuming a SOM has an output layer or target, or expecting a standard SOM to output hard cluster labels without a later clustering step.",
    remember: [
      "A SOM preserves neighborhood topology: similar records map to nearby grid units, and the map has no output layer or target.",
      "Extreme values stretch the whole SOM map because distances compare prototypes to inputs; apply log transforms (such as log(1 + x)) and scale features before training.",
    ],
  },
  {
    id: "som-03",
    title: "SOM Lattice Parameters & Initialization (Size, Topology, Shape)",
    level: "Core",
    oneLine: "Sets SOM lattice size (using the 5√n rule), topology (rectangular vs hexagonal), shape (sheet, cylinder, or toroid), and linear or random initialization.",
    figure: { src: 'figures/dm/card-som-topology.svg', caption: "The neighbours of one neuron on a square and on a hexagonal grid.", see: "a hexagonal grid has six equally near neighbours, so the neighbourhood is rounder." },
    formula: [
      "Starting size: munits ≈ 5 × √n, with side ratio = √(λ_1 / λ_2) (two largest eigenvalues).",
      "Hexagonal sides: short ≈ round(√(munits / ratio × 0.866)),   long ≈ round(munits / short).",
      "Topology: rectangular (4 neighbors) vs hexagonal (6 neighbors). Shape: sheet, cylinder, or toroid.",
    ],
    example: [
      "For n = 100 customer records with side ratio √(λ_1 / λ_2) = 2.0 on a hexagonal sheet:",
      "1. Target unit count: 5 × √100 = 5 × 10 = 50 units.",
      "2. Short side: √(50 / 2.0 × 0.866) = √(25 × 0.866) = √21.65 ≈ 4.65, rounded to 5.",
      "3. Long side: round(50 / 5) = 10, giving a 5 × 10 = 50-unit hexagonal sheet where each interior unit has 6 neighbors.",
    ],
    trap: "Confusing topology (4 vs 6 neighbors) with shape (sheet, cylinder, or toroid), or claiming every rerun changes the map when linear (PCA, Principal Component Analysis) initialization plus batch training is deterministic.",
    remember: [
      "Start near 5√n units on a hexagonal sheet; larger maps give finer detail but create more empty units and train more slowly.",
      "Linear initialization along the top two principal components shortens the ordering phase and makes batch training reproducible.",
    ],
    plain: [
      "Before drawing a map of a city, you pick how big the paper is, how tiles connect, and whether edges wrap around.",
      "A common rule starts with about 5√n units for n cases, placing the long side along the main spread direction of the data using the ratio √(λ_1 / λ_2) of the two largest eigenvalues (variance along the top two principal components).",
      "Topology sets how units connect: rectangular grids give 4 immediate neighbors per interior unit, while hexagonal grids give 6 equally distant neighbors and avoid directional bias.",
      "Shape sets the boundary: a flat sheet (the usual choice), a cylinder, or a toroid (edges wrap around to remove border effects, though it is hard to draw).",
      "Initialization places starting prototypes either at random (which can leave folds and vary across runs) or linearly along the first two principal components (starting already ordered and giving repeatable maps with batch training).",
    ],
  },
  {
    id: "som-05",
    title: "SOM Evaluation Metrics (QE, TE, and Empty Units)",
    level: "Core",
    oneLine: "After training a SOM, judge map quality by reading three numbers together: fit to data (QE), map folds (TE), and empty units.",
    plain: [
      "A huge grid can hug every point closely while twisting or leaving many blank tiles, so judge a SOM with three checks together.",
      { rows: [[
      "QE (Quantization Error)",
      "average distance from each case to its BMU (Best Matching Unit); lower means closer fit",
    ], [
      "TE (Topographic Error)",
      "share of cases whose 1st and 2nd closest units are not grid neighbors; 0 means no folds",
    ], [
      "Empty units",
      "units with 0 cases mapped to them; a moderate share is normal because they sit between groups",
    ]] },
      "A small map with 0% empty units is often too coarse (high QE), while an oversized map lowers QE at the cost of many empty units and possible folds.",
    ],
    formula: [
      "QE = (1 / n) ∑(i=1..n) ||x_i - w_{c(i)}||",
      "TE = (1 / n) ∑(i=1..n) 1[u_1(x_i) and u_2(x_i) are not grid neighbors]",
      "where n = cases, w_{c(i)} = prototype of case i's BMU, and u_1(x_i), u_2(x_i) = 1st and 2nd closest units.",
    ],
    example: [
      "Suppose n = 4 shoppers map onto a 2x3 grid (6 units): BMU distances are [0.20, 0.40, 0.60, 0.80], 1 shopper has non-adjacent 1st and 2nd closest units, and unit hit counts are [2, 0, 1, 0, 1, 0].",
      "1. QE = (0.20 + 0.40 + 0.60 + 0.80) / 4 = 2.00 / 4 = 0.50.",
      "2. TE = 1 / 4 = 0.25 (25% of shoppers show a fold).",
      "3. Empty units = 3 out of 6 (50%), sitting between populated units.",
    ],
    trap: "Choosing the largest map simply because it has the lowest QE: adding more prototypes always lowers QE (just like raising K lowers SSE), so read QE together with TE and empty units. Treating 0% empty units as the goal is also a mistake because empty units naturally mark gaps between groups.",
    remember: [
      "Low QE with high TE means a close fit on a twisted map; low TE with high QE means a smooth but coarse map.",
      "Compare QE and TE across maps trained on the same scaled data.",
    ],
  },
  {
    id: "som-04",
    title: "SOM Learning Rate Decay & Neighborhood Kernel Functions",
    level: "Core",
    oneLine: "Sets the two training dials of a SOM: how fast learning rate α(t) and radius σ(t) shrink over time, and how kernel h(d) weights grid neighbors around the BMU.",
    plain: [
      "Think of parking a car: make wide moves at first, then tiny adjustments at the end.",
      "In online training, decay schedules shrink learning rate α(t) from α_0 using either total steps T (Linear) or a time constant lambda (written λ, for Exponential and Inverse), where exp(u) means e^u. Radius σ(t) shrinks the same way; batch training schedules only σ(t).",
      "A neighborhood kernel h(d) weights unit j by its grid distance d = ||r_c - r_j|| from the BMU (Best Matching Unit) c, controlled by radius σ: Bubble gives 1 inside σ, Gaussian fades smoothly across the whole grid, Cut Gaussian fades like Gaussian inside σ and drops to 0 beyond σ, and Epanechnikov fades smoothly to 0 right at d = σ.",
    ],
    formula: [
      "Linear: α(t) = α_0 × (1 - t / T);   Exponential: α(t) = α_0 × exp(-t / λ);   Inverse: α(t) = α_0 / (1 + t / λ)",
      "Bubble: h(d) = 1 if d <= σ else 0;   Gaussian: h(d) = exp(-d² / (2σ²))",
      "Cut Gaussian: exp(-d² / (2σ²)) if d <= σ else 0;   Epanechnikov: max(0, 1 - d² / σ²)",
      "where t = step, T = total steps, λ = decay time constant, d = ||r_c - r_j|| (grid distance from BMU), and σ = neighborhood radius.",
    ],
    example: [
      "With α_0 = 0.4, T = 100, and λ = 20 at step t = 20:",
      "1. Linear α(20) = 0.4 × (1 - 20 / 100) = 0.4 × 0.8 = 0.32; Exponential α(20) = 0.4 × exp(-20 / 20) = 0.4 × 0.368 ≈ 0.147; Inverse α(20) = 0.4 / (1 + 20 / 20) = 0.4 / 2 = 0.20.",
      "2. At grid distance d = 2 with radius σ = 2: Gaussian h(2) = exp(-2² / (2 × 2²)) = exp(-0.5) ≈ 0.61; Cut Gaussian gives 0.61 at d = 2 and 0 at d = 3 (Gaussian stays at exp(-9 / 8) ≈ 0.32); Bubble gives 1; Epanechnikov gives max(0, 1 - 4 / 4) = 0.",
    ],
    trap: "Confusing grid distance d = ||r_c - r_j|| inside h(d) with data-space distance ||x - w_j||, or confusing fixed grid position r_j with neighborhood radius σ.",
    remember: [
      "Gaussian is the default kernel for smooth maps; Cut Gaussian and Epanechnikov stay smooth while skipping far units beyond σ.",
      "Batch SOM training needs no learning rate α(t), only a shrinking radius σ(t).",
    ],
  },
  {
    id: "som-07",
    title: "SOM Variants (GeoSOM, GHSOM, Two-Level SOM, Supervised SOM)",
    level: "Basic",
    oneLine: "Extends a standard SOM to geographic data (GeoSOM), nested growing hierarchies (GHSOM), discrete segments (two-level SOM), and target prediction (Supervised SOM).",
    formula: [
      "Two-level SOM: train SOM -> cluster the M prototypes (K-Means or Ward with grid connectivity) into K segments -> each case inherits its BMU's segment.",
      "GeoSOM: search for the BMU only among units within geographic tolerance k of the case's location.",
    ],
    example: [
      "An analyst trains a 6x8 SOM (48 prototypes) on 400 retail accounts, then runs Ward hierarchical clustering on those 48 prototypes (merging only grid neighbors) to form 4 contiguous map segments. Each account takes the segment of its BMU, and a new account gets placed via its BMU.",
      "For spatial regions such as city districts, GeoSOM uses geographic tolerance k so a district's BMU stays close to its map location.",
    ],
    trap: "Expecting a standard SOM to output discrete cluster IDs directly without a second clustering step on the prototypes (K-Means or Ward) or U-Matrix partitioning.",
    remember: [
      "Clustering the M prototypes instead of all n raw cases smooths noise and keeps a 2D map showing which segments touch.",
      "GHSOM needs extra settings and produces many small maps; Supervised SOM requires choosing the weight between input and target layers.",
    ],
    plain: [
      "A standard SOM builds one fixed 2D map of prototypes without hard segment IDs; four variants adapt it to special tasks.",
      { rows: [[
      "GeoSOM",
      "restricts BMU (Best Matching Unit) search to units near the case's geographic location, controlled by tolerance k",
    ], [
      "GHSOM (Growing Hierarchical SOM)",
      "grows map size dynamically and spawns child maps under units with high error for nested structure",
    ], [
      "Two-level SOM (K-Means SOM)",
      "clusters the trained prototypes with K-Means or Ward hierarchical clustering (often merging grid neighbors only) to give discrete segments",
    ], [
      "Supervised SOM",
      "adds a second layer holding a target class or numeric value for each unit, balanced by a layer weight",
    ]] },
    ],
  },
  {
    id: "som-08",
    title: "Preparing Features for a SOM",
    level: "Core",
    oneLine: "A Self-Organizing Map (SOM) compares cases by distance, so scaling, logs, feature weights, correlated columns, and missing values decide what the map learns.",
    plain: [
      "Imagine mapping gym members using Visits, Annual Spend, and three correlated body measures (Height, Chest, Waist): without preparation, Spend in euros overwhelms Visits and the three body columns triple-count size.",
      "Every feature's share of squared Euclidean distance (straight-line distance squared) is a modelling choice that must be planned and reported.",
      { rows: [["Different units", "use z-scores (mean 0, standard deviation 1); range scaling is pulled by extremes"], ["Skewed amounts/counts", "apply log(x), or log(1 + x) with zeros, before scaling so huge values do not stretch the map"], ["Categories", "one-hot encode and down-weight the block, or leave out and paint as an overlay later"], ["Correlated features", "drop, combine, or down-weight so one theme does not dominate the map"], ["Missing values", "find the BMU (Best Matching Unit) on available features only; read the missing value from that prototype"]] },
    ],
    formula: [
      "Multiplying a z-score feature by c multiplies its squared-distance weight by c^2 (squared).",
      "Missing value BMU: compute distance ||x - w_j|| using observed features only, then estimate the missing feature from w_BMU.",
    ],
    example: [
      "A gym member has z-scores Visits = 2.0 and Spend = 1.0, measured from a prototype at [0.0, 0.0].",
      "1. Unweighted squared distance = (2.0 - 0.0)^2 + (1.0 - 0.0)^2 = 4.0 + 1.0 = 5.0.",
      "2. Multiply Visits by c = 0.5 -> scaled Visits = 1.0; its squared contribution drops to c^2 = 0.5^2 = 0.25 of before (4.0 x 0.25 = 1.0), giving squared distance 1.0 + 1.0 = 2.0.",
      "3. For a new member with [Visits = 1.0, Spend = missing, Classes = 0.0], Unit A [1.2, 2.5, 0.0] has observed distance sqrt((1.0 - 1.2)^2 + 0^2) = 0.20, beating Unit B [0.0, 0.1, 1.0] at sqrt(1 + 1) = 1.41, so estimated Spend = 2.5.",
    ],
    trap: "Thinking multiplying a z-score by 0.5 cuts its squared-distance weight in half (it cuts it to 0.5^2 = 0.25, one quarter), or letting many one-hot columns or correlated features hijack the whole map.",
    remember: [
      "Apply log or log(1 + x) before z-score scaling on skewed amounts or counts.",
      "Estimating a missing value from the BMU works best when only one or a few features are missing.",
    ],
  },
  {
    id: "som-09",
    title: "SOM Map Size and Starting Point",
    level: "Core",
    oneLine: "Choose SOM grid size with 5 times the square root of n, set side lengths from the top two eigenvalues, and start with a flat linear sheet.",
    plain: [
      "Think of spreading a blanket over a long, narrow bed: you match the blanket's area to the bed, lay the long side along the bed's length, and start flat rather than crumpled in a ball.",
      "For n cases, the SOM Toolbox rule suggests about 5 x sqrt(n) units (sqrt means square root), with the side ratio set by sqrt(lambda_1 / lambda_2), where lambda_1 and lambda_2 are the two largest eigenvalues (variances along the two main data directions).",
      "A hexagonal grid uses a 0.866 spacing factor for the short side. Larger maps give finer detail but train slower and leave more empty units.",
      "Linear (PCA, Principal Component Analysis) initialisation lays prototypes as a flat sheet along the first two principal components, so the map starts ordered and batch training gives the exact same map every run; random starts can leave folds (higher TE, Topographic Error).",
    ],
    formula: [
      "Target units: munits = 5 x sqrt(n),   side ratio = sqrt(lambda_1 / lambda_2)",
      "Hexagonal grid: short side = round(sqrt(munits / ratio x 0.866)),   long side = round(munits / short side)",
    ],
    example: [
      "An online bookstore has n = 400 customers with largest eigenvalues lambda_1 = 4.0 and lambda_2 = 1.0.",
      "1. Target units: munits = 5 x sqrt(400) = 5 x 20 = 100 units.",
      "2. Side ratio: sqrt(4.0 / 1.0) = sqrt(4) = 2.0 (a 2 : 1 shape).",
      "3. Hexagonal short side: sqrt(100 / 2.0 x 0.866) = sqrt(43.3) = 6.58, rounded to 7.",
      "4. Long side: 100 / 7 = 14.29, rounded to 14 -> final map has 7 x 14 = 98 hexagonal units.",
    ],
    trap: "Forgetting the square root in side ratio sqrt(lambda_1 / lambda_2), dropping the 0.866 hexagonal factor, or assuming random and linear starts always converge to the same unfolded map.",
    remember: [
      "Linear initialisation plus batch training is deterministic and skips most of the ordering phase.",
      "Start from the 5 x sqrt(n) rule, then compare nearby sizes using Quantization Error (QE), Topographic Error (TE), and empty units.",
    ],
  },
  {
    id: "som-10",
    title: "The Batch SOM Algorithm",
    level: "Core",
    oneLine: "Batch SOM trains on all cases at once using neighbourhood-weighted averages, needs no learning rate, and reduces to k-means at radius zero.",
    plain: [
      "Instead of nudging prototypes after every single customer (online SOM), imagine collecting the whole day's orders and moving every warehouse straight to the weighted average of the orders in its zone.",
      "Each round runs three steps: assign every case i to its BMU (Best Matching Unit) c(i), update every prototype w_j simultaneously to the h-weighted average of cases, and shrink the neighbourhood radius sigma.",
      "Because prototypes jump directly to weighted averages, batch SOM needs no learning rate alpha and does not depend on the order of rows in the table.",
      "When sigma shrinks to 0 so h = 1 for the BMU only and 0 for all neighbours, each prototype becomes the plain mean of its own cases, which is the exact k-means centroid update.",
    ],
    formula: [
      "w_j = [ sum(i = 1..n) h_(c(i), j) x x_i ] / [ sum(i = 1..n) h_(c(i), j) ]",
      "where c(i) is the BMU of case x_i, h_(c(i), j) is the neighbourhood weight from unit c(i) to unit j, and sum means add over all n cases.",
    ],
    example: [
      "Four bakery orders P = (0, 2), Q = (2, 4), R = (4, 0), S = (6, 2) sit on a 3-unit chain 1 - 2 - 3 with BMUs P -> 1, Q -> 1, R -> 2, S -> 3, using bubble h (1 if grid distance <= sigma, else 0).",
      "1. With sigma = 1, unit 1 covers units {1, 2} (cases P, Q, R): w_1 = ((0 + 2 + 4)/3, (2 + 4 + 0)/3) = (2.0, 2.0).",
      "2. Unit 2 covers {1, 2, 3} (all 4 cases): w_2 = ((0 + 2 + 4 + 6)/4, (2 + 4 + 0 + 2)/4) = (3.0, 2.0); unit 3 covers {2, 3} (R, S): w_3 = (5.0, 1.0).",
      "3. Shrink to sigma = 0 (k-means step): unit 1 uses only P, Q -> w_1 = (1.0, 3.0); unit 2 -> (4.0, 0.0); unit 3 -> (6.0, 2.0).",
    ],
    trap: "Dividing the weighted sum by n instead of the sum of weights sum(h), or thinking Quantization Error (QE) must drop on every round (with wide sigma, smoothing can temporarily raise QE while the map untangles).",
    remember: [
      "Batch SOM is the standard choice for stored datasets: no learning rate to tune and independent of row order.",
      "Only radius sigma(t) is scheduled across the ordering and convergence phases.",
    ],
  },
]
