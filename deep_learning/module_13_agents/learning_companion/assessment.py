"""Bounded practice assessment and a transparent performance-based learning path.

Ibrahim Hasan | Individual | ITAI 2376. Codex-assisted implementation.
The finite practice bank is public, not a secure exam or validated mastery test.
"""
import json
import re
from decimal import Decimal, InvalidOperation
from pathlib import Path

TOPICS = ('splits', 'overfitting', 'gradient', 'rate', 'bandits')
LEVELS = {1: 'foundation', 2: 'application'}
REQUIRED_DISTINCT = 2
LIMITATION = ('Scores describe these authored practice answers only, not validated mastery. '
              'Repeated practice is visible in history; the answer bank is local and inspectable.')


def numeric(text):
    """Accept a finite decimal literal, never an expression or executable code."""
    if not isinstance(text, str) or not 1 <= len(text.strip()) <= 64:
        raise ValueError('Use a decimal number of 1-64 characters.')
    try:
        if not re.fullmatch(r'[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?', text.strip()):
            raise ValueError('Use a decimal number, not an expression or units.')
        value = Decimal(text.strip())
        if not value.is_finite() or value.copy_abs() > Decimal('1e12'):
            raise ValueError('Use a finite number within +/-1e12.')
        return value
    except InvalidOperation as exc:
        raise ValueError('Use a decimal number, not an expression or units.') from exc


