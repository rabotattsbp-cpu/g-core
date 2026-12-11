/** G Smart Logic 0.2.2 — seven-action decision prototype.
 * Registry 1.30 functional contract; 1.31 final design approval; reviewed against 1.32.
 * Pins reviewed registry blob cab83fcd020dfbe4a96b15f8f3bd159a42f886e2.
 * A different registry revision requires review; unknown evidence fails closed.
 * Input facts MUST come from a verified project adapter, not user-provided claims.
 * verified/source are provenance assertions, NOT independently authenticated here.
 * No GitHub access, execution, merge, CI, haptic or UI side effects.
 * Intent is advice, never permission. Re-fetch live facts before execution.
 * Shared evidence: unresolved or contradictory facts for the same project/revision
 * veto readiness. A risk cause is not a defect; an unverified resolution is not completion.
 * Missing/stale evidence does not establish clearance: the trusted adapter must
 * establish mandatory readiness facts, and the executor must re-fetch them.
 * No atomic locks yet: running checks are snapshot-based, not race protection.
 * defectIds are normalized identifiers for confirmed defects, not raw test failures.
 * The critical target is a single report-grounded issue or established risk cause.
 * Mandatory tests remain governed by registry rules 5, 7 and 8.
 * Stages 02–06 (execution control, navigation, UI, haptics, accessibility) remain planned.
 * Run: node --input-type=module -e "import {runSelfTests} from './smart-logic.mjs'; console.log(runSelfTests())"
 */
