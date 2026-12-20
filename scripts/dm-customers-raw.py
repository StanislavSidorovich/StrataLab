"""Makes the raw table of the Data Mining "Whole project" chapter: UCI Wholesale customers, dirty on purpose for teaching.

    python scripts/dm-customers-raw.py "<path to Wholesale customers data.csv>"

Source: M. Cardoso, Wholesale customers, UCI Machine Learning Repository, https://doi.org/10.24432/C5030X, CC BY 4.0
(https://archive.ics.uci.edu/dataset/292/wholesale+customers; the zip holds `Wholesale customers data.csv`, 440 x 8).
Writes public/datasets/dm/project/customers_raw.csv (442 x 8). Seeded (seed 42), so a rerun gives the same bytes:
  - Channel (1, 2) and Region (1, 2, 3) become the words of the data description: Horeca / Retail, Lisbon / Oporto / Other
  - 6 values of Frozen and 7 of Detergents_Paper removed, 5 values of Region removed, 3 values of Region replaced by "?"
  - 2 rows repeated (appended at the end, each copy exactly equal to an earlier row)
The licence of the result is the licence of the source (CC BY 4.0), the changes are Quaera's.
"""
import sys
from pathlib import Path

import numpy as np
import pandas as pd

OUT = Path(__file__).resolve().parent.parent / 'public' / 'datasets' / 'dm' / 'project' / 'customers_raw.csv'
SEED = 42

df = pd.read_csv(sys.argv[1])
assert df.shape == (440, 8), df.shape
df['Channel'] = df['Channel'].map({1: 'Horeca', 2: 'Retail'})
df['Region'] = df['Region'].map({1: 'Lisbon', 2: 'Oporto', 3: 'Other'})
df = df.astype({'Frozen': 'Int64', 'Detergents_Paper': 'Int64'})

rng = np.random.default_rng(SEED)
rows = rng.permutation(len(df))  # distinct rows for every kind of damage
cuts = {'Frozen': 6, 'Detergents_Paper': 7, 'Region_nan': 5, 'Region_q': 3, 'dup': 2}
at, start = {}, 0
for key, n in cuts.items():
    at[key] = np.sort(rows[start : start + n])
    start += n
df.loc[at['Frozen'], 'Frozen'] = pd.NA
df.loc[at['Detergents_Paper'], 'Detergents_Paper'] = pd.NA
df.loc[at['Region_nan'], 'Region'] = np.nan
df.loc[at['Region_q'], 'Region'] = '?'
out = pd.concat([df, df.loc[at['dup']]], ignore_index=True)
OUT.parent.mkdir(parents=True, exist_ok=True)
out.to_csv(OUT, index=False, lineterminator='\n')
print(out.shape, 'gaps', out.isna().sum()[lambda s: s > 0].to_dict(), '? in Region', int((out['Region'] == '?').sum()), 'duplicates', int(out.duplicated().sum()))
