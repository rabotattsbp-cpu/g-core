/** G Smart Logic 0.2.0 — seven-action decision prototype.
 * Registry 1.30 functional contract; 1.31 final design approval.
 * Pins reviewed registry blob 9c483ce0b3d90e5d525a36ce9bcdaf2b14dd9b19.
 * A different registry revision requires review; unknown evidence fails closed.
 * Input facts MUST come from a verified project adapter, not user-provided claims.
 * verified/source are provenance assertions, NOT independently authenticated here.
 * No GitHub access, execution, merge, CI, haptic or UI side effects.
 * Intent is advice, never permission. Re-fetch live facts before execution.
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
  const scope=!!snapshot&&validText(snapshot.project)&&sha(snapshot.revision)&&sha(snapshot.registrySha)&&snapshot.registrySha==="9c483ce0b3d90e5d525a36ce9bcdaf2b14dd9b19";
  const facts=scope&&snapshot.facts&&typeof snapshot.facts==="object"?snapshot.facts:{};
  const verified=f=>scope&&f&&f.verified===true&&f.project===snapshot.project&&f.revision===snapshot.revision&&f.registrySha===snapshot.registrySha&&validText(f.source);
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
      if(f.nextExists===true&&f.currentBlockComplete===true&&f.prerequisites===true&&f.nextApproved===true&&validText(f.currentBlockId)&&validText(f.nextBlockId)&&f.currentBlockId!==f.nextBlockId)return out("actionable","Текущий блок завершён; разрешён переход к новому блоку.","advance_block",f.nextBlockId);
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
      const activeCritical=verified(facts.critical)&&facts.critical.running===true;
      const activeTargets=activeCritical&&validText(facts.critical.issueId)?[facts.critical.issueId]:[];
      const ids=Array.isArray(f.defectIds)&&f.defectIds.every(validText)?[...new Set(f.defectIds)]:null;
      if(f.defects===true&&ids&&ids.length){
        if(activeCritical&&!activeTargets.length)return out("blocked","Критическая работа идёт, но её область неизвестна.");
        if(activeCritical)return out("running","Критическая задача уже выполняется; общий исправляющий запуск отложен во избежание пересечения.");
        return out("actionable","Есть уникальные подтверждённые дефекты для подсчёта и исправления.","count_and_fix",ids);
      }
      if(f.diagnosticNeeded===true&&activeCritical)return out("running","Критическая диагностика уже выполняется; общий запуск отложен.");
      if(f.diagnosticNeeded===true&&validText(f.diagnosticReason))return out("actionable","Есть обоснованная необходимость диагностики и подсчёта дефектов.","diagnose_count_and_fix");
      if(f.defects===false&&f.diagnosticNeeded===false&&f.mandatoryPending===false&&f.inputsChanged===false&&f.checksApplicable===true&&validText(f.applicabilityProof))return out("complete","Применимые испытания завершены; новых оснований для диагностики нет.");
      if(f.mandatoryPending===true||f.inputsChanged===true)return out("unknown","Необходимость обязательных испытаний не равна подтверждённой ошибке; оценить основание диагностики.");
    }
    if(id==="integrate"){
      if(f.candidateExists===false)return out("not_needed","Нет кандидата на внесение.");
      if(f.alreadyIntegrated===true&&validText(f.candidateId))return out("complete","Кандидат уже внесён.");
      if(f.candidateExists===true&&f.alreadyIntegrated===false&&validText(f.candidateId)&&sha(f.headSha)&&sha(f.baseSha)&&f.headSha===snapshot.revision){
        if(f.readinessWork===true)return out("actionable","Нужна актуальная проверка готовности; слияние не разрешено этим состоянием.","check_readiness",f.candidateId);
        if(f.readinessWork===false&&f.checksApplicable===true&&validText(f.applicabilityProof)&&f.compatible===true&&f.branchProtectionSatisfied===true&&f.integrationPermission===true)return out("actionable","Условия подтверждены; перепроверить их непосредственно перед разрешённой интеграцией.","recheck_before_integration",f.candidateId);
        if(f.readinessWork===false&&(f.checksApplicable===false||f.compatible===false||f.branchProtectionSatisfied===false||f.integrationPermission===false))return out("blocked","Условия интеграции не выполнены.");
      }
    }
    if(id==="critical"){
      if(f.issueExists===false)return out("not_needed","Конкретная критическая проблема не установлена.");
      if(f.issueExists===true&&validText(f.issueId)&&f.resolved===true&&f.resolutionVerified===true&&validText(f.resolutionProof))return out("complete","Устранение конкретной критической проблемы подтверждено.");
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
  const rev="a".repeat(40),reg="9c483ce0b3d90e5d525a36ce9bcdaf2b14dd9b19",base="c".repeat(40);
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
    ["critical",fact({...crit,issueExists:false}),"not_needed"],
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
  return {passed:count,failed:0};
}
