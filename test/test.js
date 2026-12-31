'use strict';
const assert=require('assert'),fs=require('fs'),base='../apps/signal_diag/';
const {Monitor,groups}=require(base+'monitor'),{Page}=require(base+'page'),qr=require(base+'nsk_logqr');
const {Canvas}=require('../kit/runtime/canvas');
const {Recorder}=require('../kit/runtime/record');
const spec=require(base+'app.json');
let time=new Date(2026,5,14,14,32,0).getTime();
const candidates=['stabilityMode','tractionActive','dscOff','stabilization'].map(k=>({iface:'demo.DSC',field:'status',path:[k],group:'DSC'}));
candidates.push({iface:'demo.Light',field:'lowBeam',path:[],group:'LIGHT'});
const alt='de.bmw.infotainment.drivingexcitement.Efficiencytainment';
const members=['settingMotor','settingGetriebe','settingFahrwerk','settingLenkung'];
members.forEach(k=>candidates.push({iface:alt,field:'backchannelDrivingmodeDxp',group:'SETUP',path:['individual',k],enum:{COMFORT:10,SPORT:11,SPORT_PLUS:12}}));
const m=new Monitor({candidates},()=>time),page=new Page(m,()=>{});
m.demo=true;
const feed=(f,v)=>{
 const i=Object.keys(spec.signals).find(k=>spec.signals[k][f]);
 assert(i,f);m.sources[i]='Connected';m.feed(i,f,v);time+=62;
};
function shot(name){
 const c=new Canvas(1600,520);page.draw(c);
 fs.writeFileSync('screenshots/'+name+'.png',c.png());
 const rec=new Recorder(1600,520);page.draw(rec);
 rec.targets.forEach(t=>assert(t.x>=12&&t.y>=38&&t.x+t.w<=1588&&t.y+t.h<=520,t.key));
}
// A gap change must restart the window, even at the same speed and range.
const calibration=new Monitor({},()=>time);
function follow(gap,frames){
 for(let i=0;i<frames;i++){
  time+=250;
  calibration.feed('demo.DDS','functionalLibraryData',{ldmSym:3,ldmSymColor:1,activeCruiseControl:{accBarsHUD:gap}});
  calibration.feed('demo.Vehicle2','statusCarSpeed2',{speedVehicleCentreOfGravity:5760});
  calibration.lead.direct({frontVehicleObjectID:4,frontVehicleGapX:720});
  calibration.tick();
 }
}
follow(1,12);
follow(2,12);
assert.strictEqual(calibration.headway.rows[1].length,0);
follow(2,9);
assert.strictEqual(calibration.headway.rows[1][0].seconds,1.8);
time+=1000;calibration.tick();
assert.strictEqual(calibration.headway.rows[1].length,1);
assert.ok(calibration.exportLines().some(line=>line.includes('n=1 median_s=1.800')));
const gaps=new Page(calibration,()=>{});
gaps.open('gap','ACC');
gaps.draw(new Recorder(1600,520));
page.open('detail','DSC');
for(let n=0;n<3;n++){
 m.feed('demo.DSC','status',{stabilityMode:['NORMAL','TRACTION','OFF'][n],tractionActive:n===1,dscOff:n===2,stabilization:n===0});
 page.capture(n);time+=1350;
}
shot('compare');
m.feed('demo.Light','lowBeam',true);
feed('statusEngineTemperature',{temperatureEngineOilDrive:147,temperatureEngineDrive:140});
feed('basicDataSet',{valueTemperatureTransmissionOil:131});
m.put('TEMP','Intake air C',37,'DME F40F');
feed('statusFESVehicleDynamicSwitchHMI',{actualValueModeDrivingExperience:3});
feed('statusStandstillFunctions',{statusParkingBrake:0});
feed('StandStillFunction',{statusAutoH:1});
feed('statusPushButtonMSA2',{statusFunctionMSA:1});
feed('backchannelDrivingmodeDxp',{statusMSASetting:1,statusMSAAvailability:1,individual:{settingMotor:12,settingGetriebe:11,settingFahrwerk:10,settingLenkung:11}});
feed('statusFESVehicleDynamicSwitchHMI',{actualValueModeDrivingExperience:3});
assert.deepStrictEqual(m.rows('SETUP').slice(1,5).map(r=>r.v),['SPORT PLUS','SPORT','COMFORT','SPORT']);
feed('statusFESDriveStrategy',{statusECOFunctionMSADrivingExperience:0});
feed('statusCarSpeed2',{speedVehicleCentreOfGravity:1280});
feed('statusEngineSpeed2',{actualValueRPMEngineCrankshaft:5600});
feed('VehicleCondition',{statusConditionVehicle:10});
feed('statusGearboxDrive',{statusActualStageDrive:'D',statusActualGearDrive:'G3'});
feed('StatusFunctionsIndicators2',{activeFunctionIndicateDirection:1});
feed('Indicators',{statusIndicateDirection:3});
m.tick();
assert.strictEqual(m.values['LIGHT/Hazards'].v,'YES');
const acc={ldmSym:3,ldmSymColor:3,cruiseCtrlSpeedHUD:105,activeCruiseControl:{symbolACC:1,accBarsHUD:3,barsColorACC:1}};
feed('functionalLibraryData',acc);
assert.strictEqual(m.values['ACC/Control'].v,'STANDBY');
acc.ldmSymColor=1;feed('functionalLibraryData',acc);
feed('functionalLibraryData',{ldmSetSpeed:{ldmSetSpeedValue:105,ldmSetSpeedColour:1}});
assert.strictEqual(m.values['ACC/Control'].v,'ACTIVE');
assert.strictEqual(m.values['ACC/Gap / 4'].v,3);
assert.strictEqual(m.values['TEMP/Gearbox oil C'].v,83);
const seq=m.seq;feed('functionalLibraryData',acc);assert.strictEqual(m.seq,seq);
feed('DataFrontVehicle',{frontVehicleObjectID:4,frontVehicleGapX:288,qualifierEventDataFunctionFrontVehicle:0});
assert.strictEqual(m.values['ACC/Distance (m)'].v,18);
page.open('home');shot('home');
groups.forEach(g=>{page.open('detail',g);shot(g.toLowerCase());page.open('raw');shot('raw-'+g.toLowerCase());});
page.open('services');shot('sources');page.open('history');shot('history');
page.open('qr');shot('qr');
const lines=m.exportLines();
assert.deepStrictEqual([].concat(...page.exp.codes.map(code=>qr.readCode(code).lines)),lines);
console.log(page.exp.codes.length+' QR codes, '+lines.length+' lines recovered');
feed('functionalLibraryData',{ldmSym:7,ldmSymColor:1,cruiseCtrlSpeedHUD:80});
assert.strictEqual(m.values['LIM/Speed limit'].v,80);
time+=1000;
feed('statusCarSpeed2',{speedVehicleCentreOfGravity:0});
feed('statusGearboxDrive',{statusActualStageDrive:'D'});
const cam=(id,metres)=>m.lead.helper({t:'lead',cam:{at:time,lead:{id,m:metres}}});
cam(2,8);
for(let n=0;n<5;n++){time+=250;cam(2,8);}
cam(2,9.6);time+=301;cam(2,9.9);
assert.strictEqual(m.values['ACC/Departure'].v,'MOVED / EST.');
assert.strictEqual(m.values['ACC/Distance source'].v,'Camera');
page.open('detail','ACC');shot('departure');
time+=850;m.tick();assert.strictEqual(m.values['ACC/Distance (m)'].v,null);
assert.strictEqual(m.values['ACC/Departure'].v,null);
cam(3,11);assert.notStrictEqual(m.values['ACC/Departure'].v,'MOVED / EST.');
feed('DataFrontVehicle',{frontVehicleObjectID:250,frontVehicleGapX:4095});
assert.strictEqual(m.values['ACC/Distance source'].v,'Camera');
for(let j=0;j<900;j++)m.put('TEMP','Synthetic',j,'bench');
assert.strictEqual(m.history.length,800);
console.log('All groups, comparison, history and QR passed');
