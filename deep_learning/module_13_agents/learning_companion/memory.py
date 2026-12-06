"""SQLite episode memory and topic-conditioned UCB1 bandit."""
import json
import math
import sqlite3

ACTIONS = ('concise', 'worked_example', 'quiz')

class Memory:
    def __init__(self, path):
        self.db = sqlite3.connect(path)
        self.db.row_factory = sqlite3.Row
        self.db.executescript('''
        CREATE TABLE IF NOT EXISTS episodes (
            id INTEGER PRIMARY KEY, context TEXT NOT NULL, action TEXT NOT NULL,
            request TEXT NOT NULL, result TEXT NOT NULL, reward REAL,
            created TEXT DEFAULT CURRENT_TIMESTAMP);
        CREATE TABLE IF NOT EXISTS policy (
            context TEXT, action TEXT, n INTEGER NOT NULL, q REAL NOT NULL,
            PRIMARY KEY(context,action));
        ''')

    def choose(self, context, explore=True):
        stats = {r['action']: dict(r) for r in self.db.execute('SELECT * FROM policy WHERE context=?', (context,))}
        if explore:
            for action in ACTIONS:
                if stats.get(action, {}).get('n', 0) == 0:
                    return action, 'Explore an untried format for this topic.'
        total = sum(r['n'] for r in stats.values())
        def score(a):
            r = stats.get(a, {'n': 0, 'q': 0.0})
            bonus = math.sqrt(2 * math.log(max(total, 1)) / r['n']) if explore and r['n'] else 0
            return r['q'] + bonus
        return max(ACTIONS, key=score), 'Select format using stored reward estimates' + (' and UCB exploration.' if explore else ' (greedy evaluation).')

    def record(self, context, action, request, result):
        with self.db:
            cur = self.db.execute('INSERT INTO episodes(context,action,request,result) VALUES (?,?,?,?)',
                                  (context, action, request, json.dumps(result)))
        return cur.lastrowid

    def feedback(self, episode_id, reward):
        if type(episode_id) is not int or episode_id < 1:
            raise ValueError('Episode ID must be a positive integer.')
        if type(reward) not in (int, float) or not math.isfinite(reward) or not 0 <= reward <= 1:
            raise ValueError('Reward must be between 0 and 1.')
        with self.db:
            row = self.db.execute('SELECT * FROM episodes WHERE id=?', (episode_id,)).fetchone()
            if row is None or row['action'] not in ACTIONS:
                raise ValueError('Only successful learning episodes accept feedback.')
            if row['reward'] is not None:
                raise ValueError('This episode already has feedback.')
            old = self.db.execute('SELECT n,q FROM policy WHERE context=? AND action=?',
                                  (row['context'], row['action'])).fetchone()
            n, q = (old['n'], old['q']) if old else (0, 0.0)
            n += 1
            q += (reward - q) / n
            self.db.execute('INSERT OR REPLACE INTO policy VALUES (?,?,?,?)', (row['context'], row['action'], n, q))
            self.db.execute('UPDATE episodes SET reward=? WHERE id=?', (reward, episode_id))
        return {'context': row['context'], 'action': row['action'], 'n': n, 'q': q}

    def profile(self):
        return {'episodes': self.db.execute('SELECT COUNT(*) FROM episodes').fetchone()[0],
                'policy': [dict(r) for r in self.db.execute('SELECT * FROM policy ORDER BY context,action')]}

    def close(self):
        self.db.close()
