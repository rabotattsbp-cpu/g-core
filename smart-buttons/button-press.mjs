/** Button press binding, G Action Control stage 02.
 * Pure UI-to-command adapter: no effects, no network, no permission grants.
 * Call with a freshly verified snapshot obtained by the trusted host.
 * An old report is a snapshot, not an authorization or live status.
 * If its project, revision, or target changed, return a refreshed panel
 * and request a new explicit press instead of silently retargeting work.
 * The resulting request still MUST pass Action Control's live checks.
 */
import { evaluate } from "./smart-logic.mjs";
const registry="9c483ce0b3d90e5d525a36ce9bcdaf2b14dd9b19";
const scope=s=>!!s&&typeof s.project==="string"&&/^[a-z0-9][a-z0-9._/-]{0,255}$/.test(s.project)&&typeof s.revision==="string"&&/^[a-f0-9]{40}$/.test(s.revision)&&s.registrySha===registry;
const intents=Object.freeze({
  next:Object.freeze(["advance_block"]),improve:Object.freeze(["improve_current"]),
  plan:Object.freeze(["read_status"]),research:Object.freeze(["research_web"]),
  integrate:Object.freeze(["check_readiness","recheck_before_integration"]),
  errors:Object.freeze(["count_and_fix","diagnose_count_and_fix"]),
  critical:Object.freeze(["target_critical"])
});
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const target=v=>Array.isArray(v)?Object.freeze([...new Set(v)].sort()):v;
const validId=v=>typeof v==="string"&&v.length>0&&v.length<=256&&v.trim()===v;
const known=action=>Object.prototype.hasOwnProperty.call(intents,action);
const readOnly=new Set(["read_status","research_web","check_readiness"]);
function binding(s,row){
  const baseSha=row.id==="integrate"?s.facts?.integrate?.baseSha??null:null;
  return Object.freeze({project:s.project,revision:s.revision,registrySha:s.registrySha,
    action:row.id,intent:row.intent,target:target(row.target),baseSha,
    state:row.state,filled:row.filled,reason:row.reason});
}
export function buildButtonPanel(snapshot){
  if(!scope(snapshot))return Object.freeze({status:"unverified",buttons:Object.freeze(evaluate(null).map(row=>Object.freeze({...row})))});
  return Object.freeze({status:"snapshot",buttons:Object.freeze(evaluate(snapshot).map(row=>Object.freeze({id:row.id,label:row.label,...binding(snapshot,row)})))});
}
export function prepareButtonPress(previous,live,requestId){
  const panel=buildButtonPanel(live);
  const out=(status,reason,request=null,ro=null)=>Object.freeze({status,reason,request,readOnly:ro,panel});
  if(!previous||!known(previous.action)||!validId(requestId))return out("rejected","invalid_press");
  if(!scope(live))return out("blocked","unverified_live_context");
  if(previous.project!==live.project||previous.revision!==live.revision||previous.registrySha!==live.registrySha)return out("refresh","scope_changed");
  const current=panel.buttons.find(row=>row.action===previous.action);
  if(!current||current.state!=="actionable"||!current.filled)return out("status_only",current?.reason??"not_actionable");
  if(!intents[current.action].includes(current.intent))return out("rejected","intent_not_allowed");
  // An old contour press can safely refresh status, but may not pick an
  // unbound new issue or PR without a new press on its refreshed identity.
  const newlyRelevantPlan=previous.action==="plan"&&current.intent==="read_status"&&current.target===null&&previous.baseSha===null&&(previous.state!=="actionable"||previous.filled!==true);
  if(!newlyRelevantPlan&&(previous.state!=="actionable"||previous.filled!==true||previous.intent!==current.intent||!same(previous.target,current.target)||previous.baseSha!==current.baseSha))return out("refresh","action_or_target_changed");
  const request=Object.freeze({project:current.project,revision:current.revision,registrySha:current.registrySha,action:current.action,intent:current.intent,target:current.target,baseSha:current.baseSha,requestId});
  return out("ready_for_control","requires_live_authorization",request,readOnly.has(current.intent));
}
export function runButtonPressTests(){
  const rev="a".repeat(40),base="c".repeat(40);
  const root={project:"g/fixture",revision:rev,registrySha:registry};
  const fact=x=>({...root,source:"fixture",verified:true,allowed:true,running:false,blocked:false,...x});
  const clean={...root,facts:{
    next:fact({currentBlockComplete:true,prerequisites:true,nextApproved:true,nextExists:true,currentBlockId:"B1",nextBlockId:"B2"}),
    improve:fact({concreteImprovement:true,taskId:"UI1"}),
    plan:fact({planChanged:true}),research:fact({openQuestion:true,taskId:"R1",internetAvailable:true}),
    integrate:fact({candidateExists:true,alreadyIntegrated:false,candidateId:"PR5",headSha:rev,baseSha:base,readinessWork:false,checksApplicable:true,applicabilityProof:"fixture",compatible:true,branchProtectionSatisfied:true,integrationPermission:true}),
    errors:fact({defects:false,diagnosticNeeded:false,mandatoryPending:false,inputsChanged:false,checksApplicable:true,applicabilityProof:"fixture"}),
    critical:fact({issueExists:false})
  }};
  const set=(id,change)=>({...clean,facts:{...clean.facts,[id]:{...clean.facts[id],...change}}});
  const scenarios=[
    ["next",clean,"advance_block","B2",false],
    ["improve",clean,"improve_current","UI1",false],
    ["plan",clean,"read_status",null,true],
    ["research",clean,"research_web","R1",true],
    ["integrate",clean,"recheck_before_integration","PR5",false],
    ["integrate",set("integrate",{readinessWork:true}),"check_readiness","PR5",true],
    ["errors",set("errors",{defects:true,defectIds:["D2","D1","D1"]}),"count_and_fix",["D1","D2"],false],
    ["errors",set("errors",{diagnosticNeeded:true,diagnosticReason:"failed test"}),"diagnose_count_and_fix",null,false],
    ["critical",set("critical",{issueExists:true,issueId:"C1",resolved:false,targetedActionAvailable:true,kind:"critical_defect",defectConfirmed:true,sameIssueRunning:false}),"target_critical","C1",false]
  ];
  let passed=0;
  const check=(v,n)=>{if(!v)throw Error(n);passed++};
  const find=(s,id)=>buildButtonPanel(s).buttons.find(x=>x.id===id);
  for(const [id,s,intent,wanted,ro] of scenarios){
    const row=find(s,id),o=prepareButtonPress(row,s,"req");
    check(o.status==="ready_for_control"&&o.request.action===id&&o.request.intent===intent&&same(o.request.target,wanted)&&o.readOnly===ro,"exact command "+id);
    check(o.request.project===root.project&&o.request.revision===rev&&o.request.registrySha===registry&&o.request.baseSha===(id==="integrate"?base:null),"scope "+id);
    check(prepareButtonPress({...row,intent:"foreign"},s,"req").status==="refresh","wrong intent "+id);
    check(prepareButtonPress({...row,revision:base},s,"req").status==="refresh","stale report "+id);
    check(prepareButtonPress({...row,filled:false},s,"req").status===(id==="plan"?"ready_for_control":"refresh"),"contour does not silently retarget "+id);
  }
  check(buildButtonPanel(clean).buttons.map(x=>x.id).join(",")==="next,improve,plan,research,integrate,errors,critical","seven buttons exact order");
  check(buildButtonPanel(null).buttons.every(x=>!x.filled),"unknown panel contour");
  const next=find(clean,"next"),integration=find(clean,"integrate");
  check(prepareButtonPress(next,set("next",{currentBlockComplete:false}),"req").status==="status_only","next blocked");
  check(prepareButtonPress(next,set("next",{nextBlockId:"B3"}),"req").status==="refresh","new block identity changed");
  check(prepareButtonPress(integration,set("integrate",{candidateId:"PR6"}),"req").status==="refresh","candidate changed");
  check(prepareButtonPress(integration,set("integrate",{baseSha:"d".repeat(40)}),"req").status==="refresh","base changed");
  check(prepareButtonPress(integration,set("integrate",{readinessWork:true}),"req").status==="refresh","integration vs readiness changed");
  check(prepareButtonPress(find(clean,"critical"),scenarios[8][1],"req").status==="refresh","new critical target requires explicit binding");
  check(prepareButtonPress(find(clean,"plan"),set("plan",{planChanged:false,informationMissing:false,alreadyShown:true}),"req").status==="status_only","completed plan returns status");
  check(prepareButtonPress(find(clean,"research"),set("research",{internetAvailable:false}),"req").status==="status_only","no internet");
  const oldPlan=find(set("plan",{planChanged:false,informationMissing:false,alreadyShown:true}),"plan");
  check(prepareButtonPress(oldPlan,clean,"req").status==="ready_for_control","newly relevant read-only plan needs no extra press");
  check(prepareButtonPress(next,null,"req").status==="blocked","no current evidence");
  check(prepareButtonPress(next,clean,"").status==="rejected","empty request ID");
  check(prepareButtonPress({...next,action:"constructor"},clean,"req").status==="rejected","foreign action");
  return {passed,failed:0};
}
