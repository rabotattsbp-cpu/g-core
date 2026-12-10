/** G Smart Logic 0.1.0 — stage 01, pure decision prototype.
 * Input facts MUST come from a verified project adapter, not user-provided claims.
 * verified/source fields are provenance assertions, NOT independently authenticated
 * by this pure function. Missing or stale evidence fails closed.
 * No GitHub access, execution, merge, CI, haptic, or UI side effects.
 * Intent is advice, never permission. Re-fetch live facts before execution.
 * Scope: registry 1.29, sections 2.4–2.6. Check current registry before use.
 * Plan: 01 logic; 02 action control; 03 navigation; 04 reusable UI;
 * 05 physical haptics; 06 visual accessibility. Stages 02–06 not implemented.
 * Run: node --input-type=module -e "import {runSelfTests} from './smart-logic.mjs'; console.log(runSelfTests())"
 */
export function evaluate(snapshot) {
  const keys=["next","improve","plan","research","integrate","errors"];
  const names=["Далее","Улучшить","План","Исследовать","Внести","Ошибки"];
  const validText=v=>typeof v==="string"&&v.trim().length>0;
  const sha=v=>typeof v==="string"&&/^[a-f0-9]{40}$/i.test(v);
  const scope=!!snapshot&&validText(snapshot.project)&&sha(snapshot.revision)&&sha(snapshot.registrySha);
  const facts=scope&&snapshot.facts&&typeof snapshot.facts==="object"?snapshot.facts:{};
  const verified=f=>scope&&f&&f.verified===true&&f.project===snapshot.project&&f.revision===snapshot.revision&&f.registrySha===snapshot.registrySha&&validText(f.source);
  const result=(id,label,state,reason,intent="none")=>({id,label,state,filled:state==="actionable",reason,intent});
  const get=(id,label)=>{
    const f=facts[id];
    const out=(state,reason,intent)=>result(id,label,state,reason,intent);
    if(!verified(f))return out("unknown","Нет подтверждённых сведений для текущего проекта, SHA и реестра.");
    if(f.running===true)return out("running","Соответствующее действие уже выполняется.");
    if(f.blocked===true)return out("blocked","Есть блокер; повторный запуск не нужен.");
    if(f.allowed!==true)return out("blocked","Нет подтверждения полномочий на действие.");
    if(f.running!==false||f.blocked!==false)return out("unknown","Не подтверждены отсутствие текущего запуска и блокеров.");
    if(id==="next"){
      if(f.nextExists===false)return out("not_needed","Следующего этапа нет.");
      if(f.nextExists===true&&f.prerequisites===false)return out("blocked","Не выполнены предпосылки следующего этапа.");
      if(f.nextExists===true&&f.prerequisites===true)return out("actionable","Есть разрешённый следующий этап.","continue");
    }
    if(id==="improve"){
      if(f.concreteImprovement===true&&validText(f.taskId))return out("actionable","Есть конкретная обоснованная доработка.","improve");
      if(f.concreteImprovement===false)return out("not_needed","Полезная доработка не установлена.");
    }
    if(id==="plan"){
      if(f.planChanged===true||f.informationMissing===true)return out("actionable","План или сведения требуют обновления.","read_status");
      if(f.planChanged===false&&f.informationMissing===false&&f.alreadyShown===true)return out("complete","Актуальные план и статус уже представлены.");
      if(f.alreadyShown===false)return out("actionable","План ещё не представлен.","read_status");
    }
    if(id==="research"){
      if(f.openQuestion===true&&validText(f.taskId))return out("actionable","Есть нерешённый исследовательский вопрос.","research");
      if(f.openQuestion===false&&f.resultApplicable===true)return out("complete","Исследование актуально.");
      if(f.openQuestion===false)return out("not_needed","Новый вопрос не установлен.");
    }
    if(id==="errors"){
      if(f.defects===true||f.mandatoryPending===true||f.inputsChanged===true||f.justifiedRepeat===true)return out("actionable","Есть основание для диагностики или обязательной проверки.","audit");
      if(f.defects===false&&f.mandatoryPending===false&&f.inputsChanged===false&&f.justifiedRepeat===false&&f.checksApplicable===true&&validText(f.applicabilityProof))return out("complete","Применимые испытания завершены; новых оснований нет.");
    }
    if(id==="integrate"){
      if(f.candidateExists===false)return out("not_needed","Нет кандидата на внесение.");
      if(f.alreadyIntegrated===true)return out("complete","Кандидат уже внесён.");
      if(f.candidateExists===true&&f.alreadyIntegrated===false&&validText(f.candidateId)&&sha(f.headSha)&&sha(f.baseSha)&&f.headSha===snapshot.revision){
        if(f.readinessWork===true)return out("actionable","Нужна актуальная проверка готовности; слияние не разрешено этим состоянием.","check_readiness");
        if(f.readinessWork===false&&f.checksApplicable===true&&validText(f.applicabilityProof)&&f.compatible===true&&f.branchProtectionSatisfied===true&&f.integrationPermission===true)return out("actionable","Условия подтверждены; перепроверить их непосредственно перед разрешённой интеграцией.","recheck_before_integration");
        if(f.readinessWork===false&&(f.checksApplicable===false||f.compatible===false||f.branchProtectionSatisfied===false||f.integrationPermission===false))return out("blocked","Условия интеграции не выполнены.");
      }
    }
    return out("unknown","Недостаточно подтверждённых сведений для решения.");
  };
  return keys.map((id,i)=>get(id,names[i]));
}

