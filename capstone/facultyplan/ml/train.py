"""Reproducible synthetic review-risk experiment. Standard library only.

This is a separate academic model, not FacultyPlan's production optimizer.
Labels are simulated, not measured human decisions. No private data is read.
"""
import csv, hashlib, json, math, random, statistics
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FEATURES = ['remaining_capacity', 'overlapping_meetings', 'preference_match', 'recent_course_count', 'short_notice']
SEED = 20261206
def sigmoid(x): return 1 / (1 + math.exp(-max(-35, min(35, x))))
def dump(name, obj):
    p=ROOT/name;p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(obj,indent=2)+'\n')
def write_csv(name, rows, fields):
    p=ROOT/name;p.parent.mkdir(parents=True,exist_ok=True)
    with p.open('w',newline='') as f:
        w=csv.DictWriter(f,fieldnames=fields);w.writeheader();w.writerows(rows)
def generate():
    rng=random.Random(SEED);rows=[]
    for scenario in range(100):
        difficulty=rng.uniform(-.45,.45)
        for candidate in range(12):
            cap=rng.randint(0,5); overlap=rng.choices([0,1,2,3],[.6,.25,.1,.05])[0]
            preference=rng.randint(0,1);recent=rng.randint(0,8);short=int(rng.random()<.3)
            # Bernoulli labels from a specified simulated process; never real outcomes.
            logit=.7-.72*cap+1.35*overlap-.85*preference-.12*recent+.8*short+difficulty
            label=int(rng.random()<sigmoid(logit))
            row={'record_id':f'SYN-{scenario:03d}-{candidate:02d}','scenario_id':f'SYN-{scenario:03d}',
                'remaining_capacity':cap if rng.random()>.05 else '', 'overlapping_meetings':overlap,
                'preference_match':preference,'recent_course_count':recent,'short_notice':short,'review_needed':label}
            rows.append(row)
    raw=[dict(x) for x in rows]
    raw.extend(dict(x) for x in rows[:12])
    raw.extend(dict(rows[i],record_id=f'INVALID-{i}',overlapping_meetings=-1) for i in range(6))
    return raw
def clean(raw):
    clean_rows=[];seen=set();rejected=[];duplicate=0
    for i,r in enumerate(raw):
        row={k:str(v).strip() for k,v in r.items()}
        if row['record_id'] in seen: duplicate+=1;continue
        try:
            for f in FEATURES+['review_needed']:
                row[f]=None if row[f]=='' and f=='remaining_capacity' else int(row[f])
            bounds={'remaining_capacity':(0,5),'overlapping_meetings':(0,3),'preference_match':(0,1),'recent_course_count':(0,8),'short_notice':(0,1),'review_needed':(0,1)}
            assert all(row[f] is None or a<=row[f]<=b for f,(a,b) in bounds.items())
        except (ValueError,AssertionError): rejected.append({'source_row':i+2,'record_id':row['record_id'],'reason':'invalid type or range'});continue
        seen.add(row['record_id']);clean_rows.append(row)
    return clean_rows,{'raw_rows':len(raw),'clean_rows':len(clean_rows),'duplicates_removed':duplicate,'invalid_rows_rejected':len(rejected),'remaining_capacity_missing':sum(r['remaining_capacity'] is None for r in clean_rows),'rejected':rejected}
def preprocess(rows):
    medians=[statistics.median(r[f] for r in rows if r[f] is not None) for f in FEATURES]
    values=[[r[f] if r[f] is not None else medians[j] for j,f in enumerate(FEATURES)] for r in rows]
    means=[statistics.mean(x[j] for x in values) for j in range(5)]
    scales=[statistics.pstdev(x[j] for x in values) or 1 for j in range(5)]
    return medians,means,scales
def transform(rows, medians, means, scales):
    return [[((r[f] if r[f] is not None else medians[j])-means[j])/scales[j] for j,f in enumerate(FEATURES)] for r in rows]
def fit(x,y,l2):
    weights=[0.]*5;bias=0.;n=len(y)
    for epoch in range(900):
        dw=[0.]*5;db=0.
        for row,truth in zip(x,y):
            err=sigmoid(bias+sum(a*b for a,b in zip(row,weights)))-truth
            db+=err
            for j in range(5):dw[j]+=err*row[j]
        bias-=.15*db/n
        for j in range(5):weights[j]-=.15*(dw[j]/n+l2*weights[j])
    return weights,bias
def predict(x,w,b):return [sigmoid(b+sum(a*c for a,c in zip(r,w))) for r in x]
def evaluate(y,p,threshold):
    pred=[int(x>=threshold) for x in p]
    tp=sum(a==1 and b==1 for a,b in zip(y,pred));tn=sum(a==0 and b==0 for a,b in zip(y,pred))
    fp=sum(a==0 and b==1 for a,b in zip(y,pred));fn=sum(a==1 and b==0 for a,b in zip(y,pred))
    precision=tp/(tp+fp) if tp+fp else 0;recall=tp/(tp+fn) if tp+fn else 0
    pos=[p[i] for i,v in enumerate(y) if v];neg=[p[i] for i,v in enumerate(y) if not v]
    auc=sum((a>b)+.5*(a==b) for a in pos for b in neg)/(len(pos)*len(neg)) if pos and neg else None
    return {'n':len(y),'accuracy':(tp+tn)/len(y),'precision':precision,'recall':recall,'f1':2*precision*recall/(precision+recall) if precision+recall else 0,'roc_auc':auc,'brier':statistics.mean((a-b)**2 for a,b in zip(y,p)), 'log_loss':-statistics.mean(a*math.log(max(b,1e-12))+(1-a)*math.log(max(1-b,1e-12)) for a,b in zip(y,p)), 'confusion_matrix':{'tn':tn,'fp':fp,'fn':fn,'tp':tp}}
