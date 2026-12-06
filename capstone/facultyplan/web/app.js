import {initialWorkspace,optimizeTerm,rankedCandidates,assessTerm,csvForTerm,facultyLoad} from './core/planning-workspace.js';
import {DEMO_FACULTY_PROFILES} from './core/faculty-profile-data.js';
const $=id=>document.getElementById(id);
let workspace,profiles,lastOptimization=null;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function reset(){
  workspace=initialWorkspace(); profiles=structuredClone(DEMO_FACULTY_PROFILES); lastOptimization=null;
  workspace.rules.confirmed=true;workspace.rules.note='Synthetic demonstration assumptions only; not institutional policy.';
  if($('scenario').value==='scarcity')profiles=profiles.map(p=>({...p,approvedCourses:p.approvedCourses.slice(0,1)}));
  if($('scenario').value==='trap'){
    const codes=['TEST 1000','TEST 1001','TEST 1002','TEST 1003'];
    workspace.courses=codes.map(code=>({code,title:'Synthetic course',credits:3,program:'Artificial Intelligence',level:'Associate',planIds:[],status:'included',notes:''}));
    workspace.terms[0].sections=codes.map((courseCode,i)=>({...structuredClone(workspace.terms[0].sections[0]),id:`S${i+1}`,courseCode}));
    profiles=Array.from({length:4},(_,i)=>({...structuredClone(profiles[0]),facultyId:`F${i}`,fullName:`Synthetic Faculty ${i+1}`,employmentType:'FT',programs:['Artificial Intelligence'],approvedCourses:codes.filter((_,c)=>[[0,1],[0,1],[2,3],[0,2]][c].includes(i))}));
    workspace.rules.ftMinimum={Fall:0,Spring:0,Summer:0};workspace.rules.ftMaximum={Fall:1,Spring:1,Summer:1};
  }
  $('term').innerHTML=workspace.terms.map(t=>`<option value="${t.id}">${t.season} ${t.year}</option>`).join('');render();
}
function render(){
  const t=workspace.terms.find(t=>t.id===$('term').value);const issues=assessTerm(workspace,t,profiles);
  const filled=t.sections.filter(s=>s.facultyId).length;
  $('status').textContent=lastOptimization?`${filled}/${t.sections.length} sections assigned. Search status: ${lastOptimization.status}. Greedy assignments in searched sections: ${lastOptimization.greedyAssigned}. Search nodes: ${lastOptimization.nodesVisited}. Review every assignment before use.`:`${filled}/${t.sections.length} sections assigned. ${t.sections.length?'Ready to optimize the synthetic draft.':'No sections are loaded for this term.'}`;
  $('sections').innerHTML=t.sections.map(s=>{
    const candidates=rankedCandidates(workspace,t,s,profiles);const eligible=candidates.filter(x=>!x.reasons.length);
    const assigned=profiles.find(p=>p.facultyId===s.facultyId);
    const evidence=assigned?`Assigned in a synthetic scenario; basis: ${s.assignmentBasis||'review'}.`:eligible.length?`${eligible.length} currently eligible candidate(s).`:candidates.slice(0,2).map(x=>`${x.profile.fullName}: ${x.reasons.join('; ')}`).join(' | ');
    return `<tr><td>${esc(s.id)}</td><td>${esc(s.courseCode)}</td><td>${esc(assigned?.fullName||'Unassigned')}</td><td><input type="checkbox" aria-label="Lock ${esc(s.id)}" data-id="${esc(s.id)}" ${s.locked?'checked':''} ${!s.facultyId?'disabled':''}></td><td>${esc(evidence)}</td></tr>`;
  }).join('')||'<tr><td colspan="5">Empty term. No Fall schedule is reused here.</td></tr>';
  $('sections').querySelectorAll('input').forEach(el=>el.addEventListener('change',()=>{t.sections.find(s=>s.id===el.dataset.id).locked=el.checked;render();}));
  $('loads').innerHTML=profiles.map(p=>`<div class="load"><span>${esc(p.fullName)} (${p.employmentType})</span><strong>${t.sections.filter(s=>s.facultyId===p.facultyId).length} this term</strong></div>`).join('');
  $('issues').innerHTML=issues.map(x=>`<li>${esc(x.severity+': '+x.message)}</li>`).join('')||'<li>No modeled review issues for the current synthetic inputs.</li>';
  $('assistant').textContent=`Rule-based preview: ${t.season} ${t.year} has ${t.sections.length} synthetic sections, ${filled} assignments, and ${issues.length} modeled review findings. Qualifications come from explicit approvals; teaching history alone does not authorize assignments. No changes were made by this explanation.`;
}
function optimize(reassignUnlocked){const r=optimizeTerm(workspace,$('term').value,profiles,{reassignUnlocked});workspace=r.workspace;lastOptimization=r.optimization;render();}
$('reset').onclick=reset;$('scenario').onchange=reset;$('term').onchange=()=>{lastOptimization=null;render();};$('optimize').onclick=()=>optimize(false);$('reoptimize').onclick=()=>optimize(true);
$('export').onclick=()=>{const t=workspace.terms.find(t=>t.id===$('term').value);const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csvForTerm(workspace,t,profiles)],{type:'text/csv'}));a.download='synthetic-facultyplan-draft.csv';a.click();URL.revokeObjectURL(a.href);};
$('predict').onclick=async()=>{if(![[$('capacity'),5],[$('overlaps'),3]].every(([el,max])=>el.value!==''&&Number.isInteger(Number(el.value))&&Number(el.value)>=0&&Number(el.value)<=max)){$('prediction').textContent='Use integer capacity 0-5 and overlaps 0-3, matching the synthetic training ranges.';return;}try{const m=await(await fetch('model.json')).json();const x=[Number($('capacity').value),Number($('overlaps').value),Number($('preference').value),2,0];const z=m.intercept+x.reduce((a,v,i)=>a+m.weights[i]*(v-m.means[i])/m.scales[i],0);const p=1/(1+Math.exp(-z));$('prediction').textContent=`Simulated review probability: ${(100*p).toFixed(1)}%. Threshold ${m.threshold.toFixed(2)}: ${p>=m.threshold?'review predicted':'review not predicted'}. Recent synthetic course count fixed at 2; short notice fixed at 0. This does not change the schedule.`;}catch{$('prediction').textContent='Model missing. Run python3 ml/train.py and reload.';}};
reset();
