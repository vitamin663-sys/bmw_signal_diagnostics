'use strict';
const {Monitor}=require('./monitor');
const {Page}=require('./page');
const {Intake}=require('./kit/intake');
function start(ctx){
 const catalog=ctx.spec.diagnostics;
 const m=new Monitor(catalog,Date.now,ctx.dataDir), subs=[];
 let loop,closed=false;
 const page=new Page(m,()=>{if(loop&&loop.kick)loop.kick();});
 const intake=new Intake(ctx.signals,ctx.log,Date.now,()=>!closed&&m.live.state===10 &&
   m.sources['de.bmw.infrastructure.VehicleCondition']==='Connected');
 const closeHelper=require('./lead').listen(m);
 const buttons={Home:()=>page.open('home'),Next:()=>page.next(),Capture:()=>page.capture(),
  History:()=>page.open('history'),QR:()=>page.open('qr'),Back:()=>page.back()};
 Object.keys(buttons).forEach(k=>ctx.ui.onClick('BTN_'+k.toUpperCase(),buttons[k]));
 async function subscribe(){
  for(const iface of Object.keys(catalog.proxies)){
   if(closed)return;
   const spec=catalog.proxies[iface], attrs=spec.attributes||{};
   if(!Object.keys(attrs).length)continue;
   const instance=Array.isArray(spec.instances)?spec.instances[0]:spec.instances;
   const handlers={};
   Object.keys(attrs).forEach(f=>{handlers[f]=v=>{if(!closed)m.feed(iface,f,v);};});
   m.sources[iface]='Connecting';
   try{
    const sub=await ctx.signals.watch(iface,instance||'1',handlers,ctx.log,{pollMs:2000,attributes:attrs});
    if(closed){if(sub&&sub.shutdown)sub.shutdown();return;}
    if(!sub||sub.error)m.sources[iface]='Unavailable';
    else subs.push({iface,sub});
   }catch(e){m.sources[iface]='Unavailable';ctx.log.warn(iface+': '+e.message);}
  }
 }
 subscribe().catch(e=>ctx.log.warn(e.message));
 const timer=setInterval(()=>{
  subs.forEach(o=>{m.sources[o.iface]=o.sub.available===false?'Offline':'Connected';});
  m.tick();
  intake.tick().catch(e=>ctx.log.warn(e.message));
  const value=intake.read();
  m.sources['IAT / DME F40F']=value!==null?'Received':!intake.enabled()?'Waiting':intake.misses>=3?'No response':'Checking';
  if(value!==null||m.values['TEMP/Intake air C'])m.put('TEMP','Intake air C',value,'DME F40F');
 },250);
 function close(){
  if(closed)return;
  closed=true;clearInterval(timer);closeHelper();intake.stop();subs.forEach(o=>{if(o.sub.shutdown)o.sub.shutdown();});
 }
 if(ctx.app&&ctx.app.on)ctx.app.on('shutdown',close);
 loop=ctx.loop('MAIN',4,()=>{
  const cv=ctx.canvas(1600,520);
  page.draw(cv);
  return ctx.ui.image('MAIN_GFX',cv);
 });
 return {page,close};
}
require('./kit/mgu').run({start});
