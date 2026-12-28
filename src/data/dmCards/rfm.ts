// Data Mining study cards, part "rfm". Generated once from research/exam-bank/out/dm-cards.md, edited by hand since.
import type { DmCard } from './types'

export const CARDS: DmCard[] = [
  {
    id: "rfm-03",
    title: "RFM 10-Cluster Behavioral Segmentation & Retention Actions",
    level: "Exam+",
    oneLine: "Maps Recency (R) and Frequency (F) scores to 10 customer segments, and uses a transition table to track who stays, moves, or leaves.",
    plain: [
      "Place each buyer's (R, F) scores onto a 5x5 grid of 10 CRM (Customer Relationship Management) segments; Monetary spend (M) is added separately on the next card.",
      "Each segment gets its own action, from rewarding Champions to winning back once-loyal buyers who stopped purchasing.",
      "Over two periods, a transition table puts old segments in rows and new segments in columns: diagonal cells count stayers, off-diagonal cells count moves between segments, and a Churn column counts customers who left.",
      "Moves between segments change one segment's size, while company-wide net change depends only on new buyers minus total churn.",
    ],
    figure: { src: 'figures/dm/card-rfm-grid.svg', caption: "The ten segments on the grid of Recency and Frequency scores.", see: "find R across, then F up: (5, 1) is New, (5, 2) is a Potential loyalist, (1, 5) is one you cannot afford to lose." },
    formula: ["Retention rate = stayers / row_total,   Churn rate = lost / row_total","Net cluster change = entrances − exits","Net total change = acquisitions − total_churn"],
    example: ["Cluster A starts with 100 customers (80 stay, 10 move to B, 10 churn), 20 move from B into A, and 15 new acquisitions join A (B also loses 10 to churn).","1. A retention = 80 / 100 = 80%; A churn = 10 / 100 = 10%.","2. Net change in A = (20 + 15) − (10 + 10) = 35 − 20 = +15 (A grows to 115).","3. Overall net customer change = 15 − (10 + 10) = −5."],
    trap: "Confusing RFM grid segments (e.g., R=5, F=2 is Potential Loyalists, not New Customers R=5, F=1; R=1-2, F=5 is Can't lose them, not Hibernating).",
    remember: ["Tailor actions: reward Champions (R=5, F=4-5), onboard New Customers (R=5, F=1), win back Can't lose them (R=1-2, F=5).","In cell-based tables, diagonal cells are stayers and off-diagonal cells are segment migrations."],
  },
  {
    id: "rfm-01",
    title: "RFM Analysis Foundations, Metrics & Assumptions",
    level: "Exam+",
    oneLine: "Segments existing buyers by Recency (days since last purchase), Frequency (count), and Monetary (total spend).",
    formula: ["Avg_Monetary = Monetary / Frequency","Cluster Leverage = (% of total revenue) / (% of total customers)"],
    example: ["A customer spent Monetary = 600 across Frequency = 4 purchases: Avg_Monetary = 600 / 4 = 150. Separately, a cluster holding 10% of customers and 40% of revenue has Leverage = 40% / 10% = 4.0."],
    trap: "Confusing raw Recency days (lower is better) with Recency score 5 (higher is better, meaning bought very recently).",
    remember: ["RFM relies strictly on historical purchases (not new prospects) and assumes a fixed analysis window.","High Leverage (> 1) marks clusters generating disproportionate value per customer."],
  },
  {
    id: "rfm-02",
    title: "RFM Quintile Scoring & Composite RFM Score",
    level: "Core",
    oneLine: "Ranks customers into five equal 20% quintiles (5 = best, 1 = worst) for R, F, and M, then averages them into an RFM score.",
    formula: ["Recency sorted ascending (fewest days = 5); Frequency and Monetary sorted descending (highest = 5).","RFM_Avg = (R_score + F_score + M_score) / 3"],
    example: ["Five customers with Recency days A: 3d, E: 7d, C: 12d, D: 25d, B: 40d.","1. Sort ascending: A(3d)=5, E(7d)=4, C(12d)=3, D(25d)=2, B(40d)=1.","2. If C has R=3, F=4, M=5, then RFM_Avg = (3 + 4 + 5) / 3 = 12 / 3 = 4.0."],
    trap: "Sorting Recency descending instead of ascending (giving the oldest lapsed buyer a score of 5).",
    remember: ["5 quintiles across 3 dimensions yield 5 × 5 × 5 = 125 possible RFM cells.","Watch for ties at quintile boundaries when ranking discrete counts."],
  },
  {
    id: "rfm-04",
    title: "Monetary Score Tiering",
    level: "Basic",
    oneLine: "Stratifies customers into spending tiers (Platinum, Gold, Silver, Bronze) outside the 2D R-F grid.",
    formula: ["Pair the 10-cluster (R, F) segment with the Monetary tier to allocate retention budgets."],
    example: ["A Hibernating customer (R=1, F=2) in the Platinum Monetary tier (M=5) gets priority over a Bronze Hibernating customer (M=1)."],
    trap: "Ignoring Monetary completely because the 10-cluster behavioral grid uses only R and F.",
    remember: ["Do not allocate retention spend by Monetary alone without checking Recency and Frequency."],
  },
]
