import { fork } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { openDurableStore, createDurableActionControl } from "./durable-control.mjs";
const rev="a".repeat(40), registrySha="9c483ce0b3d90e5d525a36ce9bcdaf2b14dd9b19";
function request(project,requestId,extra={}){
  return {project,requestId,revision:rev,registrySha,action:"improve",intent:"improve_current",target:"task-1",...extra};
}
function adapter(onExecute){
  return {
    readContext:async project=>({verified:true,evidenceId:"e1",snapshot:{project,revision:rev,registrySha,facts:{improve:{project,revision:rev,registrySha,verified:true,source:"fixture",allowed:true,running:false,blocked:false,concreteImprovement:true,taskId:"task-1"}}}}),
    authorize:async guard=>({...guard,allowed:true}),
    execute:async guard=>{
      await onExecute();
      return {...guard,status:"completed",verified:true,receiptId:"effect-1",mutated:true};
    }
  };
}
if(process.argv[2]==="worker"){
  const [path,mode,raw]=process.argv.slice(3);
  const control=createDurableActionControl(adapter(async()=>{
    process.send({kind:"entered"});
    if(mode==="hold")await once(process,"message");
    if(mode==="unknown")throw Error("simulated lost response");
  }),{path});
  const result=await control.submit(JSON.parse(raw));
  control.close();
  process.send({kind:"result",result},()=>process.disconnect());
}else{
  const dir=mkdtempSync(join(tmpdir(),"g-action-")),path=join(dir,"coordinator.sqlite");
  let passed=0, spawned=0;
  const children=new Set();
  const check=(condition,label)=>{if(!condition)throw Error(label);passed++;};
  function worker(q,mode="normal"){
    const child=fork(fileURLToPath(import.meta.url),["worker",path,mode,JSON.stringify(q)],{stdio:["ignore","ignore","inherit","ipc"]});
    spawned++;children.add(child);
    let resolveEntered,resolveResult,rejectResult;
    const entered=new Promise(r=>resolveEntered=r);
    const result=new Promise((r,j)=>{resolveResult=r;rejectResult=j;});result.catch(()=>{});
    const exited=new Promise(r=>child.once("exit",(code,signal)=>{children.delete(child);if(code!==0)rejectResult(Error("worker exit "+code+" "+signal));r({code,signal});}));
    child.once("error",rejectResult);
    child.on("message",m=>{if(m.kind==="entered")resolveEntered();if(m.kind==="result")resolveResult(m.result);});
    return {child,entered,result,exited};
  }
  async function single(q,mode){
    const w=worker(q,mode);const r=await w.result;const exit=await w.exited;check(exit.code===0,"child exited cleanly");return r;
  }
  try{
    openDurableStore(path,{initialize:true}).close();
    const held=worker(request("g/shared","first"),"hold");
    await held.entered;
    const competitors=Array.from({length:12},(_,i)=>worker(request("g/shared","burst-"+i)));
    const replies=await Promise.all(competitors.map(w=>w.result));
    check(replies.every(x=>x.status==="busy"),"12 separate processes blocked");
    await Promise.all(competitors.map(w=>w.exited));
    check((await single(request("g/shared","first"))).status==="running","same ID active after reopening");
    check((await single(request("g/shared","other-sha",{revision:"b".repeat(40)}))).status==="busy","lock spans SHA");
    check((await single(request("g/independent","first"))).status==="completed","other project can proceed");
    held.child.send("release");check((await held.result).status==="completed","owner completes");await held.exited;
    check((await single(request("g/shared","first"))).status==="duplicate","completed request persists");
    check((await single(request("g/shared","new-id"))).reason==="command_already_completed","completed command persists across processes");
    check((await single(request("g/shared","first",{target:"other"}))).reason==="request_id_conflict","request ID conflict persists");
    const race=Array.from({length:12},(_,i)=>worker(request("g/race","race-"+i)));
    const results=await Promise.all(race.map(w=>w.result));await Promise.all(race.map(w=>w.exited));
    check(results.filter(r=>r.status==="completed").length===1,"simultaneous cold race: exactly one completion");
    check(results.filter(r=>["busy","duplicate"].includes(r.status)).length===11,"all remaining race requests suppressed");
    const killed=worker(request("g/crash","crash"),"hold");await killed.entered;
    killed.child.kill("SIGKILL");const death=await killed.exited;check(death.signal==="SIGKILL","real process crash");
    check((await single(request("g/crash","retry"))).status==="busy","crashed owner lock persists");
    check((await single(request("g/crash","crash"))).status==="running","crashed request persists");
    check((await single(request("g/unknown","first"),"unknown")).status==="uncertain","unknown outcome");
    check((await single(request("g/unknown","retry"))).reason==="uncertain_previous_effect","quarantine persists");
    const store=openDurableStore(path);
    const reservation=store.reserve({project:"g/owner",id:"owner-1",fingerprint:"a",command:"cmd-owner",readOnly:false,maxRecords:4096});
    let rejected=false;try{store.finish({project:"g/owner",id:"owner-1",token:"wrong",status:"completed",reason:"forged"});}catch{rejected=true;}
    check(rejected,"wrong owner cannot release");
    check(store.reserve({project:"g/owner",id:"owner-2",fingerprint:"b",command:"cmd-owner-2",readOnly:false,maxRecords:4096}).status==="busy","wrong owner cannot unblock");
    store.finish({project:"g/owner",id:"owner-1",token:reservation.token,status:"rejected",reason:"test"});store.close();
    let missing=false;try{openDurableStore(join(dir,"missing.sqlite"));}catch{missing=true;}
    check(missing,"lost journal not silently recreated");
    const corrupt=join(dir,"not-a-db");mkdirSync(corrupt);
    let invalid=false;try{openDurableStore(corrupt);}catch{invalid=true;}check(invalid,"unavailable store fails closed");
    const broken=createDurableActionControl(adapter(async()=>{throw Error("must not execute")}),{path});broken.close();
    check((await broken.submit(request("g/closed","one"))).reason==="durable_store_unavailable","closed store blocks execution");
    console.log("durable-control",{passed,failed:0,spawnedProcesses:spawned,contenders:24});
  }finally{
    await Promise.all([...children].map(async child=>{const done=once(child,"exit");child.kill("SIGKILL");await done;}));
    rmSync(dir,{recursive:true,force:true});
  }
}
