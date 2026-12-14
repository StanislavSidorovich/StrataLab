// Data Mining study cards, part "reduct". Generated once from research/exam-bank/out/dm-cards.md, edited by hand since.
import type { DmCard } from './types'

export const CARDS: DmCard[] = [
  {
    id: "prep-14",
    title: "Data Reduction (Duplicates, Redundancy, Missingness, Unary, Dimensionality)",
    level: "Exam+",
    oneLine: "Removes redundant rows and uninformative or collinear features to prevent overfitting and the curse of dimensionality.",
    formula: ["Drop ID-verified duplicate rows, one variable from each multicollinear pair (|r| > 0.8 rule of thumb; slide 34 of L02), unary constants, and columns with ≥ 90% missing values (unless missingness carries signal, then convert to a binary flag)."],
    example: ["A 100-row table has Customer_ID, Age, Year_Birth, Country = \"PT\" (100 rows), and Donation_EUR (95 missing, 5 positive values).","1. Drop duplicate rows only where Customer_ID repeats.","2. Drop Age or Year_Birth (redundant pair).","3. Drop Country (unary constant).","4. Convert Donation_EUR into a binary donated flag (1 if present, 0 if missing)."],
    trap: "Deleting identical attribute rows when no unique ID proves they belong to the same entity, or dropping a ≥ 90% missing column that actually encodes a meaningful event (like donating).",
    remember: ["Dimensionality reduction mitigates the curse of dimensionality, where distances become less discriminative as features grow.","Inspect nearly-unary variables against the target before discarding them."],
  },
]
