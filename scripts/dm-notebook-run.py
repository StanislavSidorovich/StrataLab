"""Runs notebooks/dm-bank-check.ipynb headlessly (nbclient) against the banks in this checkout and fails unless the last
cell says ALL CHECKS PASSED.   python scripts/dm-notebook-run.py   (npm run dm:kit-run)
Needs nbformat, nbclient, ipykernel and what Colab has (numpy, pandas, matplotlib, scipy, scikit-learn)."""
import os, sys, tempfile
from pathlib import Path
import nbformat
from nbclient import NotebookClient

ROOT = Path(__file__).resolve().parent.parent
os.environ.setdefault('DM_BANK_DIR', str(ROOT / 'src' / 'data' / 'examBanks'))
nb = nbformat.read(str(ROOT / 'notebooks' / 'dm-bank-check.ipynb'), as_version=4)
with tempfile.TemporaryDirectory() as tmp:
    NotebookClient(nb, timeout=900, kernel_name='python3', resources={'metadata': {'path': tmp}}).execute()
last = ''.join(o.get('text', '') for o in nb.cells[-1].outputs if o.get('output_type') == 'stream')
calc = ''.join(o.get('text', '') for c in nb.cells for o in c.get('outputs', []) if o.get('output_type') == 'stream' and ' / ' in o.get('text', '') and 'match' in o.get('text', ''))
import re
m = re.findall(r'^\d+ / \d+ match$', calc, re.M)
print(m[-1] if m else '(no match line)')
print(last)
sys.exit(0 if 'ALL CHECKS PASSED' in last else 1)
