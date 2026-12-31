'use strict';
const assert=require('assert'),dir=process.argv[2],file=require.resolve(dir+'/kit/mgu.js');
let app;
require.cache[file]={exports:{run:x=>{app=x;}}};
require(dir+'/app.js');
const {Recorder}=require(dir+'/kit/record');
const callbacks={},feeds={};
let paint;
const ctx={spec:require(dir+'/kit/app-spec.json'),ui:{onClick:(k,fn)=>{callbacks[k]=fn;},image:()=>{}},
 log:{warn:console.error},signals:{watch:async(i,n,h)=>{Object.assign(feeds,h);return {available:true};}},
 loop:(k,n,fn)=>{paint=fn;},canvas:(w,h)=>new Recorder(w,h)};
const instance=app.start(ctx);
setImmediate(()=>{
 try{
  feeds.functionalLibraryData({ldmSym:'LDM_SYM_ACC',ldmSymColor:1,cruiseCtrlSpeedHUD:100,activeCruiseControl:{symbolACC:1,accBarsHUD:3}});
  assert.strictEqual(instance.page.m.values['ACC/Gap / 4'].v,3);
  paint();
  for(const k of ['NEXT','CAPTURE','HISTORY','QR','NEXT','BACK','HOME']){callbacks['BTN_'+k]();paint();}
  console.log('Packaged app and HMI smoke test passed');
 }finally{instance.close();}
});