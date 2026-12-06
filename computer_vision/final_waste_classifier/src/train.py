"""Reproducible TrashNet transfer-learning experiment. No external API required."""
from pathlib import Path
import copy, csv, hashlib, json, os, random, time, urllib.request, zipfile, platform
import numpy as np
import torch
from torch import nn
from torch.utils.data import Dataset, DataLoader
from torchvision.models import mobilenet_v3_small, MobileNet_V3_Small_Weights
from PIL import Image
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt

ROOT=Path(__file__).resolve().parents[1]
DATA=ROOT/'data'; OUT=ROOT/'results'; MODELS=ROOT/'models'
for p in (DATA, OUT, MODELS): p.mkdir(exist_ok=True,parents=True)
os.environ.setdefault('TORCH_HOME',str(DATA/'torch_cache'))
SEED=1378
random.seed(SEED);np.random.seed(SEED);torch.manual_seed(SEED)
torch.set_num_threads(4)
DEVICE='mps' if torch.backends.mps.is_available() else ('cuda' if torch.cuda.is_available() else 'cpu')
URL='https://raw.githubusercontent.com/garythung/trashnet/master/data/dataset-resized.zip'
archive=DATA/'dataset-resized.zip'
if not archive.exists(): urllib.request.urlretrieve(URL,archive)
archive_hash=hashlib.sha256(archive.read_bytes()).hexdigest()
with zipfile.ZipFile(archive) as z:
    for info in z.infolist():
        name=Path(info.filename)
        if name.is_absolute() or '..' in name.parts: raise ValueError('Unsafe archive path')
        if info.filename.startswith('dataset-resized/') and info.filename.lower().endswith('.jpg'):
            z.extract(info,DATA)
classes=sorted(p.name for p in (DATA/'dataset-resized').iterdir() if p.is_dir())
records=[]; groups={}; duplicates=0
for label,category in enumerate(classes):
    for p in sorted((DATA/'dataset-resized'/category).glob('*.jpg')):
        with Image.open(p) as im:
            im=im.convert('RGB');digest=hashlib.sha256(str(im.size).encode()+im.tobytes()).hexdigest()
        groups.setdefault(digest,[]).append({'path':str(p.relative_to(DATA)),'label':label,'sha256_pixels':digest})
# Resolve the complete group before choosing any representative. All files in
# cross-label groups are excluded; no ambiguous file is assigned a new label.
conflicts=[]; same_label_duplicates=[]
for digest,group in groups.items():
    if len({r['label'] for r in group})>1:
        conflicts.append({'sha256_pixels':digest,'files':group})
        continue
    records.append(group[0])
    if len(group)>1:
        same_label_duplicates.append({'kept':group[0]['path'],'excluded':[r['path'] for r in group[1:]]})
        duplicates+=len(group)-1
audit={'raw_images':sum(len(g) for g in groups.values()),'conflicting_groups':len(conflicts),
       'conflicting_files_excluded':sum(len(g['files']) for g in conflicts),
       'same_label_duplicates_excluded':duplicates,'retained_images':len(records),
       'conflicts':conflicts,'same_label_duplicates':same_label_duplicates,
       'policy':'Exclude every member of a conflicting-label exact-pixel group; retain first sorted representative of each same-label group. Original data remain unchanged.'}
(OUT/'data_audit.json').write_text(json.dumps(audit,indent=2)+'\n')
print('Data audit:',json.dumps({k:v for k,v in audit.items() if k not in ('conflicts','same_label_duplicates','policy')}),flush=True)
rng=np.random.default_rng(SEED)
for label in range(len(classes)):
    ids=np.array([i for i,r in enumerate(records) if r['label']==label]);rng.shuffle(ids)
    n=len(ids);a=int(n*.70);b=int(n*.85)
    for split,part in [('train',ids[:a]),('validation',ids[a:b]),('test',ids[b:])]:
        for i in part: records[i]['split']=split
with (OUT/'split_manifest.csv').open('w') as f:
    w=csv.DictWriter(f,fieldnames=list(records[0]));w.writeheader();w.writerows(records)
weights=MobileNet_V3_Small_Weights.IMAGENET1K_V1
transform=weights.transforms()
backbone=mobilenet_v3_small(weights=weights);backbone.classifier=nn.Identity();backbone.eval().to(DEVICE)
for p in backbone.parameters():p.requires_grad=False
class Images(Dataset):
    def __len__(self):return len(records)
    def __getitem__(self,i):
        with Image.open(DATA/records[i]['path']) as im:return transform(im.convert('RGB'))
