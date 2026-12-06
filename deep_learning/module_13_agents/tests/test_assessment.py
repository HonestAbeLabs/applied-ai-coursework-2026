"""Behavioral checks of bounded grading, durable assessment, and adaptive paths."""
import json, subprocess, sys, tempfile, unittest
from pathlib import Path
from learning_companion.agent import Agent
ROOT = Path(__file__).resolve().parents[1]
# Independently transcribed from the authored exercise wording.
KEYS = {'splits-f1':'B','splits-f2':'A','splits-a1':'420','splits-a2':'C',
        'overfitting-f1':'B','overfitting-f2':'A','overfitting-a1':'24','overfitting-a2':'B',
        'gradient-f1':'C','gradient-f2':'2.2','gradient-a1':'-0.5','gradient-a2':'2.5',
        'rate-f1':'C','rate-f2':'A','rate-a1':'0.2','rate-a2':'B',
        'bandits-f1':'B','bandits-f2':'C','bandits-a1':'0.666667','bandits-a2':'A'}
class AssessmentTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory(); self.db=str(Path(self.tmp.name)/'profile.sqlite3')
        self.agent=Agent(ROOT/'data/notes.json',self.db)
    def tearDown(self):
        self.agent.memory.close(); self.tmp.cleanup()
    def correct(self,topic=None):
        q=self.agent.practice(topic)
        return self.agent.answer(q['attempt_id'],KEYS[q['exercise_id']])
    def test_answer_key_withheld_before_submission(self):
        q=self.agent.practice('splits')
        self.assertNotIn('correct',q); self.assertNotIn('expected_answer',q)
        self.assertNotIn('exercise_json',self.agent.profile()['assessment']['history'][0])
        self.assertEqual(q['status'],'awaiting_answer')
    def test_wrong_answer_recorded_with_constructive_feedback(self):
        q=self.agent.practice('splits'); grade=self.agent.answer(q['attempt_id'],'A')
        self.assertFalse(grade['correct']); self.assertEqual(grade['expected_answer'],'B')
        self.assertIn('Training examples fit weights',grade['feedback'])
        self.assertEqual(grade['topic_progress']['stage'],'review')
        self.assertEqual(grade['learning_path']['recommendation']['action'],'review_then_practice')
        history=self.agent.profile()['assessment']['history']
        self.assertEqual((history[0]['response'],history[0]['correct']),('A',0))
    def test_two_distinct_successes_raise_difficulty(self):
        q1=self.agent.practice('splits'); one=self.agent.answer(q1['attempt_id'],'B')
        self.assertEqual(one['topic_progress']['recommended_level'],1)
        q2=self.agent.practice('splits'); self.assertNotEqual(q1['exercise_id'],q2['exercise_id'])
        two=self.agent.answer(q2['attempt_id'],'A')
        self.assertEqual(two['topic_progress']['stage'],'application')
        self.assertEqual(self.agent.practice('splits')['level'],2)
    def test_four_successes_move_path_to_next_topic(self):
        for _ in range(4): last=self.correct('splits')
        self.assertTrue(last['topic_progress']['practice_complete'])
        self.assertEqual(self.agent.assessment.path()['recommendation']['topic'],'overfitting')
        self.assertEqual(self.agent.practice()['topic'],'overfitting')
    def test_wrong_application_returns_to_foundation(self):
        self.correct('splits'); self.correct('splits'); q=self.agent.practice('splits')
        r=self.agent.answer(q['attempt_id'],'421')
        self.assertEqual(r['topic_progress']['stage'],'review')
        self.assertEqual(self.agent.practice('splits')['level'],1)
        self.assertEqual(r['topic_progress']['distinct_correct_in_stage'],0)
    def test_wrong_review_reopens_completed_topic(self):
        for _ in range(4): self.correct('splits')
        q=self.agent.practice('splits'); self.agent.answer(q['attempt_id'],'421')
        self.assertEqual(self.agent.assessment.path()['recommendation']['topic'],'splits')
        self.assertFalse(self.agent.assessment.progress('splits')['practice_complete'])
    def test_repeated_grade_cannot_change_history(self):
        q=self.agent.practice('splits'); self.agent.answer(q['attempt_id'],'B'); before=self.agent.profile()
        with self.assertRaisesRegex(ValueError,'already has a graded answer'):
            self.agent.answer(q['attempt_id'],'B')
        self.assertEqual(self.agent.profile(),before)
    def test_repeat_issue_reuses_pending_attempt(self):
        q1=self.agent.practice('splits'); q2=self.agent.practice('splits')
        self.assertEqual(q1['attempt_id'],q2['attempt_id']); self.assertTrue(q2['reused_pending_attempt'])
        self.assertEqual(len(self.agent.assessment.history()),1)
    def test_invalid_answer_preserves_pending_attempt(self):
        q=self.agent.practice('splits')
        for value in ['','D','B because...',True,'B\n','x'*65]:
            with self.subTest(value=value),self.assertRaises(ValueError): self.agent.answer(q['attempt_id'],value)
        self.assertIsNone(self.agent.assessment.history()[0]['correct'])
        self.assertTrue(self.agent.answer(q['attempt_id'],'b')['correct'])
    def test_assessment_does_not_pollute_usefulness_policy(self):
        before=self.agent.memory.profile(); self.correct('splits')
        self.assertEqual(self.agent.memory.profile(),before)
        self.assertEqual(self.agent.profile()['assessment']['topics'][0]['correct_attempts'],1)
    def test_topic_isolation(self):
        before=self.agent.assessment.progress('gradient'); self.correct('splits'); self.correct('splits')
        self.assertEqual(self.agent.assessment.progress('gradient'),before)
    def test_assessment_history_and_path_survive_restart(self):
        self.correct('splits'); self.correct('splits'); self.agent.practice('gradient')
        before=self.agent.profile(); self.agent.memory.close(); self.agent=Agent(ROOT/'data/notes.json',self.db)
        self.assertEqual(self.agent.profile(),before)
        self.assertEqual(self.agent.practice('gradient')['attempt_id'],before['assessment']['history'][-1]['id'])
    def test_numeric_tolerance_and_wrong_number(self):
        self.correct('gradient'); q=self.agent.practice('gradient')
        self.assertTrue(self.agent.answer(q['attempt_id'],'2.2000004')['correct'])
        q=self.agent.practice('gradient'); self.assertFalse(self.agent.answer(q['attempt_id'],'-0.6')['correct'])
    def test_numeric_expressions_nonfinite_and_huge_rejected(self):
        self.correct('gradient'); q=self.agent.practice('gradient')
        for value in ['2+0.2','NaN','Infinity','1e9999999','__import__("os")','2_2','2.2 kg']:
            with self.subTest(value=value),self.assertRaises(ValueError): self.agent.answer(q['attempt_id'],value)
        self.assertIsNone(self.agent.assessment.history('gradient')[-1]['correct'])
    def test_issued_snapshot_survives_bank_edit(self):
        q=self.agent.practice('splits'); bank=json.loads((ROOT/'data/exercises.json').read_text()); bank[0]['correct']='C'
        path=Path(self.tmp.name)/'edited.json'; path.write_text(json.dumps(bank))
        self.agent.memory.close(); self.agent=Agent(ROOT/'data/notes.json',self.db,exercises=path)
        self.assertEqual(self.agent.practice('splits')['attempt_id'],q['attempt_id'])
        self.assertTrue(self.agent.answer(q['attempt_id'],'B')['correct'])
    def test_second_connection_cannot_grade_twice(self):
        q=self.agent.practice('splits'); other=Agent(ROOT/'data/notes.json',self.db)
        try:
            self.assertEqual(other.practice('splits')['attempt_id'],q['attempt_id'])
            self.agent.answer(q['attempt_id'],'B')
            with self.assertRaises(ValueError): other.answer(q['attempt_id'],'B')
            self.assertEqual(other.assessment.progress('splits')['graded_attempts'],1)
        finally: other.memory.close()
    def test_full_path_completes_twenty_distinct_items(self):
        observed=[]
        for _ in range(20):
            q=self.agent.practice(); observed.append(q['exercise_id'])
            self.assertTrue(self.agent.answer(q['attempt_id'],KEYS[q['exercise_id']])['correct'])
        self.assertEqual(len(set(observed)),20)
        self.assertIsNone(self.agent.assessment.path()['recommendation']['topic'])
        self.assertEqual(self.agent.practice()['status'],'practice_complete')
        self.assertIn('not validated mastery',self.agent.profile()['assessment']['limitations'])
    def test_bad_topic_id_and_bank_rejected(self):
        with self.assertRaises(ValueError): self.agent.practice('convolution')
        for value in [True,0,-1,1.0,'1',999]:
            with self.subTest(value=value),self.assertRaises(ValueError): self.agent.answer(value,'A')
        bad=Path(self.tmp.name)/'bad.json'; bad.write_text('[]')
        with self.assertRaises(ValueError): Agent(ROOT/'data/notes.json',self.db,exercises=bad)
    def test_cli_assessment_across_processes(self):
        db=str(Path(self.tmp.name)/'cli.sqlite3')
        def cli(*args):
            p=subprocess.run([sys.executable,'-m','learning_companion','--db',db,*args],cwd=ROOT,capture_output=True,text=True,check=True)
            return json.loads(p.stdout)
        q=cli('practice','splits'); r=cli('answer',str(q['attempt_id']),'B')
        self.assertTrue(r['correct'])
        self.assertEqual(cli('profile')['assessment']['topics'][0]['graded_attempts'],1)
        self.assertEqual(cli('path')['recommendation']['topic'],'splits')
if __name__=='__main__': unittest.main(verbosity=2)
