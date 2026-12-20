# Sample datasets: sources and licences

StrataLab serves these sample databases as Parquet files, converted by
`scripts/build-datasets.py` (types mapped to DuckDB, pictures left out, keys kept).
The rows are unchanged otherwise. Each dataset keeps its own licence.

## Chinook (`chinook`)

Source: https://github.com/lerocha/chinook-database

```
Chinook Database
--------------------------------------
Copyright (c) 2008-2024 Luis Rocha

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
documentation files (the "Software"), to deal in the Software without restriction, including without limitation
the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and
to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```

## Northwind (`northwind`)

Source: https://github.com/microsoft/sql-server-samples/tree/master/samples/databases/northwind-pubs (`instnwnd.sql`)

```
Microsoft SQL Server Sample Code

Copyright (c) Microsoft Corporation

All rights reserved.

MIT License.

Permission is hereby granted, free of charge, to any person obtaining a copy
 of this software and associated documentation files (the "Software"), to deal
 in the Software without restriction, including without limitation the rights
 to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 copies of the Software, and to permit persons to whom the Software is
 furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
 all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
 THE SOFTWARE.
```

## AdventureWorks LT (`adventureworks`)

Source: https://github.com/microsoft/sql-server-samples/tree/master/samples/databases/adventure-works
(`AdventureWorksLT2022.bak` from the repository's `adventureworks` release; the `SalesLT` schema).
Same licence as Northwind above: Microsoft SQL Server Sample Code, Copyright (c) Microsoft
Corporation, MIT License (full text in the Northwind section).

## Sakila (`sakila`)

Source: https://github.com/jOOQ/sakila (SQLite version)

```
BSD 2-Clause License

Copyright (c) 2021, jOOQ Object Oriented Querying
All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this
   list of conditions and the following disclaimer.

2. Redistributions in binary form must reproduce the above copyright notice,
   this list of conditions and the following disclaimer in the documentation
   and/or other materials provided with the distribution.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE
FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,
OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```

## Kaiyo Trading (`quaera`)

Source: https://quaera.app (repository StanislavSidorovich/Quaera, `scripts/build-dataset.mjs`).
A fictional company; the data is part of Quaera's learning content, licensed under
Creative Commons Attribution-NonCommercial-ShareAlike 4.0 (CC BY-NC-SA 4.0):
https://creativecommons.org/licenses/by-nc-sa/4.0/

## Student Performance, adapted (`dm/student_por_study.csv`)

For the Code tab of the Data Mining course page. Source: P. Cortez, *Student Performance*, UCI Machine Learning Repository,
https://archive.ics.uci.edu/dataset/320/student+performance (the Portuguese language class, `student-por.csv`).
Licence: Creative Commons Attribution 4.0 International, https://creativecommons.org/licenses/by/4.0/.

Changed for teaching, with a fixed seed: comma-separated; 18 values removed (`absences`, `studytime`, `Mjob`), 3 values of
`Mjob` replaced by `?`, 2 rows repeated (651 rows × 33 columns).

## Wholesale customers, adapted (`dm/project/`)

For the "Whole project" chapter of the Data Mining course page. Source: M. Cardoso, *Wholesale customers*, UCI Machine Learning
Repository, https://doi.org/10.24432/C5030X (https://archive.ics.uci.edu/dataset/292/wholesale+customers). Licence: Creative
Commons Attribution 4.0 International, https://creativecommons.org/licenses/by/4.0/. Please cite: Cardoso, M. (2013). Wholesale
customers [Dataset]. UCI Machine Learning Repository. https://doi.org/10.24432/C5030X

`customers_raw.csv`: made from the original `Wholesale customers data.csv` (440 rows x 8 columns) by `scripts/dm-customers-raw.py`,
with a fixed seed: Channel and Region written as words (Horeca / Retail, Lisbon / Oporto / Other), 13 spend values and 5 Region
values removed, 3 Region values replaced by `?`, 2 rows repeated (442 rows x 8 columns).

`customers_clean.csv`, `customers_scaled.csv` and `customers_labeled.csv`: made from it by `scripts/dm-project-checkpoints.py`
(duplicates dropped, `?` made missing, gaps filled with the median or the most frequent value, the six spend columns put through
log(1 + x) and scaled to 0 to 1, cluster labels from k-means, Ward and DBSCAN, all with `random_state=42` where there is one).
Same source and same licence. The paths are public (the "Download my project" notebook reads them): do not rename.
