/** G Smart Navigation 0.1.0 — advisory layer for seven Royal Satin buttons.
 * No execution, permissions, network, automatic navigation or UI style changes.
 * Receives trusted current evidence; does not authenticate it independently.
 * Priority is a presentation heuristic, not a new registry rule.
 * Existing Action Control remains the execution boundary.
 */
import { buildButtonPanel } from "./button-press.mjs";
const registry="cab83fcd020dfbe4a96b15f8f3bd159a42f886e2";
const text=v=>typeof v==="string"&&v.length>0&&v.length<=256&&v.trim()===v;
const sha=v=>typeof v==="string"&&/^[a-f0-9]{40}$/.test(v);
const order=["critical","errors","integrate","next","improve","research","plan"];
const labels={
 critical:"Устранить конкретную критическую проблему.",
 errors:"Устранить выявленные дефекты или провести обоснованную диагностику.",
 integrate:"Проверить или внести конкретный кандидат.",
 next:"Перейти к следующему утверждённому блоку.",
 improve:"Выполнить обоснованное улучшение текущего блока.",
 research:"Получить недостающие сведения без изменения проекта.",
 plan:"Получить актуальные план и статус."
};
export function navigate(context){
  const valid=!!context&&context.verified===true&&text(context.evidenceId);
  const s=valid?context.snapshot:null;
  const panel=buildButtonPanel(s);
  const result=(status,reason,recommendation=null,alternatives=[])=>Object.freeze({
    status,reason,recommendation,alternatives:Object.freeze(alternatives),panel,
    evidenceId:valid?context.evidenceId:null,advisoryOnly:true
  });
  if(panel.status!=="snapshot")return result("unknown","Нет подтверждённого актуального состояния.");
  const f=s.facts||{};
  const verified=x=>!!x&&x.verified===true&&x.project===s.project&&x.revision===s.revision&&x.registrySha===registry&&text(x.source);
  const rows=new Map(panel.buttons.map(x=>[x.id,x]));
  const e=verified(f.errors)?f.errors:null,c=verified(f.critical)?f.critical:null;
  const cleanErrors=!!e&&e.defects===false&&e.diagnosticNeeded===false&&e.mandatoryPending===false&&e.inputsChanged===false&&e.checksApplicable===true&&text(e.applicabilityProof)&&e.running===false&&e.blocked===false&&(e.defectIds===undefined||(Array.isArray(e.defectIds)&&e.defectIds.length===0));
  const clearCritical=!!c&&c.running===false&&c.blocked===false&&c.sameIssueRunning!==true&&c.riskLevel!=="critical"&&(
    (c.issueExists===false&&c.defectConfirmed!==true&&c.riskCauseEstablished!==true&&!text(c.issueId))||
    (c.issueExists===true&&text(c.issueId)&&c.resolved===true&&c.resolutionVerified===true&&text(c.resolutionProof)&&c.sameIssueRunning===false));
  const busy=panel.buttons.some(row=>row.state==="running")||Object.values(f).some(x=>verified(x)&&x.running===true)||!!c&&c.sameIssueRunning===true;
  // Global coordinator status is supplied by the trusted host. Unknown is not idle.
  if(context.coordinatorState==="uncertain")return result("blocked","Исход предыдущей команды не подтверждён; требуется сверка.");
  if(busy||context.coordinatorState==="running")return result("running","Работа уже выполняется; повторную команду не рекомендую.");
  if(context.coordinatorState!=="idle")return result("unknown","Не подтверждено отсутствие параллельной работы.");
  const choices=order.map(id=>rows.get(id)).filter(row=>{
    if(!row||row.state!=="actionable"||row.filled!==true)return false;
    if(row.id==="next"||row.intent==="recheck_before_integration"){
      if(!cleanErrors||!clearCritical)return false;
    }
    // Readiness check is read-only and not a merge.
    if(row.id==="integrate"&&(!sha(row.baseSha)||!text(row.target)))return false;
    return true;
  });
  const pick=row=>Object.freeze({id:row.id,label:row.label,intent:row.intent,target:row.target,baseSha:row.baseSha,
    project:row.project,revision:row.revision,registrySha:row.registrySha,
    reason:labels[row.id],stateReason:row.reason});
  // Known unresolved critical evidence: only targeted work or read-only
  // information gathering may be recommended; never suggest unrelated changes.
  const criticalConcern=!!c&&!clearCritical&&(c.issueExists===true||c.defectConfirmed===true||c.riskCauseEstablished===true||c.riskLevel==="critical");
  const openDefects=!!e&&(e.defects===true||e.diagnosticNeeded===true||e.mandatoryPending===true||e.inputsChanged===true||e.checksApplicable===false||(Array.isArray(e.defectIds)&&e.defectIds.length>0));
  const eligible=choices.filter(row=>!criticalConcern||["critical","errors","plan","research"].includes(row.id)).filter(row=>!openDefects||!["next","improve"].includes(row.id));
  if(eligible.length)return result("recommendation","Актуальное полезное действие; выполнение требует отдельной проверки.",pick(eligible[0]),eligible.slice(1).map(pick));
  const readyButUnverified=choices.length===0&&panel.buttons.some(r=>r.filled&&(r.id==="next"||r.intent==="recheck_before_integration"));
  if(criticalConcern||openDefects||readyButUnverified||panel.buttons.some(r=>r.state==="blocked"))return result("blocked","Есть незакрытые условия; подходящая подтверждённая команда не установлена.");
  if(panel.buttons.some(r=>r.state==="unknown"))return result("unknown","Недостаточно данных для рекомендации.");
  return result("no_action","Нового полезного действия не установлено.");
}
export function runNavigationTests(){
  const rev="a".repeat(40),base="c".repeat(40);
  const root={project:"g/fixture",revision:rev,registrySha:registry};
  const fact=x=>({...root,source:"fixture",verified:true,allowed:true,running:false,blocked:false,...x});
  const s={...root,facts:{
    next:fact({currentBlockComplete:true,prerequisites:true,nextApproved:true,nextExists:true,currentBlockId:"B1",nextBlockId:"B2"}),
    improve:fact({concreteImprovement:true,taskId:"UI1"}),plan:fact({planChanged:true}),research:fact({openQuestion:true,taskId:"R1",internetAvailable:true}),
    integrate:fact({candidateExists:true,alreadyIntegrated:false,candidateId:"PR5",headSha:rev,baseSha:base,readinessWork:false,checksApplicable:true,applicabilityProof:"fixture",compatible:true,branchProtectionSatisfied:true,integrationPermission:true}),
    errors:fact({defects:false,diagnosticNeeded:false,mandatoryPending:false,inputsChanged:false,checksApplicable:true,applicabilityProof:"fixture",defectIds:[]}),
    critical:fact({issueExists:false})
  }};
  const set=(snap,id,extra)=>({...snap,facts:{...snap.facts,[id]:{...snap.facts[id],...extra}}});
  const ctx=(snapshot=s,extra={})=>({snapshot,verified:true,evidenceId:"fixture-1",coordinatorState:"idle",...extra});
  const run=(snap=s,extra={})=>navigate(ctx(snap,extra));
  let passed=0;
  const check=(v,n)=>{if(!v)throw Error(n);passed++};
  const expect=(snap,id,description,extra={})=>{const r=run(snap,extra);check(r.recommendation?.id===id,description+" got "+JSON.stringify(r.recommendation));return r};
  const noMerge=set(s,"integrate",{candidateExists:false});
  const noNext=set(noMerge,"next",{nextExists:false});
  const noImprove=set(noNext,"improve",{concreteImprovement:false});
  const noResearch=set(noImprove,"research",{openQuestion:false,resultApplicable:true});
  const done=set(noResearch,"plan",{planChanged:false,informationMissing:false,alreadyShown:true});
  expect(s,"integrate","candidate before new block");
  expect(noMerge,"next","next ready");
  expect(noNext,"improve","improvement");
  expect(noImprove,"research","research");
  expect(noResearch,"plan","plan");
  check(run(done).status==="no_action","all complete");
  const critical=set(s,"critical",{issueExists:true,issueId:"C1",resolved:false,targetedActionAvailable:true,kind:"critical_defect",defectConfirmed:true,sameIssueRunning:false});
  const selected=expect(critical,"critical","critical first");
  check(selected.alternatives.every(x=>!["next","integrate","improve"].includes(x.id)),"no unrelated mutation during critical issue");
  const errors=set(s,"errors",{defects:true,defectIds:["D2","D1"]});
  expect(errors,"errors","defects before progress");
  expect(set(s,"errors",{diagnosticNeeded:true,diagnosticReason:"failed test"}),"errors","diagnostic");
  const blocked=set(critical,"critical",{targetedActionAvailable:false});
  expect(blocked,"research","only information when critical work unavailable");
  check(!run(blocked).alternatives.some(x=>["next","integrate","improve"].includes(x.id)),"critical block remains");
  check(run(set(critical,"critical",{sameIssueRunning:true})).status==="running","active critical task");
  for(const id of order)check(run(set(s,id,{running:true})).status==="running","running "+id);
  for(const state of ["running","uncertain",undefined,"offline"])check(run(s,{coordinatorState:state}).recommendation===null,"coordinator "+state);
  for(const extra of [{verified:false},{evidenceId:""},{snapshot:null}])check(navigate(ctx(s,extra)).recommendation===null,"unverified context");
  for(const snap of [null,{}, {...s,registrySha:base},{...s,revision:"bad"}])check(run(snap).status==="unknown","bad scope");
  for(const id of ["critical","errors"]){
    const missing={...s,facts:{...s.facts,[id]:undefined}};
    const r=run(missing);
    check([r.recommendation,...r.alternatives].filter(Boolean).every(x=>x.id!=="next"&&x.intent!=="recheck_before_integration"),"missing clearance "+id);
  }
  const risky=set(s,"critical",{riskLevel:"critical"});
  check([run(risky).recommendation,...run(risky).alternatives].filter(Boolean).every(x=>!["next","integrate","improve"].includes(x.id)),"risk label alone not progression");
  const pending=set(s,"errors",{mandatoryPending:true});
  check([run(pending).recommendation,...run(pending).alternatives].filter(Boolean).every(x=>!["next","improve"].includes(x.id)),"pending tests");
  const reading=set(s,"integrate",{readinessWork:true});
  check(expect(reading,"integrate","read-only readiness").recommendation.intent==="check_readiness","no merge intent");
  check(run(s).panel.buttons.map(x=>x.id).join(",")==="next,improve,plan,research,integrate,errors,critical","preserve order");
  check(JSON.stringify(run(s).panel)===JSON.stringify(buildButtonPanel(s)),"preserve exact panel states");
  check(run(s).advisoryOnly===true&&!Object.hasOwn(run(s),"request"),"advisory only");
  const frozen=JSON.stringify(s);run(s);check(JSON.stringify(s)===frozen,"no input mutation");
  check(Object.isFrozen(run(s))&&Object.isFrozen(run(s).recommendation)&&Object.isFrozen(run(s).alternatives),"immutable advice");
  // Matrix: different evidence, active flags and permissions; no recommendation
  // may refer to a contour button, or an unauthorized/changed target.
  let matrix=0;
  for(const id of order)for(const allowed of [true,false,undefined])for(const running of [true,false])for(const blocked of [true,false])for(const verified of [true,false]){
    const snap=set(s,id,{allowed,running,blocked,verified});
    const r=run(snap),items=[r.recommendation,...r.alternatives].filter(Boolean);
    check(items.every(x=>r.panel.buttons.some(y=>y.id===x.id&&y.filled&&y.state==="actionable"&&y.intent===x.intent&&JSON.stringify(y.target)===JSON.stringify(x.target))),"matrix exact action");
    matrix++;
  }
  return {passed,failed:0,matrix};
}
