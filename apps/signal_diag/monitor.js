'use strict';
const D = require('./mt_decode');
const S = require('./mt_sign');
const brake = require('./brakes');
const { TurnSignals } = require('./cluster_turns');
const { Msa } = require('./cluster_msa');
const groups = ['ACC','LIM','DSC','MSA','SETUP','LIGHT','BRAKE','TEMP'];
const labels = ['Cruise control','Speed limiter','Stability','Start / stop','Drive settings','Exterior lights','Brake status','Temperatures'];
const names = {
 ACC:['Mode','Control','Set speed','Gap / 4','Vehicle ahead','Departure','Distance (m)','Distance source','Warning','Speed colour'],
 LIM:['Control','Speed limit','Speed assist','Warning'],
 DSC:['DSC candidates'],
 MSA:['Function','Availability','Setting','ECO override','Engine rpm','Speed km/h','Drive stage','Stop estimate'],
 SETUP:['Drive mode','Engine','Transmission','Dampers','Steering','Gear program'],
 LIGHT:['Direction','Left pulse','Right pulse','Hazards','Headlights'],
 BRAKE:['Parking brake','Auto Hold'],
 TEMP:['Engine oil C','Coolant C','Gearbox oil C','Intake air C']
};
const slots = {DSC:['NORMAL','TRACTION / MDM','DSC OFF'],ACC:['STANDBY','ACTIVE','DEPARTURE'],MSA:['OFF','IDLE','STOPPED'],LIGHT:['LEFT','RIGHT','HAZARDS']};
function scalar(v) { return typeof v==='string'||typeof v==='boolean'||Number.isFinite(v); }
function clock(ms) { const d=new Date(ms);return d.toTimeString().slice(0,8)+'.'+('00'+d.getMilliseconds()).slice(-3); }
const yes = x => x===true?'YES':x===false?'NO':null;
function pair(n,a){return typeof n==='number'?a[n]:n;}
function speed(n){return Number.isFinite(n)&&n>0&&n<255?n:null;}
function assignMode(s) {
 const v=pair(s,['NONE','DCC','DCC','ACC','ACC','ACC','HDC','SLD','SLD','SLD','SLD','SLD','SLD']);
 return !v?null:/SLD|LIM/.test(v)?'LIM':/ACC/.test(v)?'ACC':/DCC/.test(v)?'DCC':/NONE/.test(v)?'OFF':v;
}
function control(s){
 const v=pair(s,['OFF','ACTIVE','OVERRIDE','STANDBY','CRITICAL','BRAKE ONLY']);
 if(!v)return null;
 return /PASSOVER|UEBERTRETEN/.test(v)?'OVERRIDE':String(v).replace(/^LDM_/,'');
}
class Monitor {
 constructor(spec,now,dir){
  this.headway=new (require('./headway').Headway)(dir);
  this.now=now||Date.now;this.spec=spec;this.candidates=spec.candidates||[];
  this.turn=new TurnSignals(this.now);this.msa=new Msa(this.now);
  this.values={};this.history=[];this.captures={};this.sources={};this.received={};this.live={};
  this.lead=new (require('./lead').Lead)(this);this.components={};this.loggedAt={};this.started=this.now();this.seq=0;
 }
 put(group,name,v,source,raw){
  const key=group+'/'+name;
  if(!scalar(v))v=null;
  const old=this.values[key],at=this.now();
  if(old&&old.v===v){old.at=at;old.source=source;return;}
  if(!old&&v===null)return;
  const row={group,name,v,at,source,raw:!!raw};
  this.values[key]=row;
  if(name==='Distance (m)'&&v!=null&&old&&old.v!=null&&at-this.loggedAt[key]<500)return;
  if((name==='Speed km/h'||name==='Engine rpm')&&v>0&&old&&old.v>0&&at-this.loggedAt[key]<1000)return;
  this.loggedAt[key]=at;
  this.event(group,name,old?old.v:null,v,source);
 }
 event(group,name,prev,v,source){
  this.history.push({n:++this.seq,at:this.now(),group,name,prev,v,source});
  if(this.history.length>800)this.history.shift();
 }
 feed(iface,f,v){
  const id=iface+'.'+f, now=this.now();
  this.received[id]=now;
  const o=v&&typeof v==='object'?v:{};
  const put=(g,k,val)=>this.put(g,k,val,id);
  const raw=(g,obj,keys,prefix)=>keys.forEach(k=>{
   if(scalar(obj[k]))this.put(g,(prefix||'')+k,obj[k],id,true);
  });
  if(f==='DataFrontVehicle'){
   this.lead.direct(o);
  }else if(f==='GapVehicleDrivingAhead'){
   raw('ACC',o,['statusMeasurementVehicleDrivingAhead','gapVehicleDrivingAhead']);
  }else if(f==='functionalLibraryData'){
   const a=o.activeCruiseControl||{}, ss=o.ldmSetSpeed;
   if(ss){
    raw('ACC',ss,['ldmSetSpeedColour','ldmSetSpeedValue'],'ldmSetSpeed.');
    put('ACC','Speed colour',pair(ss.ldmSetSpeedColour,['OFF','ACTIVE','STANDBY']));
    put('ACC','Secondary speed',speed(ss.ldmSetSpeedValue));
   }
   if(o.ldmSym!==undefined||o.ldmSymColor!==undefined||o.activeCruiseControl){
    const mode=assignMode(o.ldmSym),state=control(o.ldmSymColor);
    raw('ACC',o,['ldmSym','ldmSymColor','cruiseCtrlSpeedHUD']);
    raw('ACC',a,['symbolACC','barsColorACC','accBarsHUD'],'activeCruiseControl.');
    const gap=a.accBarsHUD;
    const next=mode==='ACC' && state==='ACTIVE' && [1,2,3,4].includes(gap)?gap:null;
    if(next!==this.live.accGap || now-this.live.accAt>2700)this.headway.reset('ACC changed');
    this.live.accGap=next;
    this.live.accAt=now;
    put('ACC','Mode',mode);put('ACC','Control',state);
    put('ACC','Set speed',mode==='LIM'||mode==='OFF'||state==='OFF'?null:speed(o.cruiseCtrlSpeedHUD));
    put('ACC','Gap / 4',[1,2,3,4].includes(a.accBarsHUD)?a.accBarsHUD:null);
    const car=pair(a.symbolACC,['OFF','NORMAL','CRITICAL','ANIMATION','FLASH_OFF']);
    put('ACC','Vehicle ahead',car&&String(car).replace(/^LDM_CAR_/,''));
    put('ACC','Warning',car||state?yes(/CRITICAL/.test([car,state,a.barsColorACC].join(' '))):null);
    if(mode==='LIM'||(!o.dispSLD&&mode)){
     put('LIM','Control',mode==='LIM'?state:'OFF');
     put('LIM','Speed limit',mode==='LIM'?speed(o.cruiseCtrlSpeedHUD):null);
    }
   }
   if(o.dispSLD){
    raw('LIM',o.dispSLD,['dispSLDStatus','dispLIMStatus'],'dispSLD.');
    raw('LIM',o,['StatusSLA','valueRequestedSpeed']);
    const lim=S.limiter(o);
    if(lim.known){
     put('LIM','Control',['OFF','STANDBY','ACTIVE'][lim.state]);put('LIM','Speed limit',speed(lim.set));
     put('LIM','Speed assist',yes(lim.assist));put('LIM','Warning',yes(lim.warn));
    }
   }
  }else if(f==='statusFESVehicleDynamicSwitchHMI'){
   const c=D.chassisModes(o);
   const mode=D.driveMode(o);
   if(this.driveMode!==undefined&&this.driveMode!==mode){
    this.components={};
    ['Engine','Transmission','Dampers','Steering'].forEach(k=>put('SETUP',k,null));
   }
   this.driveMode=mode;
   put('SETUP','Drive mode',({sportind:'SPORT INDIVIDUAL',ecoind:'ECO INDIVIDUAL',sportplus:'SPORT PLUS',comfortplus:'COMFORT PLUS',ecopro:'ECO PRO'})[D.driveMode(o)]||String(D.driveMode(o)||'--').toUpperCase());
   const fromFes={Engine:c.engineSetting,Transmission:c.transmission,Dampers:c.suspension,Steering:c.steering};
   Object.keys(fromFes).forEach(k=>{
    const prev=this.values['SETUP/'+k];
    if(!prev||prev.source===id||this.now()-prev.at>=15000)put('SETUP',k,fromFes[k]);
   });
   raw('SETUP',o,['actualValueModeDrivingExperience']);
  }else if(f==='dataDisplayGearbox'){
   put('SETUP','Gear program',o.displayProgramGearbox);
  }else if(f==='statusStandstillFunctions'||f==='StandStillFunction'){
   const ep=f==='statusStandstillFunctions';
   raw('BRAKE',o,[ep?'statusParkingBrake':'statusAutoH']);
   put('BRAKE',ep?'Parking brake':'Auto Hold',brake(ep?'parkingBrake':'autoHold',v));
  }else if(f==='statusEngineTemperature'){
   const t=D.engineTemps(v);put('TEMP','Engine oil C',t.oil);put('TEMP','Coolant C',t.coolant);
  }else if(f==='basicDataSet'){
   const t=o.valueTemperatureTransmissionOil;put('TEMP','Gearbox oil C',Number.isInteger(t)&&t>=8&&t<=208?t-48:null);
  }else if(['VehicleCondition','vehicleConditionNoCrc'].includes(f)){
   const st=o.statusConditionVehicle;
   if(st!=null){this.live.state=st==='FAHREN'?10:st;this.live.ready=now;put('MSA','Vehicle state',st);}
  }else if(f==='statusCarSpeed2'){
   this.live.speed=D.speed(v);this.live.speedAt=now;
   put('MSA','Speed km/h',this.live.speed==null?null:Math.round(this.live.speed));
  }else if(f==='statusEngineSpeed2'){
   this.live.rpm=D.rpm(v);this.live.rpmAt=now;
   put('MSA','Engine rpm',this.live.rpm==null?null:Math.round(this.live.rpm));
  }else if(f==='statusGearboxDrive'){
   this.live.gearAt=now;this.live.stage=D.gearbox(v).stage;put('MSA','Drive stage',this.live.stage);
  }else if(['statusPushButtonMSA2','backchannelDrivingmodeDxp','statusFESDriveStrategy'].includes(f)){
   this.msa.feed(f,v);raw('MSA',o,['statusFunctionMSA','statusMSAAvailability','statusMSASetting','statusECOFunctionMSADrivingExperience']);
   if(f==='statusPushButtonMSA2')put('MSA','Function',yes(this.msa.button.value));
   if(f==='backchannelDrivingmodeDxp'){put('MSA','Availability',this.msa.available);put('MSA','Setting',this.msa.setting&&yes(this.msa.setting.value));}
   if(f==='statusFESDriveStrategy')put('MSA','ECO override',this.msa.eco);
  }else if(['StatusFunctionsIndicators','StatusFunctionsIndicators2','Indicators','statusIndicate'].includes(f)){
   this.turn.feed(f,v);
   raw('LIGHT',o,['activeFunctionIndicateDirection','controlIndicateDirection','statusIndicateDirection','statusIndicateDirectionStop','frequencyIndicateDirection'],f+'.');
   if(f.indexOf('StatusFunctions')===0){
    put('LIGHT','Direction',['OFF','LEFT','RIGHT','BOTH'][this.turn.direction]);
    put('LIGHT','Hazards',yes(this.turn.direction===3));
   }
   this.pulses();
  }
  this.candidates.forEach(c=>{
   if(c.iface!==iface||c.field!==f)return;
   const x=c.path.reduce((a,k)=>a==null?null:a[k],v);
   if(!scalar(x)||String(x).length>90)return;
   const label=Object.keys(c.enum||{}).find(k=>c.enum[k]===x);
   const key=[iface.split('.').pop(),f].concat(c.path).join('.');
   const observed=label?x+' '+label:x;
   this.put(c.group,key,observed,id,true);
   if(c.group==='SETUP')require('./setup').observe(this,c,x,label);
   if(c.group==='ACC'&&/depart|driveoff|driveaway|anfahr|pullaway|leadvehiclestart/i.test(key))
    put('ACC','Departure candidate','Raw: '+observed);
   if(c.group==='LIGHT'&&/lowbeam|headlight|headlamp|abblendlicht/i.test(key))
    put('LIGHT','Headlights','Raw: '+observed);
  });
 }
 pulses(){
  const r=this.turn.read();
  this.put('LIGHT','Left pulse',yes(r.left),'Lamp phase');
  this.put('LIGHT','Right pulse',yes(r.right),'Lamp phase');
 }
 tick(){
  this.lead.update();
  this.headway.tick(this.now(),this.live,this.lead.current);
  const v=this.live;
  if(this.values['LIGHT/Direction']&&this.values['LIGHT/Direction'].v!==null)this.pulses();
  if(v.state!==undefined){
   const m=this.msa.read({state:v.state,stage:v.stage,rpm:this.now()-v.rpmAt<2000?v.rpm:null,speed:this.now()-v.speedAt<2000?v.speed:null});
   this.put('MSA','Stop estimate',m.icon==='active'?'AUTO STOP ?':m.icon==='inferred'?'IDLE > 3 s':null,'Estimate');
  }
 }
 rows(group){
  const fixed=names[group].map(name=>this.values[group+'/'+name]||{group,name,v:null});
  const extra=[];
  this.candidates.filter(c=>c.group===group).forEach(c=>{
   const name=[c.iface.split('.').pop(),c.field].concat(c.path).join('.');
   if(!this.values[group+'/'+name])extra.push({name,group,v:null});
  });
  if(group==='DSC')fixed[0].v=this.candidates.filter(c=>c.group==='DSC').length+' catalog matches';
  return fixed.concat(Object.keys(this.values).map(k=>this.values[k]).filter(r=>r.group===group&&!names[group].includes(r.name)),extra);
 }
 capture(g,n){
  const c=this.captures[g]||(this.captures[g]=[]);
  c[n]={at:this.now(),rows:this.rows(g).map(r=>Object.assign({},r))};
  this.event(g,'Snapshot',null,(slots[g]||['A','B','C'])[n],'Manual');
 }
 exportLines(){
  const lines=['Signal Diagnostics 0.3.0 '+new Date(this.now()).toISOString()+' | last received values | newest events first'];
  lines.push.apply(lines,this.headway.lines());
  const row=r=>r.group+' '+r.name+'='+r.v+' @'+clock(r.at)+' '+r.source;
  Object.keys(this.captures).forEach(g=>this.captures[g].forEach((c,i)=>{
   lines.push('SNAP '+g+' '+(slots[g]||['A','B','C'])[i]+' '+clock(c.at));
   c.rows.filter(r=>r.at!=null).forEach(r=>lines.push(row(r)));
  }));
  lines.push('LATEST');Object.keys(this.values).forEach(k=>lines.push(row(this.values[k])));
  lines.push('CATALOG');this.candidates.forEach(c=>lines.push(c.group+' '+c.iface+'.'+c.field+'.'+c.path.join('.')));
  Object.keys(this.sources).forEach(k=>lines.push('SERVICE '+k+' '+this.sources[k]));
  lines.push('EVENTS');
  this.history.slice().reverse().forEach(e=>lines.push(e.n+' '+clock(e.at)+' '+e.group+' '+e.name+' '+e.prev+' -> '+e.v+' '+e.source));
  return lines;
 }
}
module.exports={Monitor,groups,labels,slots,clock};
