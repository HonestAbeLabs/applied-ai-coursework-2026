"""Run actual agent operations and write a trace for the narrated draft demo."""
import json
import tempfile
from pathlib import Path
from learning_companion.agent import Agent
ROOT=Path(__file__).resolve().parent

def main():
    scenes=[]
    with tempfile.TemporaryDirectory() as d:
        db=str(Path(d)/'demo.sqlite3'); agent=Agent(ROOT/'data/notes.json',db)
        def ask(title,prompt,**kwargs):
            r=agent.ask(prompt,**kwargs); scenes.append({'title':title,'request':prompt,'result':r}); return r
        a=ask('Cited explanation','What is overfitting?')
        scenes.append({'title':'Feedback on concise format','result':agent.memory.feedback(a['episode_id'],0.2)})
        b=ask('Explore a worked example','What is overfitting?')
        scenes.append({'title':'Feedback on worked example','result':agent.memory.feedback(b['episode_id'],1.0)})
        c=ask('Explore a quiz','What is overfitting?')
        scenes.append({'title':'Feedback on quiz','result':agent.memory.feedback(c['episode_id'],0.4)})
        ask('Use the learned preference','What is overfitting?',explore=False)
        ask('Two tools in one plan','Explain gradient descent | calc: 2-0.1*3')
        ask('Safe tool failure','overfitting | calc: 1/0')
        ask('Unsupported topic','What is a convolution?')
        ask('Reject code execution','calc: __import__("os")')
        scenes.append({'title':'Initial learning path','result':agent.assessment.path()})
        for index,response in enumerate(['A','A','B','420','C']):
            q=agent.practice('splits')
            scenes.append({'title':f'Practice question {index+1}','result':q})
            grade=agent.answer(q['attempt_id'],response)
            scenes.append({'title':f'Practice assessment {index+1}','result':grade})
        try:
            agent.answer(q['attempt_id'],'C')
        except ValueError as exc:
            scenes.append({'title':'Repeated answer rejected','result':{'error':str(exc)}})
        before=agent.profile(); agent.memory.close(); agent=Agent(ROOT/'data/notes.json',db)
        after=agent.profile()
        scenes.append({'title':'Persistence after restart','result':{'equal_before_after':before==after,**after}})
        agent.memory.close()
    out=ROOT/'evidence/demo_trace.json'; out.write_text(json.dumps(scenes,indent=2))
    print('StudyPilot | Ibrahim Hasan | Individual | ITAI 2376')
    print('Actual execution. Ratings and practice answers below are scripted demonstration inputs, not a user study.')
    for scene in scenes:
        print('\n'+scene['title'])
        if 'request' in scene: print('You> '+scene['request'])
        print(json.dumps(scene['result'],indent=2))
if __name__=='__main__': main()
