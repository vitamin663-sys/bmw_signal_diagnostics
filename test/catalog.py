import sys,json
from pathlib import Path
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'kit/tools'))
from discovery import discover
spec=json.loads((root/'apps/signal_diag/app.json').read_text(encoding='utf-8'))
name='de.bmw.test.Example'
fields={'statusControl':{'dataRef':'report','notifier':True},'requestDSC':{'getter':True},'writeDSC':{'setter':True}}
items=['statusDSC','statusLowBeam','engineSetting','driveOffNotice','msaInhibit','accountName','statusDSCCounter']
db={'interfaces':{name:{'fields':fields}},'instanceIDs':{name:{'1':'id'}},'datatypes':{
'report':{'members':[{'name':k,'dataRef':'mode'} for k in items]},
'mode':{'type':'enum','items':{'ON':1,'OFF':0}}}}
rows=discover(spec,db)
assert sorted(r['group'] for r in rows)==['ACC','DSC','LIGHT','MSA','SETUP'],rows
assert all(r['enum']['ON']==1 and r['field']=='statusControl' for r in rows)
for iface,fields in spec['signals'].items():
    for k,v in fields.items():
        if not k.startswith('_'):
            assert v in ('r','s','rs')
        if k=='_methods':
            assert iface.endswith('InternalTasu') and v==['sendTasuRequest']
name = 'de.bmw.infotainment.drivingexcitement.Efficiencytainment'
db['interfaces'] = {name:{'fields':{'backchannelDrivingmodeDxp':{'dataRef':'report','notifier':True}}}}
db['instanceIDs'] = {name:{'1':'id'}}
db['datatypes']['mode']['items']={'SPORT':11,'COMFORT':10}
db['datatypes']['report']['members']=[{'name':k,'dataRef':'mode'} for k in ['individualGetriebe','settingLenkung','settingMotor','settingFahrwerk']]
rows=discover(spec,db)
assert len(rows)==4 and all(c['group']=='SETUP' for c in rows)
print('Catalog and read-only manifest passed')
