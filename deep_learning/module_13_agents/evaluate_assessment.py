"""Execute authored-answer fixtures and scripted path changes; no human learner data."""
import json, platform, tempfile
from datetime import datetime, timezone
from pathlib import Path
from learning_companion.agent import Agent
ROOT=Path(__file__).resolve().parent
# Developer-authored expected answers, derived from the exercise wording.
ANSWERS={'splits-f1':'B','splits-f2':'A','splits-a1':'420','splits-a2':'C',
 'overfitting-f1':'B','overfitting-f2':'A','overfitting-a1':'24','overfitting-a2':'B',
 'gradient-f1':'C','gradient-f2':'2.2','gradient-a1':'-0.5','gradient-a2':'2.5',
 'rate-f1':'C','rate-f2':'A','rate-a1':'0.2','rate-a2':'B',
 'bandits-f1':'B','bandits-f2':'C','bandits-a1':'0.666667','bandits-a2':'A'}

def main():
    fixtures=[]
    for target, answer in ANSWERS.items():
        for expected_correct in (True,False):
            agent=Agent(ROOT/'data/notes.json',':memory:')
            topic=target.rsplit('-',1)[0]
            try:
                for _ in range(4):
                    q=agent.practice(topic)
                    if q['exercise_id']==target: break
                    agent.answer(q['attempt_id'], ANSWERS[q['exercise_id']])
                assert q['exercise_id']==target
                if expected_correct: response=answer
                elif 'choices' in q: response=next(x for x in q['choices'] if x!=answer)
                else: response=str(float(answer)+1)
                grade=agent.answer(q['attempt_id'],response)
                fixtures.append({'exercise_id':target,'response':response,'expected_correct':expected_correct,
                                 'actual_correct':grade['correct'],'passed':grade['correct']==expected_correct,
                                 'feedback':grade['feedback']})
            finally: agent.memory.close()
    with tempfile.TemporaryDirectory(prefix='studypilot_assessment_') as d:
        db=str(Path(d)/'practice.sqlite3'); agent=Agent(ROOT/'data/notes.json',db)
        trace=[]
        for response in ['A','A','B','420','C']:
            q=agent.practice('splits'); grade=agent.answer(q['attempt_id'],response)
            trace.append({'exercise':q,'response':response,'grade':grade})
        path_after_pass=agent.assessment.path()
        before=agent.profile(); agent.memory.close(); agent=Agent(ROOT/'data/notes.json',db)
        persisted=before==agent.profile()
        repeated_rejected=False
        try: agent.answer(trace[-1]['exercise']['attempt_id'],'C')
        except ValueError: repeated_rejected=True
        q=agent.practice('splits'); grade=agent.answer(q['attempt_id'],'421')
        trace.append({'exercise':q,'response':'421','grade':grade})
        reopened=agent.assessment.path()['recommendation']['topic']=='splits' and grade['topic_progress']['stage']=='review'
        final_profile=agent.profile(); agent.memory.close()
    agent=Agent(ROOT/'data/notes.json',':memory:'); completed=[]
    try:
        for _ in range(20):
            q=agent.practice(); grade=agent.answer(q['attempt_id'],ANSWERS[q['exercise_id']])
            completed.append({'exercise_id':q['exercise_id'],'topic':q['topic'],'level':q['level'],'correct':grade['correct']})
        full_path_complete=agent.assessment.path()['recommendation']['topic'] is None
    finally: agent.memory.close()
    checks={'incorrect_answer_requests_review':trace[0]['grade']['topic_progress']['stage']=='review',
            'two_distinct_foundation_successes_advance_level':trace[2]['grade']['topic_progress']['stage']=='application',
            'application_successes_advance_topic':path_after_pass['recommendation']['topic']=='overfitting',
            'reopen_preserves_full_profile':persisted,'repeated_grade_rejected':repeated_rejected,
            'wrong_optional_review_reopens_prior_topic':reopened,
            'twenty_distinct_correct_items_complete_path':full_path_complete and len({x['exercise_id'] for x in completed})==20}
    result={'generated_utc':datetime.now(timezone.utc).isoformat(),'python':platform.python_version(),
            'provenance':'All responses are scripted developer-authored fixtures, not Ibrahim or other human learners.',
            'fixtures':fixtures,'grading_checks_passed':sum(x['passed'] for x in fixtures),'grading_checks_total':len(fixtures),
            'path_checks':checks,'path_checks_passed':sum(checks.values()),'path_checks_total':len(checks),
            'path_trace':trace,'full_correct_path':completed,'final_scripted_profile':final_profile,
            'limitations':'Tests verify deterministic grading and prescribed transitions. They do not estimate educational efficacy, transfer, retention or validated mastery.'}
    (ROOT/'evidence/assessment_evaluation.json').write_text(json.dumps(result,indent=2))
    print(json.dumps({k:v for k,v in result.items() if k not in ('fixtures','path_trace','full_correct_path','final_scripted_profile')},indent=2))
    if not all(x['passed'] for x in fixtures) or not all(checks.values()): raise SystemExit(1)
if __name__=='__main__': main()
