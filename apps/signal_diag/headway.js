'use strict';
const fs = require('fs');
const path = require('path');

function median(values) {
    if (!values.length) return null;
    const sorted = values.slice().sort((a,b)=>a-b);
    const i = Math.floor(sorted.length/2);
    return (sorted[i] + sorted[sorted.length-1-i])/2;
}

class Headway {
    constructor(dir) {
        this.rows = [[],[],[],[]];
        this.status = 'Waiting for active ACC';
        this.file = dir && path.join(dir,'acc-gap.json');
        if (this.file && fs.existsSync(this.file)) {
            try {
                const data = JSON.parse(fs.readFileSync(this.file,'utf8'));
                if (!Array.isArray(data) || data.length!==4 || !data.every(group=>Array.isArray(group) &&
                    group.every(r=>r && [r.time,r.speed,r.distance,r.seconds].every(Number.isFinite)))) throw Error();
                this.rows = data;
            } catch (e) { this.error = 'Read error / session only'; this.file = null; }
        }
    }
    reset(reason) {
        this.window = [];
        this.status = reason;
    }
    tick(now,v,lead) {
        const gap = v.accGap;
        if (!gap || now < v.accAt || now-v.accAt>2700) return this.reset('Waiting for active ACC and gap');
        if (!lead) return this.reset('Waiting for vehicle ahead');
        if (!Number.isFinite(v.speed) || v.speed<30 || now<v.speedAt || now-v.speedAt>750)
            return this.reset('Waiting for fresh speed >= 30 km/h');
        const key = gap+'/'+lead.source+'/'+lead.id;
        if (this.key!==key || now<this.last || now-this.last>750) this.reset('Settling');
        this.key=key;
        this.last=now;
        if (lead.at===this.lastLead || v.speedAt===this.lastSpeed) return;
        if (Math.abs(lead.at-v.speedAt)>500) return this.reset('Waiting for synchronized inputs');
        this.lastLead=lead.at;
        this.lastSpeed=v.speedAt;
        const seconds=lead.m*3.6/v.speed;
        if (seconds<0.3 || seconds>6) return this.reset('Outside measurement range');
        const sample={time:now,speed:v.speed,distance:lead.m,seconds};
        const list=this.window;
        const first=list[0]||sample;
        if (now-first.time>6000 || list.some(p=>Math.abs(p.speed-v.speed)>3 || Math.abs(p.distance-lead.m)>1.5)){
            this.reset('Waiting for stable speed and distance');
            this.window.push(sample);
            return;
        }
        list.push(sample);
        const elapsed=now-first.time;
        this.status='Level '+gap+'    '+seconds.toFixed(2)+' s    '+(elapsed/1000).toFixed(1)+' / 5 s';
        if (elapsed<5000 || list.length<8) return;
        const mid=k=>median(list.map(p=>p[k]));
        const group=this.rows[gap-1];
        group.push({time:now,source:lead.source,speed:mid('speed'),distance:mid('distance'),seconds:mid('seconds')});
        if (group.length>60) group.shift();
        this.reset('Recorded level '+gap);
        if (this.file) {
            try {
                fs.writeFileSync(this.file+'.tmp',JSON.stringify(this.rows));
                fs.renameSync(this.file+'.tmp',this.file);
                this.error=null;
            } catch(e) { this.error='Save failed / session only'; }
        }
    }
    lines(){
        const lines=['ACC GAP | stable 5s windows | level,timeUTC,km/h,m,s,source'];
        this.rows.forEach((group,i)=>{
            const mid=median(group.map(r=>r.seconds));
            lines.push('ACC level '+(i+1)+' n='+group.length+' median_s='+(mid===null?'--':mid.toFixed(3)));
        });
        for(let j=1;j<=60;j++) this.rows.forEach((group,i)=>{
            const r=group[group.length-j];
            if(r)lines.push([i+1,new Date(r.time).toISOString(),r.speed.toFixed(2),r.distance.toFixed(2),r.seconds.toFixed(3),r.source].join(','));
        });
        return lines;
    }
}
module.exports={Headway,median};
