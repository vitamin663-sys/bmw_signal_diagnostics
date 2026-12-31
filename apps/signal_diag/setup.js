'use strict';
// Infer the component from the field, never from the selected driving mode.
function component(path) {
 if(/steering|servotronic|lenkung|lenkstrategie/i.test(path))return 'Steering';
 if(/damper|damping|suspension|daempfer|fahrwerk|chassis|adaptiveM|EDC/i.test(path))return 'Dampers';
 if(/transmission|gearbox|getriebe|drivelogic|gearShift|schalt/i.test(path))return 'Transmission';
 if(/engine|motor|antrieb|powertrain|drivetrain|driveSystem|acceleratorPedal/i.test(path))return 'Engine';
 return null;
}
function setting(x){
 if(typeof x!=='string'||/invalid|unknown|unavailable|not_|off|aus$|unbefuellt|ungueltig/i.test(x))return null;
 const v=x.toUpperCase().replace(/[ _-]/g,'');
 if(/SPORT(PLUS|EXPERT|\+)$/.test(v))return 'SPORT PLUS';
 if(/SPORT$/.test(v))return 'SPORT';
 if(/COMFORT$|KOMFORT$/.test(v))return 'COMFORT';
 if(/ECOPRO$|EFFICIENT$/.test(v))return 'EFFICIENT';
 return null;
}
function observe(m,c,v,label){
 const path=[c.field].concat(c.path).join('.');
 const slot=component(path);
 if(!slot||/target|request|available|supported|default|previous|memory|last|possible|maximum|button|configurationList/i.test(path))return;
 const source=c.iface+'.'+path;
 const map=m.components[slot]||(m.components[slot]={});
 const level=setting(label||v);
 if(!level)delete map[source];
 else map[source]={level,at:m.now()};
 const hits=Object.keys(map).filter(k=>m.now()-map[k].at<15000);
 const choices=Array.from(new Set(hits.map(k=>map[k].level)));
 if(choices.length)m.put('SETUP',slot,choices.length===1?choices[0]:'Check raw',hits[0]);
 else if(m.values['SETUP/'+slot]&&m.values['SETUP/'+slot].source===source)m.put('SETUP',slot,null,source);
}
module.exports={observe,component,setting};
