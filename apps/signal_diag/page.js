'use strict';
const {groups,labels,slots,clock}=require('./monitor');
const {median}=require('./headway');
const QR=require('./nsk_logqr');
const ink='#eff6ff', dim='#97abc3', bg='#07101c', panel='#101e30', cyan='#51dcf0', green='#69e4b1', amber='#ffbd75';
const colors=[cyan,'#85aaff',amber,'#71e4af','#b9a5fa','#ffda72','#ff929b','#82caff'];
function fmt(x){return x==null?'--':String(x);}
function fit(cv,s,w,z){
 const value=fmt(s),o={font:'bold',literal:true};
 if(cv.textWidth(value,z,o)<=w)return value;
 let l=0,h=value.length;
 while(l<h){const m=Math.ceil((l+h)/2);if(cv.textWidth(value.slice(0,m)+'...',z,o)<=w)l=m;else h=m-1;}
 return value.slice(0,l)+'...';
}
class Page {
 constructor(m,kick){
  this.m=m;this.kick=kick;this.view='home';this.g='ACC';this.pos=0;this.pause=null;this.cache={};
 }
 open(view,group){
  if(group)this.g=group;
  this.pos=0;this.view=view;
  if(view==='qr'){this.exp=QR.exportLog(this.m.exportLines());this.cache={};}
  if(view==='history')this.pause=this.m.history.slice().reverse();
  this.kick();
 }
 back(){this.open(this.view==='compare'||this.view==='raw'||this.view==='gap'?'detail':'home');}
 next(){
  if(this.view==='home')this.open('detail','ACC');
  else if(this.view==='detail')this.open('detail',groups[(groups.indexOf(this.g)+1)%groups.length]);
  else{this.pos=(this.pos+1)%(this.pages||1);this.kick();}
 }
 capture(i){
  const c=this.m.captures[this.g]||[];
  if(i===undefined){i=[0,1,2].find(j=>!c[j]);if(i===undefined)i=c.map(x=>x.at).indexOf(Math.min(...c.map(x=>x.at)));}
  this.m.capture(this.g,i);this.open('compare');
 }
 draw(cv){
  const m=this.m,g=this.g,now=m.now(),view=this.view;
  cv.clear(bg);
  const rect=(x,y,w,h,c)=>cv.roundRect(x,y,w,h,10,c);
  const text=(s,x,y,z,c,w,align)=>cv.text(w?fit(cv,s,w,z):fmt(s),x,y,z,c||ink,{literal:true,font:'bold',align:align||'left'});
  const target=(x,y,w,h,fn,key)=>{if(cv.target)cv.target(x,y,w,h,fn,key,9);};
  const btn=(x,y,w,s,fn,key,active)=>{
   rect(x,y,w,46,active?'#15495b':'#1b3048');
   text(s,x+w/2,y+30,20,active?cyan:ink,w-12,'center');target(x,y,w,46,fn,key);
  };
  const tab=(x,w,s,v)=>btn(x,46,w,s,()=>this.open(v),v,view===v);
  cv.fillRect(34,52,6,33,cyan);
  const titles={gap:'ACC   /   Time gap',home:'Signal diagnostics',detail:g+'   /   '+labels[groups.indexOf(g)],raw:g+'   /   Raw fields',compare:g+'   /   Compare',history:'Change history',qr:'Offline export',services:'Signal sources'};
  text(titles[view],57,81,32,ink,540);
  text(m.demo?'DEMO DATA':'READ ONLY',644,77,17,m.demo?amber:green,155,'center');
  tab(758,122,'Home','home');tab(892,153,'Sources','services');tab(1057,155,'History','history');tab(1224,169,'Export QR','qr');
  btn(1405,46,158,'Back',()=>this.back(),'back');
  cv.fillRect(34,104,1530,2,'#253950');
  const footer=s=>text(s,38,493,19,dim,1100);
  const pager=(count,size)=>{
   this.pages=Math.max(1,Math.ceil(count/size));this.pos=Math.min(this.pos,this.pages-1);
   btn(1160,459,126,'Previous',()=>{this.pos=(this.pos+this.pages-1)%this.pages;this.kick();},'prev');
   text((this.pos+1)+' / '+this.pages,1359,490,21,ink,120,'center');
   btn(1432,459,130,'Next',()=>this.next(),'next',true);
  };
  if(view==='home'){
   groups.forEach((id,i)=>{
    const x=34+(i%4)*386,y=123+Math.floor(i/4)*163,rows=m.rows(id).filter(r=>r.v!=null&&r.at!=null);
    const active=rows.some(r=>now-r.at<5000);
    rect(x,y,372,148,panel);
    cv.fillRect(x+19,y+20,5,28,colors[i]);
    text(id,x+37,y+44,28);text(labels[i],x+351,y+41,18,dim,195,'right');
    const r=rows[0],get=k=>(m.values[id+'/'+k]||{}).v;
    let val='Waiting';
    if(r){
     const speed=get('Set speed');
     const summary={
      ACC:[get('Mode'),get('Control'),speed].filter(Boolean).join('  /  '),
      LIM:[get('Control'),get('Speed limit')].filter(Boolean).join('  /  '),
      DSC:'Compare signals',MSA:get('Function')==='YES'?'Enabled':get('Function')==='NO'?'Disabled':'Check values',
      SETUP:get('Drive mode'),LIGHT:get('Direction'),
      BRAKE:get('Auto Hold')?'Auto Hold  /  '+get('Auto Hold'):'Check values',
      TEMP:get('Engine oil C')!=null?'Oil   '+get('Engine oil C')+' °C':'Check values'
     };
     val=summary[id]||'Check values';
    }
    text(val,x+20,y+94,29,r?colors[i]:dim,330);
    cv.circle(x+25,y+123,5,active?green:'#576d83');
    text(rows.length+(rows.length===1?' field':' fields'),x+40,y+130,17,dim);
    text(id==='DSC'?m.candidates.filter(c=>c.group==='DSC').length+' candidates':r?clock(r.at).slice(0,8):'No data',x+351,y+130,17,dim,206,'right');
    target(x,y,372,148,()=>this.open('detail',id),'open:'+id);
   });
   footer(Object.keys(m.received).length+' sources received      /      '+m.history.length+' changes retained      /      '+m.candidates.length+' catalog matches');
   btn(1192,459,370,'Compare DSC states',()=>this.open('compare','DSC'),'dsc',true);
  }else if(view==='detail'){
   const rows=m.rows(g);
   rows.slice(0,8).forEach((r,i)=>{
    const x=34+i%2*771,y=119+Math.floor(i/2)*78;
    rect(x,y,757,69,panel);
    text(r.name,x+19,y+30,20,dim,350);
    text(r.at==null?(r.v==null?'Not received':'Catalog'):clock(r.at),x+19,y+54,16,'#819ab4');
    text(r.v,x+731,y+45,25,r.v==null?dim:cyan,366,'right');
   });
   btn(34,455,200,'All fields',()=>this.open('raw'),'raw');
   btn(245,455,230,'Compare A / B / C',()=>this.open('compare'),'compare');
   btn(486,455,176,'Capture',()=>this.capture(),'capture',true);
   if(g==='ACC')btn(689,455,280,'Time gap   /   Auto log',()=>this.open('gap'),'gap');
   else text(g==='DSC'?'Candidates only. Confirm against the factory display.':g==='ACC'?'Departure is estimated from the same target.':g==='TEMP'?'Gearbox may be static. IAT needs drive readiness.':'Last received values. Check sample time.',689,486,18,amber,634);
   btn(1345,455,218,'Next group',()=>this.next(),'next');
  }else if(view==='gap'){
   const log=m.headway;
   text(log.status,48,151,25,cyan,990);
   text(log.error||'Stable following   /   5 s per sample',1546,151,21,log.error?amber:dim,530,'right');
   log.rows.forEach((group,i)=>{
    const x=34+i*385;
    rect(x,178,374,242,panel);
    text('GAP  '+(i+1),x+22,220,24,ink,170);
    text(group.length+' samples',x+350,220,19,dim,170,'right');
    const mid=median(group.map(r=>r.seconds));
    text(mid===null?'--':mid.toFixed(3)+' s',x+20,293,52,mid===null?dim:green,330);
    text('Median',x+22,325,19,dim,320);
    const r=group[group.length-1];
    text(r?r.speed.toFixed(1)+' km/h     '+r.distance.toFixed(1)+' m':'Waiting for samples',x+22,371,22,ink,330);
    if(r)text(clock(r.time)+'    '+r.source,x+22,400,17,dim,330);
   });
   footer('Latest 60 samples per level     /     Export QR after parking');
   btn(1320,455,243,'ACC signals',()=>this.open('detail','ACC'),'acc');
  }else if(view==='compare'){
   const caps=m.captures[g]||[],labels=slots[g]||['A','B','C'];
   const keys=Array.from(new Set([].concat(...caps.filter(Boolean).map(c=>c.rows.map(r=>r.name)),m.rows(g).map(r=>r.name)))).filter(k=>k!=='DSC candidates');
   const diff=k=>new Set(caps.filter(Boolean).map(c=>fmt((c.rows.find(r=>r.name===k)||{}).v))).size>1;
   keys.sort((a,b)=>Number(diff(b))-Number(diff(a)));
   text('Tap a column to record',42,148,22,dim);
   labels.forEach((s,i)=>btn(604+i*321,115,310,s+(caps[i]?'   '+clock(caps[i].at).slice(0,8):'   +'),()=>this.capture(i),'capture:'+i,!!caps[i]));
   pager(keys.length,6);
   if(!keys.length)text('No matching DSC fields in this catalog.',46,245,26,amber);
   keys.slice(this.pos*6,this.pos*6+6).forEach((k,i)=>{
    const y=172+i*46;
    rect(34,y,1529,42,diff(k)?'#143248':panel);
    text(k,48,y+28,19,dim,544);
    labels.forEach((s,j)=>text(caps[j]?(caps[j].rows.find(r=>r.name===k)||{}).v:null,759+j*321,y+28,20,diff(k)?cyan:ink,297,'center'));
   });
   footer('Captures are manual labels. Highlighted rows differ. Tap again to replace a column.');
  }else if(view==='qr'){
   const exp=this.exp;
   this.pages=exp.codes.length;
   text('Scan or photograph every code',46,178,34);
   text('Export   '+exp.id,48,235,25,cyan);
   text('Code   '+(this.pos+1)+' / '+exp.codes.length,48,287,28);
   text(exp.lines+' lines    /    '+exp.left+' older lines omitted',48,336,20,dim);
   text('Frozen copy. Monitoring continues.',48,378,20,dim);
   btn(46,440,190,'Previous',()=>{this.pos=(this.pos+this.pages-1)%this.pages;this.kick();},'prev');
   btn(250,440,190,'Next code',()=>this.next(),'next',true);
   btn(454,440,190,'New export',()=>this.open('qr'),'refresh');
   if(!this.cache[this.pos])this.cache={[this.pos]:QR.codeOf(exp.codes[this.pos])};
   QR.drawCode(cv,this.cache[this.pos],1068,127,3);
  }else{
   let rows;
   if(view==='raw')rows=m.rows(g).map(r=>[r.at==null?'--':clock(r.at),r.name.length>65?'...'+r.name.slice(-62):r.name,fmt(r.v)]);
   if(view==='history')rows=this.pause.map(r=>[clock(r.at),r.group+' / '+r.name,fmt(r.prev)+'  >  '+fmt(r.v)]);
   if(view==='services')rows=Object.keys(m.sources).map(k=>[m.sources[k],k,Object.keys(m.received).filter(f=>f.indexOf(k+'.')===0).length+' fields received']);
   pager(rows.length,7);
   rows.slice(this.pos*7,this.pos*7+7).forEach((r,i)=>{
    const y=119+47*i;rect(34,y,1529,43,panel);
    text(r[0],49,y+29,18,dim,175);text(r[1],231,y+29,19,ink,762);text(r[2],1010,y+29,19,cyan,534);
   });
   if(!rows.length)text('Waiting for vehicle signals',48,188,26,dim);
   footer(view==='history'?'Newest first. Select History again to refresh. Full values are included in QR.':'Latest observations. Missing data is not OFF.');
  }
 }
}
module.exports={Page};
