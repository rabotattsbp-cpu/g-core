/** G Action Control 0.2.0, stage 02. Registry 1.33.
 * Execution guard with optional durable store. Default memory mode is test/local only.
 * All production callers must use one trusted coordinator and its shared store.
 * No live GitHub/ChatGPT adapter, remote CAS, or automatic uncertain-effect recovery.
 * No auto-merge here.
 * Adapter contract: readContext(project) -> verified snapshot + evidenceId;
 * authorize(guard) -> explicit scope-bound approval; execute(guard) -> verified
 * scope-bound receipt after atomic validation at effect destination.
 * Read-only handlers must never mutate the project. No secrets in guard IDs.
 */
import { evaluate } from "./smart-logic.mjs";

export function createActionControl(adapter,{maxRecords=4096,store=null}={}){
  // One shared instance per process. Locks are project-wide, including across SHA
  // changes. No time-based lock expiry, automatic retry, or destructive recovery.
  // The trusted adapter MUST enforce the same guard atomically at the destination.
  if(!adapter||!["readContext","authorize","execute"].every(k=>typeof adapter[k]==="function")||!Number.isSafeInteger(maxRecords)||maxRecords<1||maxRecords>100000)throw TypeError("Invalid trusted adapter or capacity");
  const registry="ebc0d2783b9ef122b16308b26543e5d1c45a1880";
  const intents={next:["advance_block"],improve:["improve_current"],plan:["read_status"],research:["research_web"],integrate:["check_readiness","recheck_before_integration"],errors:["count_and_fix","diagnose_count_and_fix"],critical:["target_critical"]};
  const text=v=>typeof v==="string"&&v.length>0&&v.length<=256&&v.trim()===v;
  const sha=v=>typeof v==="string"&&/^[0-9a-f]{40}$/.test(v);
  const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
  const normalizeTarget=v=>v===null?null:text(v)?v:Array.isArray(v)&&v.length>0&&v.length<=1000&&v.every(text)?Object.freeze([...new Set(v)].sort()):undefined;
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const readonly=new Set(["read_status","research_web","check_readiness"]);
  if(store!==null&&(!store||typeof store.reserve!=="function"||typeof store.finish!=="function"))throw TypeError("Invalid durable store");
  const locks=new Set(),records=new Map(),completed=new Set(),quarantined=new Set();
  const reply=(status,reason,extra={})=>Object.freeze({status,reason,...extra});
  function normalize(q){
    if(!q||!text(q.project)||!/^[a-z0-9][a-z0-9._/-]{0,255}$/.test(q.project)||!text(q.requestId)||!sha(q.revision)||q.registrySha!==registry||!text(q.action)||!own(intents,q.action)||!intents[q.action].includes(q.intent))return null;
    const target=normalizeTarget(q.target);
    if(target===undefined)return null;
    if(q.intent==="count_and_fix"? !Array.isArray(target):["read_status","diagnose_count_and_fix"].includes(q.intent)?target!==null:!text(target))return null;
    if(q.action==="integrate"?!sha(q.baseSha):q.baseSha!==undefined&&q.baseSha!==null)return null;
    return Object.freeze({project:q.project,requestId:q.requestId,revision:q.revision,registrySha:registry,action:q.action,intent:q.intent,target,baseSha:q.action==="integrate"?q.baseSha:null});
  }
  function inspect(ctx,q){
    if(!ctx||!text(ctx.evidenceId)||ctx.verified!==true||!ctx.snapshot||ctx.snapshot.project!==q.project||ctx.snapshot.revision!==q.revision||ctx.snapshot.registrySha!==registry)return "stale_or_unverified";
    const s=ctx.snapshot,f=s.facts||{};
    const verified=x=>!!x&&x.verified===true&&x.project===q.project&&x.revision===q.revision&&x.registrySha===registry&&text(x.source);
    const row=evaluate(s).find(x=>x.id===q.action);
    if(!row||row.state!=="actionable"||row.filled!==true||row.intent!==q.intent||!same(normalizeTarget(row.target),q.target))return "not_actionable_or_changed";
    if(q.action==="integrate"&&(!verified(f.integrate)||f.integrate.headSha!==q.revision||f.integrate.baseSha!==q.baseSha))return "candidate_changed";
    // The pure decision module trusts readiness assertions. At the execution
    // boundary additionally require explicit, current, consistent clearance
    // of both defect and critical-risk evidence for new blocks or integration.
    if(q.intent==="advance_block"||q.intent==="recheck_before_integration"){
      const e=f.errors,c=f.critical;
      if(!verified(e)||e.defects!==false||e.diagnosticNeeded!==false||e.mandatoryPending!==false||e.inputsChanged!==false||e.checksApplicable!==true||!text(e.applicabilityProof)||e.running!==false||e.blocked!==false||(e.defectIds!==undefined&&(!Array.isArray(e.defectIds)||e.defectIds.length!==0)))return "missing_defect_clearance";
      if(!verified(c)||c.running!==false||c.blocked!==false||c.sameIssueRunning===true)return "missing_critical_clearance";
      const none=c.issueExists===false&&c.defectConfirmed!==true&&c.riskCauseEstablished!==true&&c.riskLevel!=="critical"&&!text(c.issueId);
      const resolved=c.issueExists===true&&text(c.issueId)&&c.resolved===true&&c.resolutionVerified===true&&text(c.resolutionProof)&&c.sameIssueRunning===false&&c.riskLevel!=="critical";
      if(!none&&!resolved)return "missing_critical_clearance";
    }
    return null;
  }
  async function submit(raw){
    const q=normalize(raw);
    if(!q)return reply("rejected","invalid_request");
    const id=JSON.stringify([q.project,q.requestId]);
    const fingerprint=JSON.stringify(q);
    const command=JSON.stringify([q.project,q.revision,q.registrySha,q.action,q.intent,q.target,q.baseSha]);
    let ticket=null;
    if(store){
      try{
        const reservation=store.reserve({project:q.project,id,fingerprint,command,readOnly:readonly.has(q.intent),maxRecords});
        if(!reservation.token)return reply(reservation.status,reservation.reason,reservation.previousStatus?{previousStatus:reservation.previousStatus}:{});
        ticket=reservation.token;
      }catch{return reply("blocked","durable_store_unavailable");}
    }
    const previous=records.get(id);
    if(!store&&previous){
      if(previous.fingerprint!==fingerprint)return reply("rejected","request_id_conflict");
      return reply(previous.result.status==="running"?"running":"duplicate","request_already_recorded",{previousStatus:previous.result.status});
    }
    if(!store&&quarantined.has(q.project))return reply("blocked","uncertain_previous_effect");
    if(!store&&locks.has(q.project))return reply("busy","project_action_running");
    if(!store&&!readonly.has(q.intent)&&completed.has(command))return reply("duplicate","command_already_completed");
    if(!store&&records.size>=maxRecords)return reply("blocked","record_capacity_reached");
    // All reservations happen synchronously before the first await.
    const entry={fingerprint,result:reply("running","reserved")};
    if(!store){locks.add(q.project);records.set(id,entry);}
    let invoked=false;
    const finish=(status,reason)=>{
      if(store){
        try{store.finish({project:q.project,id,token:ticket,status,reason});}
        catch{return reply("uncertain","durable_finalization_unverified");}
      }
      entry.result=reply(status,reason);return entry.result;
    };
    try{
      const initial=await adapter.readContext(q.project);
      const first=inspect(initial,q);
      if(first)return finish("rejected",first);
      const evidenceId=initial.evidenceId;
      const guard=Object.freeze({...q,evidenceId,readOnly:readonly.has(q.intent)});
      const approval=await adapter.authorize(guard);
      if(!approval||approval.allowed!==true||approval.requestId!==q.requestId||approval.evidenceId!==evidenceId||approval.project!==q.project||approval.revision!==q.revision||approval.registrySha!==q.registrySha||approval.action!==q.action||approval.intent!==q.intent||approval.baseSha!==q.baseSha||!same(normalizeTarget(approval.target),q.target))return finish("rejected","authorization_not_confirmed");
      const latest=await adapter.readContext(q.project);
      const last=inspect(latest,q);
      if(last||latest.evidenceId!==evidenceId)return finish("rejected",last||"evidence_changed");
      // A receipt confirms an effect only after the trusted executor's own
      // guarded compare-and-set. A button or approval is never a merge itself.
      invoked=true;
      const receipt=await adapter.execute(guard);
      const bound=receipt&&receipt.project===q.project&&receipt.requestId===q.requestId&&receipt.evidenceId===evidenceId&&receipt.revision===q.revision&&receipt.registrySha===q.registrySha&&receipt.action===q.action&&receipt.intent===q.intent&&receipt.baseSha===q.baseSha&&same(normalizeTarget(receipt.target),q.target);
      if(bound&&receipt.status==="not_applied"&&receipt.verified===true)return finish("rejected","executor_declined_without_effect");
      if(!bound||receipt.status!=="completed"||receipt.verified!==true||!text(receipt.receiptId)||(guard.readOnly&&receipt.mutated!==false)||(!guard.readOnly&&receipt.mutated!==true)){
        if(!store)quarantined.add(q.project);return finish("uncertain","effect_not_verified");
      }
      if(!store&&!guard.readOnly)completed.add(command);
      return finish("completed","effect_verified");
    }catch{
      if(invoked){if(!store)quarantined.add(q.project);return finish("uncertain","executor_outcome_unknown");}
      return finish("rejected","preflight_failed");
    }finally{if(!store)locks.delete(q.project);}
  }
  return Object.freeze({submit});
}

