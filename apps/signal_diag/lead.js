'use strict';
// Input contracts: jaimeen77-cmyk/apps, redline-lead and cluster_redline/lead-vehicle.
// Read only. Never send any data to the helper or start a service.
function radar(id,raw,q){
 if(!Number.isInteger(id)||id<0||id>=250||!Number.isInteger(raw)||raw<1||raw>=4090)return null;
 if(q===2||q===15||/NOT_AVAILABLE|INVALID|UNBEFUELLT/.test(String(q)))return null;
 return {id,m:raw/16};
}
class Lead {
 constructor(m){this.m=m;this.inputs={};this.clear();this.sent=false;this.until=0;}
 clear(){this.since=null;this.min=Infinity;this.away=null;this.key=null;}
 direct(v){
  this.inputs.Radar={at:this.m.now(),car:radar(v.frontVehicleObjectID,v.frontVehicleGapX,v.qualifierEventDataFunctionFrontVehicle)};
  this.update();
 }
 helper(msg){
  if(!msg||msg.t!=='lead')return;
  const c=msg.cam,r=msg.radar;
  if(c&&Number.isFinite(c.at)){
   const l=c.lead;
   this.inputs.Camera={at:c.at,car:l&&Number.isInteger(l.id)&&l.id>=0&&l.id<255&&Number.isFinite(l.m)&&l.m>=0.4&&l.m<=250?{id:l.id,m:l.m}:null};
  }
  if(r&&Number.isFinite(r.at)){
   const a=r.front;
   this.inputs.HelperRadar={at:r.at,car:a&&radar(a.id,a.gapX,a.qualifier)};
  }
  this.update();
 }
 update(){
  const m=this.m,t=m.now(),v=m.live;
  const src=['Radar','Camera','HelperRadar'].find(k=>{
   const p=this.inputs[k];return p&&p.car&&p.at<=t+100&&t-p.at<750;
  });
  const car=src&&this.inputs[src].car;
  if(v.speed>5&&t-v.speedAt<2600)this.sent=false;
  this.current=car?{id:car.id,m:car.m,source:src,at:this.inputs[src].at}:null;
  if(!car&&!this.last)return;
  this.last=!!car;
  const put=(key,value)=>m.put('ACC',key,value,src||'No target');
  put('Distance (m)',car?Math.round(car.m*100)/100:null);
  put('Distance source',src||null);
  const speed=t-v.speedAt<2600&&t>=v.speedAt?v.speed:null;
  if(speed>5){this.sent=false;this.until=0;}
  const stopped=Number.isFinite(speed)&&speed>=0&&speed<1&&v.stage==='D'&&t-v.gearAt<5000;
  if(!car||!stopped){
   this.clear();this.until=0;put('Departure',null);return;
  }
  const key=src+'/'+car.id;
  if(this.key!==key){
   this.clear();this.key=key;this.until=0;
  }
  if(this.since===null&&car.m<=20)this.since=t;
  this.min=Math.min(this.min,car.m);
  if(this.since!==null&&t-this.since>=1000&&car.m>=this.min+1.5&&!this.sent){
   if(this.away===null)this.away=t;
   if(t-this.away>=300){this.until=t+3000;this.sent=true;}
  }else this.away=null;
  put('Departure',t<this.until?'MOVED / EST.':this.sent?'Recorded':this.since===null?'Beyond 20 m':'Watching');
 }
}
function listen(m){
 let socket=null,ended=false,retry=null;
 function open(){
  if(ended)return;
  let buffer='';
  const name='Redline Lead Helper';
  function again(){m.sources[name]='Not connected';if(!ended)retry=setTimeout(open,15000);}
  try{socket=require('net').connect('/run/redline-lead/lead.sock');}catch(e){again();return;}
  socket.setEncoding('utf8');
  socket.on('connect',()=>{m.sources[name]='Connected';});
  socket.on('error',()=>socket.destroy());
  socket.on('close',again);
  socket.on('data',chunk=>{
   buffer+=chunk;
   if(buffer.length>524288){socket.destroy();return;}
   let i;
   while((i=buffer.indexOf('\n'))>=0){
    const line=buffer.slice(0,i);buffer=buffer.slice(i+1);
    try{m.lead.helper(JSON.parse(line));}catch(e){m.sources[name]='Invalid frame';}
   }
  });
 }
 open();
 return ()=>{ended=true;clearTimeout(retry);if(socket)socket.destroy();};
}
module.exports={Lead,listen,radar};
