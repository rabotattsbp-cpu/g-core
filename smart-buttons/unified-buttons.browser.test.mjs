import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile,mkdir} from "node:fs/promises";
import {chromium,webkit} from "playwright";
const modules=new Set(["unified-buttons.mjs","smart-navigation.mjs","button-press.mjs","smart-logic.mjs"]);
const html=`<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:8px;font-family:Arial,sans-serif;color:#222;background:#fff} @media(prefers-color-scheme:dark){body{color:#eee;background:#191919}} #root{max-width:560px;margin:auto}</style><div id="root"></div><script type="module">
import {createUnifiedButtons} from "/unified-buttons.mjs";
const project="g/test",revision="a".repeat(40),registrySha="ebc0d2783b9ef122b16308b26543e5d1c45a1880";
const fact=x=>({project,revision,registrySha,verified:true,source:"browser fixture",allowed:true,running:false,blocked:false,...x});
const snapshot={project,revision,registrySha,facts:{
 next:fact({currentBlockComplete:true,prerequisites:true,nextApproved:true,nextExists:true,currentBlockId:"B1",nextBlockId:"B2"}),
 improve:fact({concreteImprovement:true,taskId:"UI1"}),plan:fact({planChanged:true}),research:fact({openQuestion:true,taskId:"R1",internetAvailable:true}),
 integrate:fact({candidateExists:true,alreadyIntegrated:false,candidateId:"PR7",headSha:revision,baseSha:"b".repeat(40),readinessWork:false,checksApplicable:true,applicabilityProof:"fixture",compatible:true,branchProtectionSatisfied:true,integrationPermission:true}),
 errors:fact({defects:false,diagnosticNeeded:false,mandatoryPending:false,inputsChanged:false,checksApplicable:true,applicabilityProof:"fixture",defectIds:[]}),critical:fact({issueExists:false})
}};
window.fixture={context:{verified:true,evidenceId:"e1",coordinatorState:"idle",snapshot},requests:[],statuses:[],hold:null,release:null,ready:false};
const f=window.fixture;
f.panel=createUnifiedButtons({root:document.getElementById("root"),readContext:async()=>f.context,onRequest:async q=>{f.requests.push(q);if(f.hold)await f.hold},onStatus:async s=>f.statuses.push(s),requestId:()=>crypto.randomUUID()});
f.set=async(state,critical=false)=>{
 f.context={...f.context,coordinatorState:state,snapshot:critical?{...snapshot,facts:{...snapshot.facts,errors:fact({defects:true,defectIds:["D1"]}),critical:fact({issueExists:true,issueId:"C1",resolved:false,targetedActionAvailable:true,kind:"critical_defect",defectConfirmed:true,sameIssueRunning:false})}}:snapshot};
 await f.panel.refresh();
};
await f.panel.refresh();f.ready=true;
</script></html>`;
const server=createServer(async(req,res)=>{
 try{const p=req.url.slice(1);if(p===""){res.setHeader("Content-Type","text/html; charset=utf-8");res.end(html);}
 else if(modules.has(p)){res.setHeader("Content-Type","text/javascript; charset=utf-8");res.end(await readFile(new URL(p,import.meta.url)));}
 else{res.statusCode=404;res.end();}}
 catch(e){res.statusCode=500;res.end(String(e));}
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const url="http://127.0.0.1:"+server.address().port+"/";
let total=0;
const capture=process.env.G_CAPTURE_DIR;
if(capture)await mkdir(capture,{recursive:true});
try{
 for(const [name,engine] of [["Chromium",chromium],["WebKit",webkit]]){
  const browser=await engine.launch({headless:true});
  let passed=0;
  try{
   for(const [width,height,touch,theme] of [[393,852,true,"light"],[852,393,true,"dark"],[1024,768,false,"light"]]){
    const context=await browser.newContext({viewport:{width,height},hasTouch:touch,isMobile:touch,colorScheme:theme});
    const page=await context.newPage();const errors=[];page.on("pageerror",e=>errors.push(String(e)));
    const check=(v,m)=>{assert.ok(v,name+" "+width+" "+m);passed++;};
    await page.goto(url);await page.waitForFunction(()=>window.fixture?.ready===true);
    const buttons=page.locator("#root button");
    if(capture){
      await page.evaluate(()=>fixture.set("idle"));
      await page.locator("#root").screenshot({path:`${capture}/${name}-${width}-${theme}-active.png`});
      await page.evaluate(()=>fixture.set("running"));
      await page.locator("#root").screenshot({path:`${capture}/${name}-${width}-${theme}-blocked.png`});
      await page.evaluate(()=>fixture.set("idle"));
    }
    check(await buttons.count()===7,"seven buttons");
    const geometry=await buttons.evaluateAll(bs=>bs.map(b=>{const r=b.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,svg:b.querySelector("svg").getAttribute("viewBox")}}));
    check(geometry.every(x=>x.w>0&&x.h>0&&Math.abs(x.w-geometry[0].w)<1&&x.svg==="0 0 112 48"),"equal geometry");
    check(Math.abs(geometry[6].x-geometry[1].x)<1&&geometry[6].y>geometry[4].y,"critical center");
    check(geometry.every(x=>x.x>=0&&x.x+x.w<=width+1),"no horizontal overflow");
    const fill=()=>buttons.evaluateAll(bs=>bs.map(b=>({id:b.dataset.action,filled:b.querySelectorAll("svg>rect").length===2,contour:b.querySelector("svg>rect")?.getAttribute("fill")==="none"})));
    for(const critical of [false,true]){
     await page.evaluate(c=>fixture.set("idle",c),critical);
     const expected=critical?["improve","plan","research","errors","critical"]:["next","improve","plan","research","integrate"];
     for(const b of await fill())check(b.filled===expected.includes(b.id),"idle "+b.id);
     for(const state of ["running","uncertain",null,"offline"]){
      await page.evaluate(([s,c])=>fixture.set(s,c),[state,critical]);
      for(const b of await fill())check(!b.filled&&b.contour,"blocked "+state+" "+b.id);
      for(const b of await buttons.all()){
       const n=await page.evaluate(()=>fixture.statuses.length);
       if(touch)await b.tap();else await b.click();
       await page.waitForFunction(n=>fixture.statuses.length>n,n);
      }
      check(await page.evaluate(()=>fixture.requests.length===0),"blocked taps never dispatch");
     }
    }
    await page.evaluate(()=>fixture.set("idle"));
    await page.evaluate(()=>{fixture.hold=new Promise(r=>fixture.release=r)});
    const plan=page.locator('[data-action="plan"]');
    if(touch)await plan.tap();else await plan.click();
    await page.waitForFunction(()=>fixture.requests.length===1);
    check((await fill()).every(x=>x.contour),"in-flight contour");
    if(touch)await plan.tap();else await plan.click();
    check(await page.evaluate(()=>fixture.requests.length===1),"duplicate suppressed");
    await page.evaluate(()=>{fixture.release();fixture.hold=null});
    await page.waitForFunction(()=>document.querySelector('[data-action="plan"]').dataset.state==="actionable");
    check((await fill()).find(x=>x.id==="plan").filled,"restored after fresh read");
    check(errors.length===0,"no browser exceptions");
    await context.close();
   }
   console.log("browser",name,{passed,failed:0,version:browser.version()});total+=passed;
  }finally{await browser.close();}
 }
 console.log("browser-total",{passed:total,failed:0});
}finally{await new Promise(r=>server.close(r));}