class Assessment:
    def __init__(self, memory, bank_path):
        self.memory = memory
        self.db = memory.db
        path = Path(bank_path)
        if path.stat().st_size > 1_000_000:
            raise ValueError('Exercise bank exceeds 1 MB.')
        bank = json.loads(path.read_text(encoding='utf-8'))
        if not isinstance(bank, list) or not 20 <= len(bank) <= 100:
            raise ValueError('Exercise bank must contain 20-100 exercises.')
        seen = set()
        for item in bank:
            if not isinstance(item, dict):
                raise ValueError('Exercise must be an object.')
            for field in ('id', 'topic', 'prompt', 'kind', 'correct', 'explanation'):
                if not isinstance(item.get(field), str) or not 1 <= len(item[field].strip()) <= 1500:
                    raise ValueError('Exercise fields must be bounded nonempty strings.')
            if item['id'] in seen or item['topic'] not in TOPICS or type(item.get('level')) is not int or item['level'] not in LEVELS:
                raise ValueError('Invalid exercise ID, topic or level.')
            seen.add(item['id'])
            if item['kind'] == 'choice':
                choices = item.get('choices')
                if not isinstance(choices, dict) or set(choices) != {'A', 'B', 'C'} or item['correct'] not in choices:
                    raise ValueError('Choice exercises need A/B/C choices and a valid key.')
                if not all(isinstance(v, str) and 1 <= len(v.strip()) <= 500 for v in choices.values()):
                    raise ValueError('Invalid choice text.')
            elif item['kind'] == 'numeric':
                numeric(item['correct'])
                tol = numeric(item.get('tolerance', '0'))
                if not 0 <= tol <= Decimal('0.01'):
                    raise ValueError('Numeric tolerance must be 0..0.01.')
            else:
                raise ValueError('Only choice and numeric exercises are supported.')
        for topic in TOPICS:
            for level in LEVELS:
                if sum(x['topic'] == topic and x['level'] == level for x in bank) < REQUIRED_DISTINCT:
                    raise ValueError('Each topic/level needs two distinct exercises.')
        self.bank = {item['id']: item for item in bank}
        self.db.executescript('''
        CREATE TABLE IF NOT EXISTS assessment_attempts (
            id INTEGER PRIMARY KEY,
            topic TEXT NOT NULL,
            exercise_id TEXT NOT NULL,
            level INTEGER NOT NULL CHECK(level IN (1,2)),
            exercise_json TEXT NOT NULL,
            response TEXT,
            correct INTEGER CHECK(correct IN (0,1)),
            created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            answered TEXT,
            CHECK ((response IS NULL AND correct IS NULL AND answered IS NULL) OR
                   (response IS NOT NULL AND correct IS NOT NULL AND answered IS NOT NULL))
        );
        CREATE UNIQUE INDEX IF NOT EXISTS one_open_assessment_per_topic
            ON assessment_attempts(topic) WHERE correct IS NULL;
        ''')

    def history(self, topic=None):
        if topic is not None and topic not in TOPICS:
            raise ValueError('Choose one of: ' + ', '.join(TOPICS))
        where, args = (' WHERE topic=?', (topic,)) if topic else ('', ())
        # Never expose an unanswered attempt's answer key in the public profile.
        return [dict(row) for row in self.db.execute(
            'SELECT id,topic,exercise_id,level,response,correct,created,answered '
            'FROM assessment_attempts' + where + ' ORDER BY id', args)]

    def progress(self, topic):
        rows = self.history(topic)
        level, qualified, review = 1, set(), False
        graded = [r for r in rows if r['correct'] is not None]
        for row in graded:
            if not row['correct']:
                level, qualified, review = 1, set(), True
            elif row['level'] == level:
                qualified.add(row['exercise_id'])
                review = False
                if len(qualified) >= REQUIRED_DISTINCT:
                    level += 1
                    qualified = set()
        completed = level == 3
        return {'topic': topic, 'stage': 'practice_complete' if completed else ('review' if review else LEVELS[level]),
                'recommended_level': 2 if completed else level,
                'distinct_correct_in_stage': len(qualified),
                'qualified_exercise_ids': sorted(qualified),
                'graded_attempts': len(graded),
                'correct_attempts': sum(r['correct'] for r in graded),
                'accuracy_on_recorded_attempts': sum(r['correct'] for r in graded)/len(graded) if graded else None,
                'unique_exercises_answered': len({r['exercise_id'] for r in graded}),
                'pending_attempt_id': next((r['id'] for r in rows if r['correct'] is None), None),
                'practice_complete': completed}

    def path(self):
        profiles = [self.progress(topic) for topic in TOPICS]
        next_topic = next((p for p in profiles if not p['practice_complete']), None)
        if next_topic is None:
            recommendation = {'topic': None, 'level': None, 'action': 'optional_review',
                              'reason': 'All five finite practice stages are complete; this does not establish mastery.'}
        else:
            recommendation = {'topic': next_topic['topic'], 'level': next_topic['recommended_level'],
                              'action': 'review_then_practice' if next_topic['stage'] == 'review' else 'practice',
                              'reason': 'First unfinished topic in the declared order; two distinct correct answers per level are required.'}
        return {'order': list(TOPICS), 'recommendation': recommendation, 'topics': profiles,
                'rule': 'Two distinct correct answers advance foundation -> application -> practice_complete. '
                        'Any wrong answer resets that topic to foundation review. Other topics are unchanged.',
                'limitations': LIMITATION}

    def profile(self):
        return {'topics': [self.progress(t) for t in TOPICS], 'history': self.history(),
                'limitations': LIMITATION}

    def _public_attempt(self, row, reused):
        item = json.loads(row['exercise_json'])
        result = {'status': 'awaiting_answer', 'attempt_id': row['id'], 'exercise_id': item['id'],
                  'topic': item['topic'], 'level': item['level'], 'level_name': LEVELS[item['level']],
                  'prompt': item['prompt'], 'reused_pending_attempt': reused,
                  'answer_format': 'A, B or C' if item['kind'] == 'choice' else 'A finite decimal number; no units or expressions',
                  'plan': ['Read the saved topic assessment history.', 'Select an exercise at the recommended level.',
                           'Save one pending attempt and withhold its answer key until grading.'],
                  'limitations': LIMITATION}
        if item['kind'] == 'choice':
            result['choices'] = item['choices']
        else:
            result['absolute_tolerance'] = item.get('tolerance', '0')
        return result

    def issue(self, topic):
        if topic not in TOPICS:
            raise ValueError('Choose one of: ' + ', '.join(TOPICS))
        with self.db:
            self.db.execute('BEGIN IMMEDIATE')
            pending = self.db.execute('SELECT * FROM assessment_attempts WHERE topic=? AND correct IS NULL', (topic,)).fetchone()
            if pending:
                return self._public_attempt(pending, True)
            state = self.progress(topic)
            eligible = [item for item in self.bank.values()
                        if item['topic'] == topic and item['level'] == state['recommended_level']
                        and item['id'] not in state['qualified_exercise_ids']]
            last_issued = {r['exercise_id']: r['last_id'] for r in self.db.execute(
                'SELECT exercise_id,MAX(id) AS last_id FROM assessment_attempts WHERE topic=? GROUP BY exercise_id', (topic,))}
            item = min(eligible, key=lambda x: (last_issued.get(x['id'], 0), x['id']))
            cur = self.db.execute('INSERT INTO assessment_attempts(topic,exercise_id,level,exercise_json) VALUES (?,?,?,?)',
                                  (topic, item['id'], item['level'], json.dumps(item)))
            row = self.db.execute('SELECT * FROM assessment_attempts WHERE id=?', (cur.lastrowid,)).fetchone()
        return self._public_attempt(row, False)

    def submit(self, attempt_id, response):
        if type(attempt_id) is not int or attempt_id < 1:
            raise ValueError('Assessment attempt ID must be a positive integer.')
        if not isinstance(response, str) or not 1 <= len(response.strip()) <= 64 or any(ord(c) < 32 for c in response):
            raise ValueError('Enter a printable answer of 1-64 characters.')
        response = response.strip()
        with self.db:
            # The write lock and unique pending index prevent simultaneous duplicate updates.
            self.db.execute('BEGIN IMMEDIATE')
            row = self.db.execute('SELECT * FROM assessment_attempts WHERE id=?', (attempt_id,)).fetchone()
            if row is None:
                raise ValueError('Unknown assessment attempt.')
            if row['correct'] is not None:
                raise ValueError('This attempt already has a graded answer; request a new practice item.')
            item = json.loads(row['exercise_json'])
            if item['kind'] == 'choice':
                response = response.upper()
                if response not in item['choices']:
                    raise ValueError('Choose exactly A, B or C. The pending attempt is unchanged.')
                correct = response == item['correct']
            else:
                value = numeric(response)
                correct = abs(value - numeric(item['correct'])) <= numeric(item.get('tolerance', '0'))
            self.db.execute('UPDATE assessment_attempts SET response=?,correct=?,answered=CURRENT_TIMESTAMP WHERE id=?',
                            (response, int(correct), attempt_id))
        return {'status': 'graded', 'attempt_id': attempt_id, 'topic': item['topic'],
                'exercise_id': item['id'], 'response': response, 'correct': correct, 'score': int(correct),
                'expected_answer': item['correct'],
                'feedback': ('Correct. ' if correct else 'Review this idea. ') + item['explanation'],
                'topic_progress': self.progress(item['topic']), 'learning_path': self.path(),
                'limitations': LIMITATION}
