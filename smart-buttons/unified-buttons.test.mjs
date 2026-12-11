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
console.log("unified-buttons",{passed,failed:0});