export async function runActionControlTests(){
  const rev="a".repeat(40),base="c".repeat(40),reg="ebc0d2783b9ef122b16308b26543e5d1c45a1880";
  let passed=0;
  const check=(v,n)=>{if(!v)throw Error(n);passed++};
  const project="g/test";
  const q=(over={})=>({project,requestId:"req-1",revision:rev,registrySha:reg,action:"improve",intent:"improve_current",target:"task-1",...over});
  const context=(p=project,over={})=>{
    const f=x=>({project:p,revision:rev,registrySha:reg,verified:true,source:"test",allowed:true,running:false,blocked:false,...x});
    return {verified:true,evidenceId:"e1",snapshot:{project:p,revision:rev,registrySha:reg,facts:{
      improve:f({concreteImprovement:true,taskId:"task-1"}),
      next:f({nextExists:true,currentBlockComplete:true,prerequisites:true,nextApproved:true,currentBlockId:"B1",nextBlockId:"B2"}),
      plan:f({planChanged:true}),research:f({openQuestion:true,taskId:"R1",internetAvailable:true}),
      integrate:f({candidateExists:true,alreadyIntegrated:false,candidateId:"PR1",headSha:rev,baseSha:base,readinessWork:false,checksApplicable:true,applicabilityProof:"proof",compatible:true,branchProtectionSatisfied:true,integrationPermission:true}),
      errors:f({defects:false,diagnosticNeeded:false,mandatoryPending:false,inputsChanged:false,checksApplicable:true,applicabilityProof:"proof",defectIds:[]}),
      critical:f({issueExists:false}),...over
    }}};
  };
  const make=(opts={},cap=4096)=>{
    let reads=0,execs=0,auths=0;
    const adapter={readContext:async p=>{reads++;return opts.read?opts.read(p,reads):context(p);},authorize:async g=>{auths++;return opts.auth?opts.auth(g):{...g,allowed:true};},execute:async g=>{execs++;return opts.exec?opts.exec(g):{...g,status:"completed",verified:true,receiptId:"ok",mutated:!g.readOnly};}};
    return {control:createActionControl(adapter,{maxRecords:cap}),counts:()=>({reads,execs,auths})};
  };
  const one=async(raw,status,reason,opts={})=>{const x=make(opts);const r=await x.control.submit(raw);check(r.status===status&&(!reason||r.reason===reason),"expected "+status+"/"+reason+" got "+JSON.stringify(r));return x;};
  await one(q(),"completed","effect_verified");
  const malformed=[null,{},q({project:"G/Test"}),q({revision:"bad"}),q({registrySha:base}),q({action:"constructor"}),q({intent:"target_critical"}),q({target:null}),q({target:["task-1"]}),q({requestId:""}),q({baseSha:base})];
  for(const item of malformed){const x=await one(item,"rejected","invalid_request");check(x.counts().reads===0&&x.counts().execs===0,"invalid input has no external effects");}
  await one(q({target:"other"}),"rejected","not_actionable_or_changed");
  await one(q(),"rejected","stale_or_unverified",{read:()=>({...context(),verified:false})});
  await one(q(),"rejected","stale_or_unverified",{read:()=>({...context(),snapshot:{...context().snapshot,revision:base}})});
  await one(q(),"rejected","evidence_changed",{read:(p,n)=>({...context(p),evidenceId:"e"+n})});
  await one(q(),"rejected","authorization_not_confirmed",{auth:g=>({...g,allowed:false})});
  for(const k of ["project","requestId","revision","registrySha","action","intent","target","baseSha","evidenceId"]){const x=await one(q(),"rejected","authorization_not_confirmed",{auth:g=>({...g,allowed:true,[k]:"wrong"})});check(x.counts().execs===0,"authorization binding "+k);}
  await one(q(),"rejected","preflight_failed",{read:()=>{throw Error("offline")}});
  const replay=make();check((await replay.control.submit(q())).status==="completed","first request");check((await replay.control.submit(q())).status==="duplicate","same ID replay");check((await replay.control.submit(q({target:"other"}))).reason==="request_id_conflict","same ID different request");check((await replay.control.submit(q({requestId:"req-2"}))).reason==="command_already_completed","same mutation new ID");check(replay.counts().execs===1,"exactly one invocation");
  let release,entered;
  const gate=new Promise(r=>release=r),start=new Promise(r=>entered=r);
  const concurrent=make({exec:async g=>{entered();await gate;return {...g,status:"completed",verified:true,receiptId:"ok",mutated:true};}});
  const first=concurrent.control.submit(q());await start;
  const batch=await Promise.all(Array.from({length:500},(_,i)=>concurrent.control.submit(q({requestId:"burst-"+i}))));
  check(batch.every(r=>r.status==="busy"),"500 overlapping requests blocked");
  check((await concurrent.control.submit(q())).status==="running","in-flight replay");
  check((await concurrent.control.submit(q({requestId:"other-sha",revision:base}))).status==="busy","lock survives revision change");
  check((await concurrent.control.submit(q({requestId:"other-action",action:"plan",intent:"read_status",target:null}))).status==="busy","lock spans action types");
  release();check((await first).status==="completed"&&concurrent.counts().execs===1,"one effect in burst");
  const separate=make();const parallel=await Promise.all([separate.control.submit(q()),separate.control.submit(q({project:"g/other"}))]);check(parallel.every(x=>x.status==="completed")&&separate.counts().execs===2,"separate project independence");
  const uncertain=make({exec:()=>{throw Error("network lost after send")}});check((await uncertain.control.submit(q())).status==="uncertain","uncertain effect");check((await uncertain.control.submit(q({requestId:"retry"}))).reason==="uncertain_previous_effect","no blind retry");check(uncertain.counts().execs===1,"no duplicate effect after failure");
  const invalidReceipt=make({exec:g=>({...g,status:"completed",verified:true,receiptId:"ok",mutated:true,target:"wrong"})});check((await invalidReceipt.control.submit(q())).status==="uncertain","mismatched receipt");
  const decline=make({exec:g=>({...g,status:"not_applied",verified:true})});check((await decline.control.submit(q())).reason==="executor_declined_without_effect","verified no effect");
  const plan=q({action:"plan",intent:"read_status",target:null});const ro=make();check((await ro.control.submit(plan)).status==="completed","plan read only");check((await ro.control.submit({...plan,requestId:"req-2"})).status==="completed","new read-only request possible");
  await one(plan,"uncertain","effect_not_verified",{exec:g=>({...g,status:"completed",verified:true,receiptId:"ok",mutated:true})});
  const research=q({action:"research",intent:"research_web",target:"R1"});await one(research,"completed","effect_verified");
  const advance=q({action:"next",intent:"advance_block",target:"B2"});await one(advance,"completed","effect_verified");
  await one(advance,"rejected","missing_defect_clearance",{read:p=>context(p,{errors:undefined})});
  await one(advance,"rejected","missing_critical_clearance",{read:p=>context(p,{critical:undefined})});
  await one(advance,"rejected","missing_critical_clearance",{read:p=>{const c=context(p);c.snapshot.facts.critical.riskLevel="critical";return c;}});
  const merge=q({action:"integrate",intent:"recheck_before_integration",target:"PR1",baseSha:base});await one(merge,"completed","effect_verified");
  await one({...merge,baseSha:rev},"rejected","candidate_changed");
  await one(merge,"rejected","missing_critical_clearance",{read:p=>context(p,{critical:undefined})});
  const ready=q({action:"integrate",intent:"check_readiness",target:"PR1",baseSha:base});
  await one(ready,"completed","effect_verified",{read:p=>{const c=context(p);c.snapshot.facts.integrate.readinessWork=true;return c;}});
  const errors=q({action:"errors",intent:"count_and_fix",target:["D2","D1","D1"]});
  await one(errors,"completed","effect_verified",{read:p=>{const c=context(p);Object.assign(c.snapshot.facts.errors,{defects:true,defectIds:["D1","D2"]});return c;}});
  await one(errors,"rejected","not_actionable_or_changed",{read:p=>{const c=context(p);Object.assign(c.snapshot.facts.errors,{defects:true,defectIds:["D1","D2"]});Object.assign(c.snapshot.facts.critical,{issueExists:true,issueId:"D1",sameIssueRunning:true,resolved:false,defectConfirmed:true});return c;}});
  const bounded=make({},1);check((await bounded.control.submit(q())).status==="completed","capacity initial");check((await bounded.control.submit(q({project:"g/other"}))).reason==="record_capacity_reached","no unsafe eviction");
  return {passed,failed:0,stressRequests:500};
}
