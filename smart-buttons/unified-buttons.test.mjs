import assert from "node:assert/strict";
import {createUnifiedButtons,royalSatinSpec} from "./unified-buttons.mjs";
class Element {
 constructor(tag,doc){this.tagName=tag;this.ownerDocument=doc;this.children=[];this.attributes={};this.style={};this.dataset={};this.listeners={};}
 setAttribute(k,v){this.attributes[k]=v;}
 append(n){n.parent=this;this.children.push(n);}
 replaceChildren(...n){this.children=[];n.forEach(x=>this.append(x));}
 addEventListener(k,f){this.listeners[k]=f;}
 remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this);}
 click(){this.listeners.click?.();}
}
const doc={createElement:t=>new Element(t,doc),createElementNS:(_,t)=>new Element(t,doc)};
const root=doc.createElement("root"),rev="a".repeat(40),registrySha="cab83fcd020dfbe4a96b15f8f3bd159a42f886e2",project="g/test";
const fact=x=>({project,revision:rev,registrySha,verified:true,source:"fixture",allowed:true,running:false,blocked:false,...x});
const snapshot={project,revision:rev,registrySha,facts:{plan:fact({planChanged:true}),improve:fact({concreteImprovement:true,taskId:"UI1"})}};
let context={verified:true,evidenceId:"e1",coordinatorState:"idle",snapshot},requests=[],statuses=[],n=0;
const panel=createUnifiedButtons({root,readContext:async()=>context,onRequest:async q=>requests.push(q),onStatus:async s=>statuses.push(s),requestId:()=>String(++n)});
let passed=0;const check=(x,msg)=>{assert.ok(x,msg);passed++;};
const grid=root.children[0],buttons=grid.children.filter(x=>x.tagName==="button"),find=id=>buttons.find(x=>x.dataset.action===id),tick=()=>new Promise(r=>setImmediate(r));
check(grid.children.length===9,"nine slots");
check(buttons.length===7,"seven buttons");
check(grid.children[6].tagName==="div"&&grid.children[8].tagName==="div","empty corners");
check(grid.children[7].dataset.action==="critical","critical center");
check(buttons.every(x=>x.dataset.state==="unknown"),"initial contour");
await panel.refresh();
for(const [id,label,top,bottom,weight,slot] of royalSatinSpec){
 const b=find(id),svg=b.children[0],defs=svg.children[0];
 check(grid.children[slot]===b&&b.attributes["aria-label"]===label,"identity");
 check(svg.attributes.viewBox==="0 0 112 48","geometry");
 check(defs.children[0].children[0].attributes["stop-color"]===top&&defs.children[0].children[1].attributes["stop-color"]===bottom,"palette");
 check(svg.children.filter(x=>x.tagName==="text").every(x=>x.attributes["font-weight"]===String(weight)&&x.attributes["font-size"]==="13"),"type");
 check(svg.children.filter(x=>x.tagName==="rect").length===(["plan","improve"].includes(id)?2:1),"adaptive fill");
}
find("plan").click();find("plan").click();await tick();
check(requests.length===1&&requests[0].intent==="read_status","duplicate click suppressed");
context={...context,snapshot:{...snapshot,facts:{...snapshot.facts,improve:fact({concreteImprovement:true,taskId:"UI2"})}}};
find("improve").click();await tick();check(requests.length===1&&statuses.at(-1).status==="refresh","changed target refresh");
find("improve").click();await tick();check(requests.length===2&&requests.at(-1).target==="UI2","explicit new press");
context={...context,coordinatorState:"running"};find("plan").click();await tick();check(requests.length===2&&statuses.at(-1).status==="blocked","busy");
context={...context,coordinatorState:"idle",evidenceId:""};find("plan").click();await tick();check(requests.length===2&&statuses.at(-1).status==="blocked","missing evidence");
panel.dispose();check(root.children.length===0,"dispose");find("plan").click();await tick();check(requests.length===2,"disposed press");
// Regression: all seven buttons must reflect coordinator availability.
const full={...snapshot,facts:{...snapshot.facts,
 next:fact({currentBlockComplete:true,prerequisites:true,nextApproved:true,nextExists:true,currentBlockId:"B1",nextBlockId:"B2"}),
 research:fact({openQuestion:true,taskId:"R1",internetAvailable:true}),
 integrate:fact({candidateExists:true,alreadyIntegrated:false,candidateId:"PR7",headSha:rev,baseSha:"b".repeat(40),readinessWork:false,checksApplicable:true,applicabilityProof:"fixture",compatible:true,branchProtectionSatisfied:true,integrationPermission:true}),
 errors:fact({defects:false,diagnosticNeeded:false,mandatoryPending:false,inputsChanged:false,checksApplicable:true,applicabilityProof:"fixture",defectIds:[]}),
 critical:fact({issueExists:false})
}};
let hold=null,release;
const regressionRoot=doc.createElement("root");
const regression=createUnifiedButtons({root:regressionRoot,readContext:async()=>context,onRequest:async q=>{requests.push(q);if(hold)await hold;},onStatus:async s=>statuses.push(s),requestId:()=>String(++n)});
const all=regressionRoot.children[0].children.filter(x=>x.tagName==="button");
const by=id=>all.find(b=>b.dataset.action===id);
const filled=b=>b.children[0].children.filter(x=>x.tagName==="rect").length===2;
const contour=b=>!filled(b)&&b.children[0].children.find(x=>x.tagName==="rect").attributes.fill==="none";
const contextFor=(state,s=full)=>({verified:true,evidenceId:"e2",coordinatorState:state,snapshot:s});
const criticalFull={...full,facts:{...full.facts,errors:fact({defects:true,defectIds:["D1"]}),critical:fact({issueExists:true,issueId:"C1",resolved:false,targetedActionAvailable:true,kind:"critical_defect",defectConfirmed:true,sameIssueRunning:false})}};
for(const snap of [full,criticalFull]){
 context=contextFor("idle",snap);await regression.refresh();
 const expected=snap===full?["next","improve","plan","research","integrate"]:["improve","plan","research","errors","critical"];
 for(const b of all)check(filled(b)===expected.includes(b.dataset.action),"idle action "+b.dataset.action);
 for(const state of ["running","uncertain",undefined,"offline"]){
  context=contextFor(state,snap);await regression.refresh();
  for(const b of all)check(contour(b),"blocked contour "+state+" "+b.dataset.action);
  const old=requests.length;
  for(const b of all){b.click();await tick();}
  check(requests.length===old,"no dispatch "+state);
 }
}
context=contextFor("idle");await regression.refresh();
const before=requests.length;hold=new Promise(r=>release=r);
by("plan").click();await tick();
check(all.every(contour),"pending local dispatch contour");
by("improve").click();await tick();check(requests.length===before+1,"pending local dispatch suppressed");
release();hold=null;await tick();check(filled(by("plan")),"fresh state restored after dispatch");
context=contextFor("idle",{...full,facts:{...full.facts,critical:undefined}});
await regression.refresh();check(contour(by("next"))&&contour(by("integrate")),"missing critical clearance contour");
const beforeBlocked=requests.length;by("next").click();await tick();by("integrate").click();await tick();check(requests.length===beforeBlocked,"missing clearance never dispatches");
context=contextFor("idle",{...full,facts:{...full.facts,improve:fact({concreteImprovement:true,taskId:"UI1",running:true})}});
await regression.refresh();check(all.every(contour),"per-action running also masks global panel");
regression.dispose();

console.log("unified-buttons",{passed,failed:0});
