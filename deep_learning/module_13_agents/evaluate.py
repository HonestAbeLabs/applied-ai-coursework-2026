"""Measured behavior and a synthetic preference experiment.
Ibrahim Hasan | Individual | ITAI 2376. No human participants or LLM outputs.
"""
import json, platform, random, statistics, tempfile, time
from datetime import datetime, timezone
from pathlib import Path
from learning_companion.agent import Agent
from learning_companion.memory import Memory
ROOT=Path(__file__).resolve().parent
CASES=[('What is overfitting?','overfitting','ok'),('Explain data splits','splits','ok'),
 ('gradient descent','gradient','ok'),('learning rate','rate','ok'),('Explain bandits','bandits','ok'),
 ('Why is memorization a problem?','overfitting','ok'),('How does the optimizer update a weight?','gradient','ok'),
 ('training validation test','splits','ok'),('step size unstable','rate','ok'),
 ('reward exploration exploitation','bandits','ok'),
 ('How can I prevent my model from memorising?',None,'fallback'),('What is a convolution?',None,'fallback'),
 ('Weather tomorrow',None,'fallback'),('calc: (0.8 * 1000)',None,'ok'),
 ('gradient descent | calc: 2-0.1*3','gradient','ok'),('overfitting | calc: 1/0','overfitting','partial'),
 ('calc: __import__("os")',None,'fallback'),('',None,'invalid')]
def main():
 rows=[]
 with tempfile.TemporaryDirectory() as d:
  agent=Agent(ROOT/'data/notes.json',str(Path(d)/'eval.db'))
  for request,topic,status in CASES:
   start=time.perf_counter(); result=agent.ask(request); elapsed=(time.perf_counter()-start)*1000
   passed=result['status']==status and (topic is None or result['context']==topic)
   rows.append(dict(request=request,expected_topic=topic,expected_status=status,passed=passed,latency_ms=elapsed,result=result))
  agent.memory.close()
 probabilities={'concise':0.25,'worked_example':0.85,'quiz':0.45}; runs=[]
 for seed in range(30):
  rng=random.Random(seed); uniforms=[rng.random() for _ in range(300)]
  memory=Memory(':memory:'); rewards=[]; actions=[]
  for u in uniforms:
   action,_=memory.choose('synthetic_topic'); reward=int(u<probabilities[action])
   episode=memory.record('synthetic_topic',action,'synthetic preference',{})
   memory.feedback(episode,reward); rewards.append(reward); actions.append(action)
  baseline_rng=random.Random(seed+10000)
  uniform_actions=[baseline_rng.choice(tuple(probabilities)) for _ in uniforms]
  runs.append(dict(seed=seed,ucb_mean_reward=statistics.mean(rewards),fixed_mean_reward=statistics.mean(int(u<0.25) for u in uniforms),
   uniform_mean_reward=statistics.mean(int(u<probabilities[a]) for u,a in zip(uniforms,uniform_actions)),
   oracle_mean_reward=statistics.mean(int(u<max(probabilities.values())) for u in uniforms),
   early_best_action_share=actions[:50].count('worked_example')/50,late_best_action_share=actions[-50:].count('worked_example')/50,
   greedy_final=memory.choose('synthetic_topic',False)[0],reward_by_step=rewards,action_by_step=actions))
  memory.close()
 # Rotate the best action to detect accidental preference for one format label.
 permutations=[]
 for best in probabilities:
  for seed in range(30):
   rng=random.Random(seed); memory=Memory(':memory:')
   for _ in range(300):
    action,_=memory.choose('rotated')
    reward=int(rng.random() < (0.85 if action==best else 0.25))
    ep=memory.record('rotated',action,'synthetic rotated preference',{})
    memory.feedback(ep,reward)
   selected=memory.choose('rotated',False)[0]
   permutations.append(dict(seed=seed,best_action=best,selected=selected,correct=selected==best))
   memory.close()
 differences=[r['ucb_mean_reward']-r['fixed_mean_reward'] for r in runs]
 result={'generated_utc':datetime.now(timezone.utc).isoformat(),'python':platform.python_version(),'platform':platform.platform(),
 'behavior':{'cases':rows,'passed':sum(r['passed'] for r in rows),'total':len(rows),'median_latency_ms':statistics.median(r['latency_ms'] for r in rows),'max_latency_ms':max(r['latency_ms'] for r in rows)},
 'policy_permutation':{'description':'Three possible best actions, 30 seeds each, 300 steps per run; synthetic .85 vs .25 rewards.', 'runs':permutations,'correct_final_choices':sum(r['correct'] for r in permutations),'total':len(permutations)},
 'synthetic_bandit':{'description':'30 seeds, 300 interactions each; invented stationary Bernoulli usefulness rewards; not a user study.',
 'reward_probabilities':probabilities,'runs':runs,'mean_ucb_reward':statistics.mean(r['ucb_mean_reward'] for r in runs),
 'mean_fixed_reward':statistics.mean(r['fixed_mean_reward'] for r in runs),
 'mean_uniform_reward':statistics.mean(r['uniform_mean_reward'] for r in runs),
 'mean_oracle_reward':statistics.mean(r['oracle_mean_reward'] for r in runs),'mean_paired_improvement':statistics.mean(differences),
 'paired_approx_95pct_ci':[statistics.mean(differences)+s*1.96*statistics.stdev(differences)/(30**0.5) for s in (-1,1)],
 'early_best_action_share':statistics.mean(r['early_best_action_share'] for r in runs),'late_best_action_share':statistics.mean(r['late_best_action_share'] for r in runs),
 'final_greedy_best_count':sum(r['greedy_final']=='worked_example' for r in runs)}}
 (ROOT/'evidence/evaluation.json').write_text(json.dumps(result,indent=2))
 print(json.dumps({k:v for k,v in result['behavior'].items() if k!='cases'},indent=2))
 print(json.dumps({k:v for k,v in result['synthetic_bandit'].items() if k!='runs'},indent=2))
 print(json.dumps({k:v for k,v in result['policy_permutation'].items() if k!='runs'},indent=2))
 if not all(r['passed'] for r in rows): raise SystemExit(1)
if __name__=='__main__': main()