cache=DATA/'features.pt'
cache_key=hashlib.sha256(json.dumps({'records':records,'weights':str(weights),'torch':str(torch.__version__),'transform':str(transform)},sort_keys=True).encode()).hexdigest()
stored=torch.load(cache,weights_only=True) if cache.exists() else {}
if stored.get('cache_key')==cache_key:
    features=stored['features']
else:
    fs=[]
    with torch.inference_mode():
        for i,batch in enumerate(DataLoader(Images(),batch_size=32,num_workers=0)):
            fs.append(backbone(batch.to(DEVICE)).cpu())
            if i%10==0: print('Extracted',min((i+1)*32,len(records)),'/',len(records),flush=True)
    features=torch.cat(fs);torch.save({'paths':[r['path'] for r in records],'features':features,'cache_key':cache_key},cache)
y=torch.tensor([r['label'] for r in records]);ids={s:torch.tensor([i for i,r in enumerate(records) if r['split']==s]) for s in ['train','validation','test']}
mean=features[ids['train']].mean(0);std=features[ids['train']].std(0).clamp_min(.01)
x=(features-mean)/std
counts=torch.bincount(y[ids['train']],minlength=len(classes)).float()
class_weights=counts.sum()/(len(classes)*counts)
experiments=[];best_score=-1
for name,hidden,decay in [('linear',0,.01),('small_mlp',128,.1)]:
    torch.manual_seed(SEED)
    head=nn.Linear(x.shape[1],len(classes)) if not hidden else nn.Sequential(nn.Linear(x.shape[1],hidden),nn.ReLU(),nn.Dropout(.3),nn.Linear(hidden,len(classes)))
    opt=torch.optim.AdamW(head.parameters(),lr=.003,weight_decay=decay)
    lossfn=nn.CrossEntropyLoss(weight=class_weights)
    history=[];local_best=-1;stale=0
    for epoch in range(1,181):
        head.train();perm=ids['train'][torch.randperm(len(ids['train']))];total=0
        for batch in perm.split(128):
            opt.zero_grad();loss=lossfn(head(x[batch]),y[batch]);loss.backward();opt.step();total+=float(loss.detach())*len(batch)
        head.eval()
        with torch.inference_mode():
            logits=head(x[ids['validation']]);acc=float((logits.argmax(1)==y[ids['validation']]).float().mean());vl=float(lossfn(logits,y[ids['validation']]))
        history.append({'epoch':epoch,'train_loss':total/len(perm),'validation_loss':vl,'validation_accuracy':acc})
        if acc>local_best:
            local_best=acc;local_epoch=epoch;local_state=copy.deepcopy(head.state_dict());stale=0
        else:stale+=1
        if stale>=25:break
    experiments.append({'name':name,'hidden':hidden,'weight_decay':decay,'best_epoch':local_epoch,'validation_accuracy':local_best,'history':history})
    print('Candidate',name,'validation',local_best,'epoch',local_epoch,flush=True)
    if local_best>best_score:
        best_score=local_best;best_head=head;best_state=local_state;best_name=name;best_hidden=hidden
best_head.load_state_dict(best_state);best_head.eval()
with torch.inference_mode():
    logits=best_head(x[ids['test']]);prob=logits.softmax(1);pred=prob.argmax(1);truth=y[ids['test']]
cm=np.zeros((len(classes),len(classes)),int)
for a,b in zip(truth.tolist(),pred.tolist()):cm[a,b]+=1
precision=np.diag(cm)/np.maximum(cm.sum(0),1);recall=np.diag(cm)/np.maximum(cm.sum(1),1)
f1=2*precision*recall/np.maximum(precision+recall,1e-12)
accuracy=float((pred==truth).float().mean())
baseline=int(counts.argmax());baseline_acc=float((truth==baseline).float().mean())
# CPU end-to-end single-image latency includes decoding and transforms, after five warmups.
backbone.cpu();timings=[]
for j,idx in enumerate(ids['test'][:55]):
    start=time.perf_counter()
    with Image.open(DATA/records[int(idx)]['path']) as im: batch=transform(im.convert('RGB')).unsqueeze(0)
    with torch.inference_mode():p=best_head((backbone(batch)-mean)/std).softmax(1)
    if j>=5:timings.append(time.perf_counter()-start)