export function evaluate(snapshot) {
  const keys=["next","improve","plan","research","integrate","errors","critical"];
  const names=["Далее","Улучшить","План","Исследовать","Внести","Ошибки","Критические ошибки"];
  const validText=v=>typeof v==="string"&&v.trim().length>0;
  const sha=v=>typeof v==="string"&&/^[a-f0-9]{40}$/i.test(v);
  const scope=!!snapshot&&validText(snapshot.project)&&sha(snapshot.revision)&&sha(snapshot.registrySha)&&snapshot.registrySha==="cab83fcd020dfbe4a96b15f8f3bd159a42f886e2";
  const facts=scope&&snapshot.facts&&typeof snapshot.facts==="object"?snapshot.facts:{};
  const verified=f=>scope&&f&&f.verified===true&&f.project===snapshot.project&&f.revision===snapshot.revision&&f.registrySha===snapshot.registrySha&&validText(f.source);
  // Evaluate shared evidence once, before deriving independent visual states.
  // Same project/revision is the conservative affected scope.
  const criticalFact=verified(facts.critical)?facts.critical:null;
  const errorFact=verified(facts.errors)?facts.errors:null;
  const defectIds=f=>Array.isArray(f?.defectIds)&&f.defectIds.every(validText)?[...new Set(f.defectIds)]:null;
  const errorIds=defectIds(errorFact);
  const contradictoryErrors=!!errorFact&&(
    (errorFact.defects===false&&Array.isArray(errorFact.defectIds)&&errorFact.defectIds.length>0)||
    (errorFact.defects===true&&errorIds!==null&&errorIds.length===0)||
    (errorFact.defectIds!==undefined&&errorIds===null));
  const openErrors=!!errorFact&&(errorFact.defects===true||contradictoryErrors||
    (errorIds!==null&&errorIds.length>0));
  const pendingChecks=!!errorFact&&(errorFact.mandatoryPending===true||errorFact.inputsChanged===true||errorFact.diagnosticNeeded===true||errorFact.checksApplicable===false);
  const criticalCleared=!!criticalFact&&criticalFact.issueExists===true&&validText(criticalFact.issueId)&&criticalFact.resolved===true&&criticalFact.resolutionVerified===true&&validText(criticalFact.resolutionProof)&&criticalFact.running===false&&criticalFact.sameIssueRunning===false;
  const criticalContradiction=!!criticalFact&&criticalFact.issueExists===false&&(
    criticalFact.defectConfirmed===true||criticalFact.riskCauseEstablished===true||
    (validText(criticalFact.issueId)&&criticalFact.resolved!==true));
  const criticalOpen=!!criticalFact&&(criticalContradiction||
    (!criticalCleared&&(criticalFact.issueExists===true||criticalFact.defectConfirmed===true||criticalFact.riskCauseEstablished===true||criticalFact.running===true||criticalFact.sameIssueRunning===true)));
  const criticalScopeUnknown=!!criticalFact&&!criticalCleared&&criticalFact.riskLevel==="critical"&&criticalFact.issueExists!==false;
  const readinessConflict=criticalOpen||criticalScopeUnknown||openErrors||pendingChecks||
    (!!errorFact&&errorFact.running===true);
  const result=(id,label,state,reason,intent="none",target=null)=>({id,label,state,filled:state==="actionable",reason,intent,target});
  const get=(id,label)=>{
    const f=facts[id];
    const out=(state,reason,intent,target)=>result(id,label,state,reason,intent,target);
    if(!verified(f))return out("unknown","Нет подтверждённых сведений для текущего проекта, SHA и поддерживаемой редакции реестра.");
    if(f.running===true)return out("running","Соответствующее действие уже выполняется.");
    if(f.blocked===true)return out("blocked","Есть блокер; повторный запуск не нужен.");
    if(f.allowed!==true)return out("blocked","Нет подтверждения полномочий на действие.");
    if(f.running!==false||f.blocked!==false)return out("unknown","Не подтверждены отсутствие текущего запуска и блокеров.");
    if(id==="next"){
      if(f.nextExists===false)return out("not_needed","Следующего блока нет.");
      if(f.currentBlockComplete===false||f.prerequisites===false)return out("blocked","Текущий блок не завершён или не выполнены предпосылки перехода.");
      if(f.nextExists===true&&f.currentBlockComplete===true&&f.prerequisites===true&&f.nextApproved===true&&validText(f.currentBlockId)&&validText(f.nextBlockId)&&f.currentBlockId!==f.nextBlockId){
        if(readinessConflict)return out("blocked","Сведения о готовности противоречат актуальным дефектам, критическому риску или незавершённым проверкам; переход запрещён.");
        return out("actionable","Текущий блок завершён; разрешён переход к новому блоку.","advance_block",f.nextBlockId);
      }
      if(f.nextApproved===false)return out("blocked","Следующий блок не утверждён.");
    }
    if(id==="improve"){
      if(f.concreteImprovement===true&&validText(f.taskId))return out("actionable","Есть конкретное улучшение текущей версии.","improve_current",f.taskId);
      if(f.concreteImprovement===false)return out("not_needed","Полезная доработка текущей версии не установлена.");
    }
    if(id==="plan"){
      if(f.planChanged===true||f.informationMissing===true)return out("actionable","План или сведения требуют обновления.","read_status");
      if(f.planChanged===false&&f.informationMissing===false&&f.alreadyShown===true)return out("complete","Актуальные план и статус уже представлены.");
      if(f.alreadyShown===false)return out("actionable","План ещё не представлен.","read_status");
    }
    if(id==="research"){
      if(f.openQuestion===true&&validText(f.taskId)&&f.internetAvailable===false)return out("blocked","Интернет-исследование недоступно.");
      if(f.openQuestion===true&&validText(f.taskId)&&f.internetAvailable===true)return out("actionable","Есть нерешённый вопрос для сбора и анализа интернет-информации; без реализации.","research_web",f.taskId);
      if(f.openQuestion===false&&f.resultApplicable===true)return out("complete","Исследование актуально.");
      if(f.openQuestion===false)return out("not_needed","Новый вопрос не установлен.");
    }
    if(id==="errors"){
      // Both flags describe active critical work. sameIssueRunning may be true
      // even when the critical button's own invocation is not running.
      const activeCritical=!!criticalFact&&(criticalFact.running===true||criticalFact.sameIssueRunning===true);
      const activeTargets=activeCritical&&validText(criticalFact.issueId)?[criticalFact.issueId]:[];
      const ids=defectIds(f);
      if(contradictoryErrors)return out("unknown","Противоречивые сведения о дефектах; сверить их идентификаторы и результаты.");
      if(f.defects===false&&criticalOpen&&criticalFact.defectConfirmed===true)return out("unknown","Общий учёт не согласован с открытой критической ошибкой.");
      if(f.defects===true&&ids&&ids.length){
        if(activeCritical&&!activeTargets.length)return out("blocked","Критическая работа идёт, но её область неизвестна.");
        if(activeCritical)return out("running","Критическая задача уже выполняется; общий исправляющий запуск отложен во избежание пересечения.");
        return out("actionable","Есть уникальные подтверждённые дефекты для подсчёта и исправления.","count_and_fix",ids);
      }
      if(f.diagnosticNeeded===true&&activeCritical){
        if(!activeTargets.length)return out("blocked","Критическая работа идёт, но её область неизвестна.");
        return out("running","Критическая диагностика уже выполняется; общий запуск отложен.");
      }
      if(f.diagnosticNeeded===true&&validText(f.diagnosticReason))return out("actionable","Есть обоснованная необходимость диагностики и подсчёта дефектов.","diagnose_count_and_fix");
      if(f.defects===false&&f.diagnosticNeeded===false&&f.mandatoryPending===false&&f.inputsChanged===false&&f.checksApplicable===true&&validText(f.applicabilityProof)){
        if(criticalOpen||criticalScopeUnknown)return out("unknown","Критическая проблема или неопределённость не закрыта; нельзя подтверждать завершение диагностики.");
        return out("complete","Применимые испытания завершены; новых оснований для диагностики нет.");
      }
      if(f.mandatoryPending===true||f.inputsChanged===true)return out("unknown","Необходимость обязательных испытаний не равна подтверждённой ошибке; оценить основание диагностики.");
    }
    if(id==="integrate"){
      if(f.candidateExists===false)return out("not_needed","Нет кандидата на внесение.");
      if(f.alreadyIntegrated===true&&validText(f.candidateId))return out("complete","Кандидат уже внесён.");
      if(f.candidateExists===true&&f.alreadyIntegrated===false&&validText(f.candidateId)&&sha(f.headSha)&&sha(f.baseSha)&&f.headSha===snapshot.revision){
        if(f.readinessWork===true)return out("actionable","Нужна актуальная проверка готовности; слияние не разрешено этим состоянием.","check_readiness",f.candidateId);
        if(f.readinessWork===false&&f.checksApplicable===true&&validText(f.applicabilityProof)&&f.compatible===true&&f.branchProtectionSatisfied===true&&f.integrationPermission===true){
          if(readinessConflict)return out("blocked","Заявленная готовность противоречит актуальным дефектам, критическому риску или незавершённым проверкам; внесение запрещено.");
          return out("actionable","Условия подтверждены; перепроверить их непосредственно перед разрешённой интеграцией.","recheck_before_integration",f.candidateId);
        }
        if(f.readinessWork===false&&(f.checksApplicable===false||f.compatible===false||f.branchProtectionSatisfied===false||f.integrationPermission===false))return out("blocked","Условия интеграции не выполнены.");
      }
    }
    if(id==="critical"){
      if(criticalContradiction)return out("unknown","Противоречивые сведения о критической проблеме; требуется сверка.");
      if(f.issueExists===false)return out("not_needed","Конкретная критическая проблема не установлена.");
      if(criticalCleared){
        if(errorFact&&errorIds?.includes(f.issueId))return out("unknown","Проблема отмечена устранённой, но её идентификатор остаётся в списке дефектов.");
        return out("complete","Устранение конкретной критической проблемы подтверждено.");
      }
      if(f.issueExists===true&&validText(f.issueId)&&f.resolved===false&&f.targetedActionAvailable===false)return out("blocked","Целевое действие недоступно.");
      if(f.issueExists===true&&validText(f.issueId)&&f.resolved===false&&f.targetedActionAvailable===true&&(
        (f.kind==="critical_defect"&&f.defectConfirmed===true)||
        (f.kind==="critical_risk_cause"&&f.riskCauseEstablished===true&&validText(f.riskCause)))){
        if(f.sameIssueRunning===true)return out("running","Эта критическая проблема уже обрабатывается.");
        if(verified(facts.errors)&&facts.errors.running===true)return out("running","Общее исправление уже идёт; отдельный запуск отложен до сверки области.");
        if(f.sameIssueRunning!==false)return out("unknown","Не подтверждено отсутствие параллельной работы по этой проблеме.");
        return out("actionable",f.kind==="critical_defect"?"Подтверждена конкретная критическая ошибка.":"Установлена конкретная причина критического риска; это не подтверждение дефекта.","target_critical",f.issueId);
      }
    }
    return out("unknown","Недостаточно подтверждённых сведений для решения.");
  };
  return keys.map((id,i)=>get(id,names[i]));
}

