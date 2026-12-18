"""Builds the ready tables ("Start from here") of the Data Mining "Whole project" chapter.

    python scripts/dm-project-checkpoints.py

Reads public/datasets/dm/student_por_study.csv and writes public/datasets/dm/project/:
    students_clean.csv    stage 2 result: duplicates dropped, '?' made missing, gaps imputed (median / mode)   649 x 33
    X_scaled.csv          stage 3 result: six features, MinMaxScaler                                          649 x 6
    students_labeled.csv  stage 4-5 result: students_clean + label_km, label_ward, label_db                   649 x 36

The code is the same as the worked examples of the chapter (src/data/dmProject/*.json); tests/dmProject.test.ts runs those in
Pyodide and holds them to these files. Every random step has a fixed random_state (42), so a rerun gives the same bytes.
Data: UCI Student Performance (P. Cortez and A. Silva, 2008), CC BY 4.0, adapted by Quaera (two duplicate rows and a few gaps
added on purpose, see student_por_study.csv); the tables made from it carry the same licence.
"""
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.cluster import DBSCAN, AgglomerativeClustering, KMeans
from sklearn.preprocessing import MinMaxScaler

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'public' / 'datasets' / 'dm' / 'student_por_study.csv'
OUT = ROOT / 'public' / 'datasets' / 'dm' / 'project'
FEATURES = ['studytime', 'failures', 'absences', 'goout', 'Walc', 'G3']
K = 3
SEED = 42

students = pd.read_csv(SRC)

# stage 2: clean
students_clean = students.drop_duplicates().replace('?', np.nan).reset_index(drop=True)
num_cols = students_clean.select_dtypes(include='number').columns
students_clean[num_cols] = students_clean[num_cols].fillna(students_clean[num_cols].median())
for col in students_clean.select_dtypes(exclude='number').columns:
    students_clean[col] = students_clean[col].fillna(students_clean[col].mode().iloc[0])

# stage 3: scale, rounded to 10 decimals so the file holds exactly these numbers (and a notebook that computes them gets the same labels)
X_scaled = pd.DataFrame(MinMaxScaler().fit_transform(students_clean[FEATURES]), columns=FEATURES).round(10)
OUT.mkdir(parents=True, exist_ok=True)
X_scaled.to_csv(OUT / 'X_scaled.csv', index=False, float_format='%.10g', lineterminator='\n')
X_scaled = pd.read_csv(OUT / 'X_scaled.csv')

# stage 4 and 5: the labels
students_labeled = students_clean.copy()
students_labeled['label_km'] = KMeans(n_clusters=K, n_init=10, random_state=SEED).fit_predict(X_scaled)
students_labeled['label_ward'] = AgglomerativeClustering(n_clusters=K, linkage='ward').fit_predict(X_scaled)
students_labeled['label_db'] = DBSCAN(eps=0.35, min_samples=2 * len(FEATURES)).fit_predict(X_scaled)

students_clean.to_csv(OUT / 'students_clean.csv', index=False, float_format='%.10g', lineterminator='\n')
students_labeled.to_csv(OUT / 'students_labeled.csv', index=False, float_format='%.10g', lineterminator='\n')
for name, df in [('students_clean', students_clean), ('X_scaled', X_scaled), ('students_labeled', students_labeled)]:
    print(f'{name}.csv  {df.shape[0]} x {df.shape[1]}')
print('cluster sizes', students_labeled['label_km'].value_counts().sort_index().tolist(), students_labeled['label_ward'].value_counts().sort_index().tolist(), students_labeled['label_db'].value_counts().sort_index().to_dict())
