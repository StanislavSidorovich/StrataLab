"""Builds the ready tables ("Start from here") of the Data Mining "Whole project" chapter.

    python scripts/dm-project-checkpoints.py

Reads public/datasets/dm/project/customers_raw.csv (made by scripts/dm-customers-raw.py) and writes next to it:
    customers_clean.csv    stage 2 result: duplicates dropped, '?' made missing, gaps imputed (median / mode)   440 x 8
    customers_scaled.csv   stage 3 result: six spend columns, log(1 + x), then MinMaxScaler                     440 x 6
    customers_labeled.csv  stage 4-5 result: customers_clean + label_km, label_ward, label_db                   440 x 11

The code is the same as the worked examples of the chapter (src/data/dmProject/*.json); tests/dmProject.test.ts runs those in
Pyodide and holds them to these files. Every random step has a fixed random_state (42), so a rerun gives the same bytes.
Data: UCI Wholesale customers (M. Cardoso, 2013), CC BY 4.0, adapted by Quaera (gaps, "?" and two duplicate rows added on
purpose, see customers_raw.csv); the tables made from it carry the same licence.
"""
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.cluster import DBSCAN, AgglomerativeClustering, KMeans
from sklearn.preprocessing import MinMaxScaler

OUT = Path(__file__).resolve().parent.parent / 'public' / 'datasets' / 'dm' / 'project'
FEATURES = ['Fresh', 'Milk', 'Grocery', 'Frozen', 'Detergents_Paper', 'Delicassen']
K = 3
SEED = 42
EPS = 0.3

customers = pd.read_csv(OUT / 'customers_raw.csv')

# stage 2: clean
customers_clean = customers.drop_duplicates().replace('?', np.nan).reset_index(drop=True)
num_cols = customers_clean.select_dtypes(include='number').columns
customers_clean[num_cols] = customers_clean[num_cols].fillna(customers_clean[num_cols].median())
for col in customers_clean.select_dtypes(exclude='number').columns:
    customers_clean[col] = customers_clean[col].fillna(customers_clean[col].mode().iloc[0])

# stage 3: log(1 + x) for the long right tail, then 0 to 1; rounded to 10 decimals so the file holds exactly these numbers
X_scaled = pd.DataFrame(MinMaxScaler().fit_transform(np.log1p(customers_clean[FEATURES])), columns=FEATURES).round(10)
X_scaled.to_csv(OUT / 'customers_scaled.csv', index=False, float_format='%.10g', lineterminator='\n')
X_scaled = pd.read_csv(OUT / 'customers_scaled.csv')

# stage 4 and 5: the labels
customers_labeled = customers_clean.copy()
customers_labeled['label_km'] = KMeans(n_clusters=K, n_init=10, random_state=SEED).fit_predict(X_scaled)
customers_labeled['label_ward'] = AgglomerativeClustering(n_clusters=K, linkage='ward').fit_predict(X_scaled)
customers_labeled['label_db'] = DBSCAN(eps=EPS, min_samples=2 * len(FEATURES)).fit_predict(X_scaled)

customers_clean.to_csv(OUT / 'customers_clean.csv', index=False, float_format='%.10g', lineterminator='\n')
customers_labeled.to_csv(OUT / 'customers_labeled.csv', index=False, float_format='%.10g', lineterminator='\n')
for name, df in [('customers_clean', customers_clean), ('customers_scaled', X_scaled), ('customers_labeled', customers_labeled)]:
    print(f'{name}.csv  {df.shape[0]} x {df.shape[1]}')
print('cluster sizes', customers_labeled['label_km'].value_counts().sort_index().tolist(), customers_labeled['label_ward'].value_counts().sort_index().tolist(), customers_labeled['label_db'].value_counts().sort_index().to_dict())

# the numbers the stage 6 note quotes about the other forks (printed, not written: the page text holds them, tests/dmProject.test.ts checks)
from sklearn.metrics import adjusted_rand_score, silhouette_score
from sklearn.preprocessing import StandardScaler

raw_dropna = customers.drop_duplicates().replace('?', np.nan).dropna().reset_index(drop=True)
X_drop = pd.DataFrame(MinMaxScaler().fit_transform(np.log1p(raw_dropna[FEATURES])), columns=FEATURES)
lab_drop = KMeans(n_clusters=K, n_init=10, random_state=SEED).fit_predict(X_drop)
merged = raw_dropna.merge(customers_labeled[['Channel', 'Fresh', 'Milk', 'Grocery', 'Delicassen', 'label_km']].drop_duplicates(), on=['Channel', 'Fresh', 'Milk', 'Grocery', 'Delicassen'], how='left')
assert len(merged) == len(raw_dropna)
print('fork 1 dropna: rows', len(raw_dropna), 'sizes', sorted(np.bincount(lab_drop).tolist()), 'ARI vs filled groups on the same customers', round(adjusted_rand_score(lab_drop, merged['label_km']), 2))
for name, Xf in [('MinMax without log', MinMaxScaler().fit_transform(customers_clean[FEATURES])), ('StandardScaler without log', StandardScaler().fit_transform(customers_clean[FEATURES]))]:
    lab = KMeans(n_clusters=K, n_init=10, random_state=SEED).fit_predict(Xf)
    k2 = KMeans(n_clusters=2, n_init=10, random_state=SEED).fit_predict(Xf)
    print(f'fork 2 {name}: sizes', sorted(np.bincount(lab).tolist()), 'silhouette k=3', round(silhouette_score(Xf, lab), 3), 'k=2', round(silhouette_score(Xf, k2), 3), 'ARI vs project', round(adjusted_rand_score(lab, customers_labeled['label_km']), 2))
spend = customers_labeled[FEATURES].sum(axis=1)
print('share of all spend per group %', (spend.groupby(customers_labeled['label_km']).sum() / spend.sum() * 100).round(1).tolist())
print('Horeca share per group %', (customers_labeled['Channel'].eq('Horeca').groupby(customers_labeled['label_km']).mean() * 100).round(0).tolist())