export function runSelfTests(){
  const rev="a".repeat(40),reg="cab83fcd020dfbe4a96b15f8f3bd159a42f886e2",base="c".repeat(40);
  const root={project:"fixture",revision:rev,registrySha:reg};
  const fact=(extra={})=>({...root,source:"fixture:verified",verified:true,allowed:true,running:false,blocked:false,...extra});
  const next={nextExists:true,currentBlockComplete:true,prerequisites:true,nextApproved:true,currentBlockId:"B1",nextBlockId:"B2"};
  const integ={candidateExists:true,alreadyIntegrated:false,candidateId:"PR-1",headSha:rev,baseSha:base,readinessWork:false,checksApplicable:true,applicabilityProof:"fixture proof",compatible:true,branchProtectionSatisfied:true,integrationPermission:true};
  const err={defects:false,diagnosticNeeded:false,mandatoryPending:false,inputsChanged:false,checksApplicable:true,applicabilityProof:"fixture proof"};
  const crit={issueExists:true,issueId:"C-1",resolved:false,targetedActionAvailable:true,kind:"critical_defect",defectConfirmed:true,sameIssueRunning:false};
  const cases=[
    ["next",fact(next),"actionable","advance_block"],
    ["next",fact({...next,prerequisites:false}),"blocked"],
    ["next",fact({...next,currentBlockComplete:false}),"blocked"],
    ["next",fact({...next,currentBlockComplete:undefined}),"unknown"],
    ["next",fact({...next,nextApproved:false}),"blocked"],
    ["next",fact({...next,nextApproved:undefined}),"unknown"],
    ["next",fact({...next,nextBlockId:"B1"}),"unknown"],
    ["next",fact({...next,nextBlockId:""}),"unknown"],
    ["next",fact({nextExists:false}),"not_needed"],
    ["next",fact({nextExists:true}),"unknown"],
    ["next",fact({...next,allowed:false}),"blocked"],
    ["next",fact({...next,running:undefined}),"unknown"],
    ["next",fact({...next,blocked:true}),"blocked"],
    ["improve",fact({concreteImprovement:true,taskId:"UI-1"}),"actionable","improve_current"],
    ["improve",fact({concreteImprovement:true}),"unknown"],
    ["improve",fact({concreteImprovement:false}),"not_needed"],
    ["plan",fact({planChanged:true}),"actionable","read_status"],
    ["plan",fact({planChanged:false,informationMissing:false,alreadyShown:true}),"complete"],
    ["plan",fact({informationMissing:true}),"actionable","read_status"],
    ["plan",fact({alreadyShown:false}),"actionable","read_status"],
    ["research",fact({openQuestion:true,taskId:"R-1",internetAvailable:true}),"actionable","research_web"],
    ["research",fact({openQuestion:true,taskId:"R-1",internetAvailable:false}),"blocked"],
    ["research",fact({openQuestion:true,taskId:"R-1"}),"unknown"],
    ["research",fact({openQuestion:false,resultApplicable:true}),"complete"],
    ["research",fact({openQuestion:true}),"unknown"],
    ["research",fact({openQuestion:false}),"not_needed"],
    ["errors",fact(err),"complete"],
    ["errors",fact({...err,mandatoryPending:true}),"unknown"],
    ["errors",fact({...err,inputsChanged:true}),"unknown"],
    ["errors",fact({...err,defects:true,defectIds:["D1","D1","D2"]}),"actionable","count_and_fix"],
    ["errors",fact({...err,defects:true}),"unknown"],
    ["errors",fact({...err,diagnosticNeeded:true,diagnosticReason:"failed test"}),"actionable","diagnose_count_and_fix"],
    ["errors",fact({...err,diagnosticNeeded:true}),"unknown"],
    ["errors",fact({...err,applicabilityProof:""}),"unknown"],
    ["errors",fact({...err,running:true,defects:true}),"running"],
    ["errors",fact({...err,revision:base}),"unknown"],
    ["errors",fact({...err,registrySha:base}),"unknown"],
    ["errors",fact({...err,project:"other"}),"unknown"],
    ["errors",fact({...err,verified:false}),"unknown"],
    ["errors",fact({...err,source:""}),"unknown"],
    ["integrate",fact(integ),"actionable","recheck_before_integration"],
    ["integrate",fact({...integ,readinessWork:true,integrationPermission:false}),"actionable","check_readiness"],
    ["integrate",fact({...integ,integrationPermission:false}),"blocked"],
    ["integrate",fact({...integ,branchProtectionSatisfied:false}),"blocked"],
    ["integrate",fact({...integ,compatible:false}),"blocked"],
    ["integrate",fact({...integ,checksApplicable:false}),"blocked"],
    ["integrate",fact({...integ,alreadyIntegrated:true}),"complete"],
    ["integrate",fact({...integ,candidateExists:false}),"not_needed"],
    ["integrate",fact({...integ,headSha:base}),"unknown"],
    ["integrate",fact({...integ,baseSha:""}),"unknown"],
    ["integrate",fact({...integ,running:true}),"running"],
    ["critical",fact(crit),"actionable","target_critical"],
    ["critical",fact({...crit,kind:"critical_risk_cause",defectConfirmed:false,riskCauseEstablished:true,riskCause:"unknown affected scope"}),"actionable","target_critical"],
    ["critical",fact({riskLevel:"critical"}),"unknown"],
    ["critical",fact({...crit,defectConfirmed:false}),"unknown"],
    ["critical",fact({...crit,kind:"critical_risk_cause",riskCauseEstablished:false}),"unknown"],
    ["critical",fact({...crit,kind:"critical_risk_cause",riskCauseEstablished:true,riskCause:""}),"unknown"],
    ["critical",fact({...crit,issueId:""}),"unknown"],
    ["critical",fact({...crit,issueExists:false}),"unknown"],
    ["critical",fact({issueExists:false}),"not_needed"],
    ["critical",fact({...crit,resolved:true,resolutionVerified:true,resolutionProof:"CI proof"}),"complete"],
    ["critical",fact({...crit,resolved:true,resolutionVerified:false}),"unknown"],
    ["critical",fact({...crit,resolved:true,resolutionVerified:true}),"unknown"],
    ["critical",fact({...crit,targetedActionAvailable:false}),"blocked"],
    ["critical",fact({...crit,sameIssueRunning:true}),"running"],
    ["critical",fact({...crit,sameIssueRunning:undefined}),"unknown"],
    ["critical",fact({...crit,running:true}),"running"],
    ["critical",fact({...crit,revision:base}),"unknown"],
    ["critical",fact({...crit,allowed:false}),"blocked"]
  ];
  let count=0;
  const check=(condition,description)=>{if(!condition)throw Error(description);count++;};
  for(const [id,f,state,intent] of cases){
    const row=evaluate({...root,facts:{[id]:f}}).find(x=>x.id===id);
    check(row.state===state&&row.filled===(state==="actionable")&&(!intent||row.intent===intent)&&(state==="actionable"||row.intent==="none"),id+" expected "+state+" got "+JSON.stringify(row));
  }
  for(const sample of [undefined,null,{},root,{...root,revision:"bad"},{...root,registrySha:base,facts:{next:fact(next)}}]){
    const rows=evaluate(sample);
    check(rows.length===7&&rows.every(r=>!r.filled&&r.state==="unknown"&&r.intent==="none"),"fail closed");
  }
  const both=evaluate({...root,facts:{next:fact(next),errors:fact(err),critical:fact({issueExists:false})}});
  check(both[0].filled&&!both[5].filled&&!both[6].filled&&both.map(x=>x.id).join(",")==="next,improve,plan,research,integrate,errors,critical","independence/order");
  const dedup=evaluate({...root,facts:{errors:fact({...err,defects:true,defectIds:["D1","D1","D2"]})}})[5];
  check(JSON.stringify(dedup.target)==='["D1","D2"]',"deduplicate IDs");
  const shared=evaluate({...root,facts:{errors:fact({...err,defects:true,defectIds:["C-1","D2"]}),critical:fact({...crit,running:true})}});
  check(shared[5].state==="running"&&!shared[5].filled&&shared[6].state==="running","prevent duplicate general action");
  const reverse=evaluate({...root,facts:{errors:fact({...err,running:true}),critical:fact(crit)}});
  check(reverse[6].state==="running"&&!reverse[6].filled,"prevent duplicate critical action");
  const stale=evaluate({...root,facts:{next:fact(next),critical:fact({...crit,registrySha:base})}});
  check(stale[0].filled&&!stale[6].filled,"stale critical evidence independent");
  const single=evaluate({...root,facts:{critical:fact(crit)}});
  check(single[6].target==="C-1"&&single[6].intent==="target_critical"&&single.filter(x=>x.filled).length===1,"specific target only");
  // Targeted regressions for shared-evidence consistency, PR #4.
  const rows=facts=>Object.fromEntries(evaluate({...root,facts}).map(x=>[x.id,x]));
  const goodNext=fact(next),goodInteg=fact(integ),goodErr=fact(err),openCrit=fact({...crit,blockId:"B1"});
  const blockedPair=(extra,description)=>{
    const a=rows({next:goodNext,integrate:goodInteg,...extra});
    check(a.next.state==="blocked"&&!a.next.filled&&a.next.intent==="none",description+" next");
    check(a.integrate.state==="blocked"&&!a.integrate.filled&&a.integrate.intent==="none",description+" integrate");
  };
  blockedPair({critical:openCrit},"open critical defect");
  blockedPair({critical:fact({...crit,kind:"critical_risk_cause",defectConfirmed:false,riskCauseEstablished:true,riskCause:"unknown affected scope"})},"open critical risk cause");
  blockedPair({critical:fact({...crit,resolved:true,resolutionVerified:false})},"unverified critical resolution");
  blockedPair({critical:fact({...crit,resolved:true,resolutionVerified:true,resolutionProof:""})},"missing resolution evidence");
  blockedPair({critical:fact({...crit,targetedActionAvailable:false})},"unavailable critical action still blocks readiness");
  blockedPair({critical:fact({...crit,running:true})},"critical work running");
  blockedPair({critical:fact({riskLevel:"critical"})},"unresolved critical risk classification");
  blockedPair({critical:fact({...crit,issueExists:false})},"contradictory critical evidence");
  blockedPair({errors:fact({...err,defects:false,defectIds:["D1","D1","D2"]})},"contradictory defect evidence");
  blockedPair({errors:fact({...err,defects:true,defectIds:["D1"]})},"open defect");
  blockedPair({errors:fact({...err,mandatoryPending:true})},"mandatory tests pending");
  blockedPair({errors:fact({...err,inputsChanged:true})},"changed inputs");
  blockedPair({errors:fact({...err,diagnosticNeeded:true})},"diagnostic pending");
  blockedPair({errors:fact({...err,checksApplicable:false})},"inapplicable tests");
  blockedPair({errors:fact({...err,running:true})},"repair running");
  check(rows({errors:fact({...err,defectIds:["D1"]})}).errors.state==="unknown","false defect flag contradicts IDs");
  check(rows({errors:fact({...err,defectIds:[null]})}).errors.state==="unknown","malformed IDs not completion");
  check(rows({errors:fact({...err,defects:true,defectIds:[]})}).errors.state==="unknown","empty list contradicts defects");
  check(rows({errors:goodErr,critical:openCrit}).errors.state!=="complete","critical defect not hidden by general completion");
  check(rows({errors:goodErr,critical:fact({riskLevel:"critical"})}).errors.state!=="complete","unresolved risk not completion");
  const clear=fact({...crit,resolved:true,resolutionVerified:true,resolutionProof:"CI proof"});
  const cleared=rows({next:goodNext,integrate:goodInteg,errors:goodErr,critical:clear});
  check(cleared.next.filled&&cleared.integrate.filled&&cleared.errors.state==="complete"&&cleared.critical.state==="complete","verified resolution restores eligibility");
  const disagree=rows({next:goodNext,integrate:goodInteg,critical:clear,errors:fact({...err,defects:true,defectIds:["C-1"]})});
  check(disagree.critical.state==="unknown"&&!disagree.next.filled&&!disagree.integrate.filled,"resolution conflicts with active defect ID");
  const readiness=rows({integrate:fact({...integ,readinessWork:true}),critical:openCrit});
  check(readiness.integrate.intent==="check_readiness"&&readiness.integrate.target==="PR-1","read-only readiness check remains available, no integration intent");
  const other=rows({next:goodNext,integrate:goodInteg,critical:fact({...crit,project:"other"})});
  check(other.next.filled&&other.integrate.filled&&other.critical.state==="unknown","different project evidence not applied");
  const staleCritical=rows({next:goodNext,integrate:goodInteg,critical:fact({...crit,revision:base})});
  check(staleCritical.next.filled&&staleCritical.integrate.filled&&staleCritical.critical.state==="unknown","stale issue not applied to new SHA");
  const clean=rows({next:goodNext,integrate:goodInteg,errors:fact({...err,defectIds:[]}),critical:fact({issueExists:false})});
  check(clean.next.filled&&clean.integrate.filled&&clean.errors.state==="complete","consistent clean snapshot unchanged");
  check(rows({critical:fact({...crit,issueExists:false})}).critical.state==="unknown","contradiction is not no issue");
  blockedPair({critical:fact({...crit,resolved:true,resolutionVerified:true,resolutionProof:"CI proof",sameIssueRunning:true})},"inconsistent resolution and running task");
  return {passed:count,failed:0};
}