checkpoint={'backbone':backbone.state_dict(),'head':best_head.state_dict(),'mean':mean,'std':std,'classes':classes,'hidden':best_hidden,'seed':SEED}
torch.save(checkpoint,MODELS/'waste_classifier.pt')
predictions=[]
for j,idx in enumerate(ids['test'].tolist()):
    predictions.append({'path':records[idx]['path'],'true':classes[int(truth[j])],'predicted':classes[int(pred[j])],'confidence':float(prob[j].max()),'correct':bool(pred[j]==truth[j])})
metrics={'dataset_source':URL,'archive_sha256':archive_hash,'seed':SEED,'classes':classes,'image_count':len(records),'exact_pixel_duplicates_removed':duplicates,'split_counts':{s:len(a) for s,a in ids.items()},'feature_device':DEVICE,'torch_version':str(torch.__version__),'selection':best_name,'validation_accuracy':best_score,'test_accuracy':accuracy,'macro_f1':float(f1.mean()),'majority_baseline_accuracy':baseline_acc,'confusion_matrix':cm.tolist(),'per_class':[{ 'class':c,'precision':float(precision[i]),'recall':float(recall[i]),'f1':float(f1[i]),'support':int(cm[i].sum())} for i,c in enumerate(classes)],'latency_cpu':{'n':len(timings),'median_s':float(np.median(timings)),'p95_s':float(np.percentile(timings,95))},'blueprint_targets':{'accuracy':.85,'inference_seconds':1},'experiments':experiments}
metrics.update(raw_image_count=audit['raw_images'], conflicting_label_groups_excluded=audit['conflicting_groups'], conflicting_label_files_excluded=audit['conflicting_files_excluded'],exact_pixel_duplicates_removed=duplicates+audit['conflicting_files_excluded'],exact_pixel_duplicates_definition='All excluded files: conflicting groups plus redundant same-label copies.',correct_test_predictions=int((pred==truth).sum()))
n=len(truth);z=1.96;den=1+z*z/n;center=(accuracy+z*z/(2*n))/den;radius=z*np.sqrt(accuracy*(1-accuracy)/n+z*z/(4*n*n))/den
metrics['accuracy_wilson_95']=[float(center-radius),float(center+radius)]
(OUT/'metrics.json').write_text(json.dumps(metrics,indent=2)+'\n')
(OUT/'predictions.json').write_text(json.dumps(predictions,indent=2)+'\n')
fig,ax=plt.subplots(figsize=(7,6));im=ax.imshow(cm,cmap='Blues');fig.colorbar(im,ax=ax)
ax.set(xticks=range(6),yticks=range(6),xticklabels=classes,yticklabels=classes,xlabel='Predicted category',ylabel='Actual category',title=f'Held-out TrashNet images | accuracy {accuracy:.1%}')
plt.setp(ax.get_xticklabels(),rotation=30,ha='right')
for i in range(6):
    for j in range(6):ax.text(j,i,str(cm[i,j]),ha='center',va='center',color='white' if cm[i,j]>cm.max()/2 else '#18303b')
fig.tight_layout();fig.savefig(OUT/'confusion_matrix.png',dpi=160);plt.close(fig)
fig,axs=plt.subplots(2,4,figsize=(12,7))
examples=[p for p in predictions if p['correct']][:4]+sorted([p for p in predictions if not p['correct']],key=lambda p:-p['confidence'])[:4]
for ax,p in zip(axs.flat,examples):
    ax.imshow(Image.open(DATA/p['path']));ax.set_title(f"True: {p['true']}\nPred: {p['predicted']} ({p['confidence']:.0%})",fontsize=10);ax.axis('off')
fig.suptitle('Four successes and four confidently wrong predictions');fig.tight_layout();fig.savefig(OUT/'examples.png',dpi=160);plt.close(fig)
fig,ax=plt.subplots(figsize=(7,4))
for e in experiments:ax.plot([h['epoch'] for h in e['history']],[h['validation_accuracy'] for h in e['history']],label=e['name'])
ax.set(xlabel='Training epoch',ylabel='Validation accuracy',title='Select using validation data only');ax.legend();fig.tight_layout();fig.savefig(OUT/'learning_curves.png',dpi=160);plt.close(fig)
print(json.dumps({k:metrics[k] for k in ['image_count','split_counts','selection','test_accuracy','macro_f1','latency_cpu']},indent=2),flush=True)