def run():
    raw=generate();fields=list(raw[0]);write_csv('data/synthetic_raw.csv',raw,fields)
    rows,audit=clean(raw);dump('results/cleaning_audit.json',audit)
    groups=sorted({r['scenario_id'] for r in rows});random.Random(SEED+1).shuffle(groups)
    split={g:('train' if i<60 else 'validation' if i<80 else 'test') for i,g in enumerate(groups)}
    for r in rows:r['split']=split[r['scenario_id']]
    parts={name:[r for r in rows if r['split']==name] for name in ['train','validation','test']}
    assert all(not ({r['scenario_id'] for r in parts[a]} & {r['scenario_id'] for r in parts[b]}) for a,b in [('train','validation'),('train','test'),('validation','test')])
    medians,means,scales=preprocess(parts['train'])
    x={k:transform(v,medians,means,scales) for k,v in parts.items()};y={k:[r['review_needed'] for r in v] for k,v in parts.items()}
    experiments=[]
    for l2 in [0.,.01,.1]:
        w,b=fit(x['train'],y['train'],l2);p=predict(x['validation'],w,b)
        experiments.append({'l2':l2,'weights':w,'intercept':b,'validation_log_loss':evaluate(y['validation'],p,.5)['log_loss']})
    best=min(experiments,key=lambda r:r['validation_log_loss']);valp=predict(x['validation'],best['weights'],best['intercept'])
    thresholds=[.3,.4,.5,.6,.7];threshold=max(thresholds,key=lambda t:evaluate(y['validation'],valp,t)['f1'])
    model={'model_type':'logistic_regression','purpose':'synthetic review-needed demonstration only','seed':SEED,'features':FEATURES,'medians':medians,'means':means,'scales':scales,'weights':best['weights'],'intercept':best['intercept'],'l2':best['l2'],'threshold':threshold,'epochs':900,'learning_rate':.15,'training_rows':len(parts['train']),'training_groups':60}
    dump('models/review_risk.json',model);dump('web/model.json',model)
    prevalence=statistics.mean(y['train']);majority=int(prevalence>=.5)
    metrics={'disclosure':'All examples and labels are synthetic. Test metrics estimate imitation of the specified generator, not real faculty suitability or deployment performance.','seed':SEED,'split_rows':{k:len(v) for k,v in parts.items()},'split_positive':{k:sum(y[k]) for k in parts},'model_selection':experiments,'threshold_selection':'Highest validation F1 among 0.3,0.4,0.5,0.6,0.7; test untouched','threshold':threshold,'model':{},'baseline':{}}
    for k in parts:
        p=predict(x[k],best['weights'],best['intercept']);metrics['model'][k]=evaluate(y[k],p,threshold)
        metrics['baseline'][k]=evaluate(y[k],[prevalence]*len(y[k]),.5)
        prediction_rows=[{**r,'probability':round(prob,8),'predicted_review':int(prob>=threshold)} for r,prob in zip(parts[k],p)]
        write_csv(f'results/{k}_predictions.csv',prediction_rows,list(prediction_rows[0]))
    dump('results/evaluation.json',metrics)
    write_csv('data/synthetic_clean.csv',rows,list(rows[0]))
    prepared=[]
    for k in parts:
        for row,values in zip(parts[k],x[k]):prepared.append({'record_id':row['record_id'],'scenario_id':row['scenario_id'],'split':k,**{f:round(v,10) for f,v in zip(FEATURES,values)},'review_needed':row['review_needed']})
    write_csv('data/synthetic_preprocessed.csv',prepared,list(prepared[0]))
    eda={'rows':len(rows),'groups':100,'class_counts':{'no_review':sum(not r['review_needed'] for r in rows),'review':sum(r['review_needed'] for r in rows)},'features':{}}
    for f in FEATURES:
        vals=[r[f] for r in rows if r[f] is not None];eda['features'][f]={'n':len(vals),'missing':len(rows)-len(vals),'min':min(vals),'max':max(vals),'mean':statistics.mean(vals),'median':statistics.median(vals),'stdev':statistics.pstdev(vals)}
    dump('results/eda.json',eda)
    # Independent persistence check: reload the saved model and reproduce test scores.
    loaded=json.loads((ROOT/'models/review_risk.json').read_text());reloaded=predict(transform(parts['test'],loaded['medians'],loaded['means'],loaded['scales']),loaded['weights'],loaded['intercept'])
    assert reloaded==predict(x['test'],best['weights'],best['intercept'])
    assert len(rows)==1200 and audit['duplicates_removed']==12 and audit['invalid_rows_rejected']==6
    assert sum(metrics['model']['test']['confusion_matrix'].values())==240
    dump('results/reproducibility_checks.json',{'group_leakage':False,'preprocessing_fit':'train only','test_rows':240,'saved_model_prediction_identity':True,'cleaning_count_checks':True,'class_balance_not_stratified':'Group shuffle split; label balance reported separately','majority_class':majority,'train_positive_prevalence':prevalence})
    print(json.dumps({'cleaning':{k:v for k,v in audit.items() if k!='rejected'},'test':metrics['model']['test'],'baseline_test':metrics['baseline']['test'],'selected_l2':best['l2'],'threshold':threshold},indent=2))
if __name__=='__main__':run()