export function runSelfTests(){
  const rev="a".repeat(40),reg="b".repeat(40),base="c".repeat(40);
  const root={project:"fixture",revision:rev,registrySha:reg};
  const fact=(extra={})=>({...root,source:"fixture:verified",verified:true,allowed:true,running:false,blocked:false,...extra});
  const test=(id,f,expected,intent)=>{
    const out=evaluate({...root,facts:{[id]:f}}).find(x=>x.id===id);
    if(out.state!==expected||out.filled!==(expected==="actionable")||(intent&&out.intent!==intent))throw Error(id+" expected "+expected+" got "+JSON.stringify(out));
  };
  const integ={candidateExists:true,alreadyIntegrated:false,candidateId:"PR-1",headSha:rev,baseSha:base,readinessWork:false,checksApplicable:true,applicabilityProof:"fixture proof",compatible:true,branchProtectionSatisfied:true,integrationPermission:true};
  const err={defects:false,mandatoryPending:false,inputsChanged:false,justifiedRepeat:false,checksApplicable:true,applicabilityProof:"fixture proof"};
  const cases=[
    ["next",fact({nextExists:true,prerequisites:true}),"actionable","continue"],
    ["next",fact({nextExists:true,prerequisites:false}),"blocked"],
    ["next",fact({nextExists:false}),"not_needed"],
    ["next",fact({nextExists:true}),"unknown"],
    ["improve",fact({concreteImprovement:true,taskId:"UI-1"}),"actionable","improve"],
    ["improve",fact({concreteImprovement:true}),"unknown"],
    ["improve",fact({concreteImprovement:false}),"not_needed"],
    ["plan",fact({planChanged:true}),"actionable","read_status"],
    ["plan",fact({planChanged:false,informationMissing:false,alreadyShown:true}),"complete"],
    ["plan",fact({informationMissing:true}),"actionable"],
    ["research",fact({openQuestion:true,taskId:"R-1"}),"actionable"],
    ["research",fact({openQuestion:false,resultApplicable:true}),"complete"],
    ["research",fact({openQuestion:true}),"unknown"],
    ["errors",fact(err),"complete"],
    ["errors",fact({...err,mandatoryPending:true}),"actionable","audit"],
    ["errors",fact({...err,inputsChanged:true}),"actionable"],
    ["errors",fact({...err,defects:true}),"actionable"],
    ["errors",fact({...err,justifiedRepeat:true}),"actionable"],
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
    ["next",fact({nextExists:true,prerequisites:true,allowed:false}),"blocked"],
    ["next",fact({nextExists:true,prerequisites:true,running:undefined}),"unknown"],
    ["next",fact({nextExists:true,prerequisites:true,blocked:true}),"blocked"],
  ];
  for(const [id,f,state,intent] of cases)test(id,f,state,intent);
  let count=cases.length;
  for(const sample of [undefined,null,{},root,{...root,revision:"bad"}]){
    const rows=evaluate(sample);
    if(rows.length!==6||rows.some(r=>r.filled||r.state!=="unknown"))throw Error("fail closed");count++;
  }
  const both=evaluate({...root,facts:{next:fact({nextExists:true,prerequisites:true}),errors:fact(err)}});
  if(!both[0].filled||both[5].filled||both.map(x=>x.id).join(",")!=="next,improve,plan,research,integrate,errors")throw Error("independence/order");count++;
  return {passed:count,failed:0};
}
