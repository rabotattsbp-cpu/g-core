/** G Unified Buttons 0.1.0 — Royal Satin exact visual specification.
 * Host supplies authenticated current context and handles explicit press.
 * This module does not execute commands, install itself in ChatGPT, or
 * simulate physical haptics. No external dependencies.
 */
import { navigate } from "./smart-navigation.mjs";
import { prepareButtonPress } from "./button-press.mjs";
const spec=Object.freeze([
 ["next","Далее","#127D59","#086247",600,0],
 ["improve","Улучшить","#B78938","#947027",600,1],
 ["plan","План","#234EB0","#1A3C87",600,2],
 ["research","Исследовать","#89547F","#6A3C61",600,3],
 ["integrate","Внести","#4E5B70","#364154",600,4],
 ["errors","Ошибки","#A33248","#7E2035",700,5],
 ["critical","Критические ошибки","#7A1B24","#4B111A",700,7]
].map(Object.freeze));
let serial=0;
function svg(doc,s,filled,prefix){
 const [id,label,top,bottom,weight]=s;
 const ns="http://www.w3.org/2000/svg";
 const el=(name,attrs,parent)=>{const n=doc.createElementNS(ns,name);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));if(parent)parent.append(n);return n};
 const root=el("svg",{viewBox:"0 0 112 48",width:"100%","aria-hidden":"true",focusable:"false"});
 const defs=el("defs",{},root);
 const gradient=el("linearGradient",{id:prefix+"-fill",x1:0,y1:0,x2:0,y2:1},defs);
 el("stop",{offset:"0%","stop-color":top},gradient);el("stop",{offset:"100%","stop-color":bottom},gradient);
 const rim=el("linearGradient",{id:prefix+"-rim",x1:0,y1:0,x2:0.8,y2:1},defs);
 for(const [offset,opacity] of [["0%",0.65],["45%",0.08],["100%",0.28]])el("stop",{offset,"stop-color":"#FFFFFF","stop-opacity":opacity},rim);
 if(filled)el("rect",{width:112,height:48,rx:24,fill:"url(#"+prefix+"-fill)"},root);
 el("rect",{x:1,y:1,width:110,height:46,rx:23,fill:"none",stroke:filled?"url(#"+prefix+"-rim)":top,"stroke-width":filled?0.7:1.5},root);
 for(const [value,y] of id==="critical"?[["Критические",18],["ошибки",32]]:[[label,25]]){
  el("text",{x:56,y,"text-anchor":"middle","dominant-baseline":"middle","font-size":13,"font-weight":weight,fill:filled?"#FFFFFF":"currentColor"},root).textContent=value;
 }
 return root;
}
export function createUnifiedButtons({root,readContext,onRequest,onStatus,requestId}){
 if(!root?.ownerDocument||![readContext,onRequest,onStatus,requestId].every(f=>typeof f==="function"))throw TypeError("Host callbacks required");
 const doc=root.ownerDocument,prefix="g-satin-"+(++serial);
 let disposed=false,busy=false,generation=0,panel=null;
 const grid=doc.createElement("div");
 grid.setAttribute("role","group");grid.setAttribute("aria-label","Управление G");
 Object.assign(grid.style,{display:"grid",gridTemplateColumns:"repeat(3,minmax(0,1fr))",gap:"8px",padding:"12px",border:"1px solid var(--g-border, #8885)",borderRadius:"16px",boxSizing:"border-box"});
 root.append(grid);
 const buttons=new Map();
 for(let i=0;i<9;i++){
  const s=spec.find(x=>x[5]===i);
  if(!s){const empty=doc.createElement("div");empty.setAttribute("aria-hidden","true");grid.append(empty);continue;}
  const button=doc.createElement("button");button.type="button";button.setAttribute("aria-label",s[1]);
  Object.assign(button.style,{appearance:"none",border:"0",background:"none",padding:"0",margin:"0",minWidth:"0",color:"inherit",cursor:"pointer",fontFamily:"inherit",display:"block",WebkitTapHighlightColor:"transparent"});
  button.dataset.action=s[0];grid.append(button);buttons.set(s[0],button);
  button.addEventListener("click",()=>{void press(s[0]).catch(()=>{});});
 }
 function render(context){
  const n=navigate(context);panel=n.panel;
  for(const s of spec){
   const b=buttons.get(s[0]),row=panel.buttons.find(x=>x.id===s[0]);
   b.dataset.state=row?.state??"unknown";
   b.replaceChildren(svg(doc,s,row?.filled===true,prefix+"-"+s[0]));
   b.title=row?.reason??"Нет подтверждённых сведений.";
  }
  return n;
 }
 render(null);
 async function refresh(){
  if(disposed||busy)return null;
  const g=++generation;
  try{const c=await readContext();if(disposed||g!==generation||busy)return null;return render(c);}
  catch{if(!disposed&&g===generation&&!busy)return render(null);return null;}
 }
 async function press(id){
  if(disposed||busy)return;
  busy=true;++generation;
  const prior=panel?.buttons.find(x=>x.id===id);
  try{
   const context=await readContext();if(disposed)return;
   const nav=render(context);
   if(context?.verified!==true||typeof context.evidenceId!=="string"||!context.evidenceId.trim()||nav.panel.status!=="snapshot"){await onStatus({status:"blocked",reason:"unverified_live_context"});return;}
   if(context.coordinatorState!=="idle"||nav.status==="running"){await onStatus({status:"blocked",reason:nav.reason});return;}
   const current=nav.panel.buttons.find(x=>x.id===id);
   if(!prior?.project){await onStatus({status:"refresh",reason:"initial_context_loaded"});return;}
   const prepared=prepareButtonPress(prior,context.snapshot,requestId());
   if(prepared.status!=="ready_for_control"){await onStatus(prepared);return;}
   // No silent command substitution. Host must run Action Control live checks.
   if(!disposed&&current?.id===id)await onRequest(prepared.request);
  }catch{if(!disposed)await onStatus({status:"uncertain",reason:"host_operation_unverified"});}
  finally{busy=false;}
 }
 return Object.freeze({refresh,dispose(){disposed=true;++generation;grid.remove();}});
}
export const royalSatinSpec=spec;