// Targeted sameIssueRunning regressions, runnable independently of the full suite.
export function runOverlapTests(){
  const rev="a".repeat(40),base="c".repeat(40),registrySha="cab83fcd020dfbe4a96b15f8f3bd159a42f886e2";
  const root={project:"fixture",revision:rev,registrySha};
  const fact=x=>({...root,verified:true,source:"overlap fixture",allowed:true,running:false,blocked:false,...x});
  const err=fact({defects:true,defectIds:["D1"],diagnosticNeeded:false,mandatoryPending:false,inputsChanged:false,checksApplicable:true,applicabilityProof:"fixture"});
  const diag=fact({defects:false,diagnosticNeeded:true,diagnosticReason:"failed test",mandatoryPending:false,inputsChanged:false,checksApplicable:true,applicabilityProof:"fixture"});
  const crit=fact({issueExists:true,issueId:"D1",resolved:false,targetedActionAvailable:true,kind:"critical_defect",defectConfirmed:true,sameIssueRunning:false});
  const risk=fact({...crit,kind:"critical_risk_cause",defectConfirmed:false,riskCauseEstablished:true,riskCause:"unknown affected scope"});
  const run=(errors,critical)=>Object.fromEntries(evaluate({...root,facts:{errors,critical}}).map(x=>[x.id,x]));
  let passed=0;
  const check=(condition,label)=>{if(!condition)throw Error(label);passed++;};
  const assertState=(o,state,label)=>check(o.state===state&&o.filled===(state==="actionable")&&(state==="actionable"||o.intent==="none"),label+" got "+JSON.stringify(o));
  // Regression and boundary coverage: two active signals, two entry paths,
  // known vs unknown critical target, duplicate vs other confirmed defect IDs.
  for(const running of [false,true])for(const sameIssueRunning of [false,true])for(const issueId of ["D1","",undefined])for(const work of [err,diag,{...err,defectIds:["D2"]},{...err,defectIds:["D1","D2"]}]){
    const active=running||sameIssueRunning;
    const c={...(work===diag?risk:crit),running,sameIssueRunning,issueId};
    const out=run(work,c).errors;
    assertState(out,active?(issueId?"running":"blocked"):"actionable","overlap matrix");
  }
  for(const altered of [{revision:base},{project:"other"},{registrySha:base},{verified:false},{source:""}]){
    assertState(run(err,{...crit,sameIssueRunning:true,...altered}).errors,"actionable","unrelated/unverified active state is not applied");
  }
  for(const c of [{...crit,sameIssueRunning:true,allowed:false},{...crit,sameIssueRunning:true,blocked:true},{...crit,sameIssueRunning:true,targetedActionAvailable:false}]){
    assertState(run(err,c).errors,"running","actual active work is not erased by critical command availability");
  }
  assertState(run({...err,running:true},crit).critical,"running","reverse direction");
  assertState(run(err,{...crit,sameIssueRunning:true}).critical,"running","critical sees own issue already running");
  const dedup=run({...err,defectIds:["D1","D1","D2"]},crit).errors;
  check(dedup.intent==="count_and_fix"&&JSON.stringify(dedup.target)==='["D1","D2"]',"normal repair and dedup unchanged");
  const normal=run(diag,risk).errors;
  check(normal.intent==="diagnose_count_and_fix"&&normal.filled,"normal diagnostic still actionable");
  const clear={...crit,resolved:true,resolutionVerified:true,resolutionProof:"CI proof"};
  const done=run({...err,defects:false,defectIds:[]},clear);
  check(done.errors.state==="complete"&&done.critical.state==="complete","completion after verified resolution unchanged");
  return {passed,failed:0};
}
