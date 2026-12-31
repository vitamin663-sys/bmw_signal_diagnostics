import re, json, os

RULES = {
    'DSC': r'dsc|traction(?:active|mode|control)|stability(?:control|mode)|mdm|stabili[sz]ationmode|dtcmode|dynamictraction',
    'ACC': r'driveoff|driveaway|pullaway|departure|leadvehicle|vehicleahead|anfahrhinweis|anfahraufforderung|accdistance|frontvehicle',
    'LIGHT': r'headlight|headlamp|highbeam|lowbeam|dippedbeam|fernlicht|abblendlicht|parkinglight|sidelight',
    'MSA': r'msaavail|msainhibit|msastatus|stopinhibit|startstop|stopstart|preventstop|msareason',
    'SETUP': r'(steering|damper|suspension|transmission|engine|servotronic).*(mode|setting|characteristic)'
}
BLOCK = re.compile('command|request|write|profile|address|identity|location|positiongps|diagnostic|faultcode|history|authentication|vinNumber|counter|checksum|configuration', re.I)

def setup_candidate(iface, path, enum):
    # Some units use German member names, or enums nested in driving-mode backchannels.
    if re.search('target|request|possible|supported|default|memory|previous|button|available|serial|counter|vinNumber|location|address',path,re.I):
        return False
    unit = re.search(r'FES|MDrive|DrivingExperience|Efficiencytainment|chassis|drivingexcitement|Drivetrain',iface,re.I)
    part = re.search(r'steering|servotronic|lenkung|gearbox|transmission|getriebe|drivelogic|schalt|damper|damping|suspension|daempfer|fahrwerk|engine|motor|antrieb|drivetrain|powertrain|chassis|acceleratorPedal|EDC',path,re.I)
    data = re.search(r'individual|setting|characteristic|configuration|backchannel|fahrmodus|drivingmode|mode|sport|kennlinie|programme|driveStrategy',path,re.I)
    levels = isinstance(enum,dict) and any(re.search('comfort|komfort|sport|efficient',str(k),re.I) for k in enum)
    return bool((unit and (levels or (part and data))) or (part and levels) or (part and re.search('individual',path,re.I)))

def discover(spec, db):
    types = db.get('datatypes', {})
    found, counts = [], {}
    def walk(ref, path, depth):
        if depth > 5 or BLOCK.search(path.replace('Configuration','').replace('configuration','')):
            return
        d = types.get(ref, {})
        if d.get('members') or d.get('extends') or d.get('dataRef'):
            for child in d.get('members', []):
                yield from walk(child.get('dataRef'), path + '.' + child['name'], depth+1)
            for key in ('extends','dataRef'):
                if d.get(key):
                    yield from walk(d[key], path, depth+1)
        elif d.get('type') not in ('array','map','string','union'):
            yield path, d.get('items', {}) if d.get('type') == 'enum' else {}

    for iface,unit in sorted(db.get('interfaces', {}).items()):
        if not iface.startswith('de.bmw.') or BLOCK.search(iface):
            continue
        ids = sorted(db.get('instanceIDs', {}).get(iface) or {})
        fields = unit.get('fields') or {}
        if iface=='de.bmw.dass.GapVehicleAhead' and ids and iface in spec['signals']:
            spec['signals'][iface]['_instances']='1' if '1' in ids else ids[0]
        if not ids or not isinstance(fields,dict):
            continue
        for name,field in sorted(fields.items()):
            if not isinstance(field,dict) or re.match('set|control|trigger|reset|activate',name,re.I):
                continue
            access = ('r' if field.get('getter') else '') + ('s' if field.get('notifier') else '')
            if not access or not re.fullmatch(r'[A-Za-z_][A-Za-z_0-9]*',name):
                continue
            for path,enum in walk(field.get('dataRef'),name,0):
                group = next((g for g,rx in RULES.items() if re.search(rx,path,re.I)),None)
                if setup_candidate(iface,path,enum):
                    group='SETUP'
                if not group or counts.get(group,0)>=(40 if group=='SETUP' else 12) or len(found)>=88:
                    continue
                if re.search(r'crc|counter|reserved|timestamp|invalidflag|serial|identification',path,re.I):
                    continue
                entry = spec['signals'].setdefault(iface,{'_optional':'Optional status field','_instances':'1' if '1' in ids else ids[0]})
                entry.setdefault(name,access)
                counts[group]=counts.get(group,0)+1
                found.append(dict(group=group,iface=iface,field=name,path=path.split('.')[1:],enum=enum))
    return found

def prepare(spec, path):
    if not os.path.isfile(path):
        return []
    with open(path,encoding='utf-8') as f:
        return discover(spec,json.load(f))
