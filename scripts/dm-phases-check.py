"""Runs the code of the "Phases" tab of chapter 1 (Theory in short) exactly as the page shows it, on made-up shop data.

    python scripts/dm-phases-check.py      # needs pandas and scikit-learn
"""
import datetime, html, json, os, pathlib, random, re, tempfile

import pandas as pd
from sklearn.metrics import recall_score
from sklearn.model_selection import train_test_split
from sklearn.tree import DecisionTreeClassifier

root = pathlib.Path(__file__).resolve().parent.parent
chapters = json.loads((root / 'src/data/dmShort/chapters.json').read_text(encoding='utf-8'))
page = next(t for t in chapters[0]['topics'] if t['id'] == 'phases')['html']
code = [html.unescape(c) for c in re.findall(r'<code>(.*?)</code>', page)]
assert len(code) == 15, len(code)


def shop(folder):
    """Orders of 2000 customers, January to September 2026; some stop early."""
    rnd = random.Random(1)
    rows, start = [], datetime.date(2026, 1, 1)
    for customer in range(1, 2001):
        leaves = rnd.random() < .4
        last = rnd.randint(30, 180) if leaves else 272
        for _ in range(rnd.randint(1, 3) if leaves else rnd.randint(4, 10)):
            rows.append((customer, start + datetime.timedelta(rnd.randint(0, last)), round(rnd.uniform(5, 90), 2)))
    rows += rows[:20] + [(None, start, 10.0)] * 30
    pd.DataFrame(rows, columns=['customer_id', 'date', 'amount']).to_csv(folder / 'orders.csv', index=False)
    pd.DataFrame({'customer_id': range(1, 301), 'orders': [rnd.randint(1, 9) for _ in range(300)],
                  'spent': [rnd.uniform(5, 500) for _ in range(300)], 'days_quiet': [rnd.randint(0, 200) for _ in range(300)]}
                 ).to_csv(folder / 'customers_now.csv', index=False)


with tempfile.TemporaryDirectory() as tmp:
    folder = pathlib.Path(tmp)
    shop(folder)
    os.chdir(folder)
    names = {'pd': pd, 'train_test_split': train_test_split, 'DecisionTreeClassifier': DecisionTreeClassifier, 'recall_score': recall_score}
    for line in code:
        exec(compile(line, '<page>', 'exec'), names)
    calls = pd.read_csv('call_list.csv')
    assert len(calls) == 100
    print(f'{len(code)} lines ran. Customers {len(names["X"])}, left {int(names["y"].sum())}, '
          f'recall {recall_score(names["y_test"], names["model"].predict(names["X_test"])):.2f}, '
          f'of the 100 called {names["called"].mean():.2f} were leavers.')
    os.chdir(root)
