"""Combine the supplied slot sheet with existing IPL records and fill its 21 unknown rows."""
import contextlib
import csv
import io
import json
import runpy
import sys
import zipfile
from pathlib import Path

folder = Path(sys.argv[1])
root = Path(__file__).resolve().parent.parent
with contextlib.redirect_stdout(io.StringIO()):
    source = runpy.run_path(str(root/'scripts/import-players.py'))
stats,key,names,stat_aliases,old_rows = (source[k] for k in ['stats','key','names','aliases','players'])
with (folder/'dim.csv').open() as fp:
    dim = {key(r['name']):r for r in csv.DictReader(fp)}
with (folder/'squads2026.csv').open() as fp:
    squad = {key(r['player']):r for r in csv.DictReader(fp)}
old = {key(row[0]):row for row in old_rows}
aliases = {
    'vaibhavsuryavanshi':'Vaibhav Sooryavanshi','harnoorpannu':'Harnoor Singh',
    'smaranravichandaran':'Ravichandran Smaran','rajangadbawa':'Raj Bawa',
    'mohammadsiraj':'Mohammed Siraj','gurnoorsinghbrar':'Gurnoor Brar',
    'vyshakvijaykumar':'Vijaykumar Vyshak','yudhvircharak':'Yudhvir Singh',
    'rasikhdar':'Rasikh Salam','rsaikishore':'Sai Kishore',
    'abhishekporel':'Abishek Porel','shahrukhkhan':'M Shahrukh Khan',
    'amghazanfar':'Allah Ghazanfar','ravichandranashwin':'Ravi Ashwin',
    'hrithikshokeen':'HR Shokeen','mohammadshami':'Mohammed Shami','praveendubey':'Pravin Dubey',
}
india = set(map(key,['Abishek Porel','T Natarajan','M Shahrukh Khan','Devdutt Padikkal','Ayush Mhatre','Shivam Dube','Piyush Chawla','Ravichandran Ashwin','Karn Sharma','Shams Mulani','Hrithik Shokeen','Mayank Agarwal','Amit Mishra']))
overseas = set(map(key,['Allah Ghazanfar','Moeen Ali','Glenn Maxwell','Adil Rashid','Adam Zampa','Keshav Maharaj','Tabraiz Shamsi','Mujeeb Ur Rahman','Maheesh Theekshana']))
franchises = dict(zip([
    'Chennai Super Kings','Mumbai Indians','Royal Challengers Bengaluru','Kolkata Knight Riders','Sunrisers Hyderabad',
    'Delhi Capitals','Punjab Kings','Rajasthan Royals','Gujarat Titans','Lucknow Super Giants'
],['CSK','MI','RCB','KKR','SRH','DC','PBKS','RR','GT','LSG']))
franchises.update({'Royal Challengers Bangalore':'RCB','Kings XI Punjab':'PBKS','Delhi Daredevils':'DC'})
role_for = {'BAT':'Batter','WK':'Wicketkeeper','AR':'All-rounder','FAST':'Fast bowler','SPIN':'Spin bowler'}

def profile_key(name):
    named = key(name)
    return key(aliases.get(named,name)) if key(aliases.get(named,name)) in dim else named

def stat_line(name,profile=None):
    if profile and profile['cricsheet_player_id'] and stats[profile['cricsheet_player_id']][0]:
        return stats[profile['cricsheet_player_id']]
    search = key(stat_aliases.get(key(name),aliases.get(key(name),name)))
    matches = [pid for pid in names[search] if stats[pid][0]]
    return stats[matches[0]] if len(matches) == 1 else None

def profile_role(profile,record):
    text = profile['role'].lower()
    if 'keeper' in text: return 'Wicketkeeper'
    if 'rounder' in text: return 'All-rounder'
    if 'bowler' in text: return 'Bowler'
    if 'batter' in text: return 'Batter'
    return record[2] if record else 'Batter'

def nation(record,profile_name,original,code):
    row = squad.get(profile_name) or squad.get(original)
    if record:
        return record[1]
    if row:
        return 'India' if row['nationality']=='Indian' else 'Overseas'
    if profile_name in india: return 'India'
    if profile_name in overseas: return 'Overseas'
    if code.startswith('U'): return 'India'
    raise ValueError('Check nationality for ' + original)

input_rows = [line.split('|') for line in (root/'data/auction-slots.tsv').read_text().splitlines()]
assert len(input_rows) == 250
replacements = {
    48:'Dewald Brevis',81:'Cameron Green',86:'Rahul Tewatia',94:'Glenn Maxwell',
    125:'Dasun Shanaka',127:'Moeen Ali',211:'Adam Zampa',213:'Rachin Ravindra',
    214:'Nishant Sindhu',219:'Adil Rashid',228:'Keshav Maharaj',230:'Amit Mishra',
    236:'Mujeeb Ur Rahman',237:'Ravichandran Ashwin',238:'Maheesh Theekshana',
    239:'Karn Sharma',240:'Shams Mulani',241:'Faf du Plessis',242:'Mayank Agarwal',
    243:'Piyush Chawla',244:'Hrithik Shokeen'
}
overseas.add(key('Faf du Plessis'))

last_team = {}
with zipfile.ZipFile(folder/'ipl.zip') as archive:
    for filename in archive.namelist():
        if not filename.endswith('.json'): continue
        info = json.loads(archive.read(filename))['info']
        day = info['dates'][0]
        if day < '2022': continue
        for team, roster in info['players'].items():
            for player_name in roster:
                identity = info['registry']['people'][player_name]
                if identity not in last_team or last_team[identity][0] < day:
                    last_team[identity] = day,franchises[team]

out = []
filled = []
for index,(code,name,price,team) in enumerate(input_rows):
    if name == '?':
        name=replacements[index+1]
        p=dim.get(profile_key(name))
        matches=[pid for pid in names[key(stat_aliases.get(key(name),aliases.get(key(name),name)))] if stats[pid][0]]
        team=franchises[p['team']] if p else last_team[matches[0]][1] if len(matches) == 1 else ''
        assert stat_line(name,p),name
        filled.append((index+1,code,name,team))
    original=key(name)
    ident=profile_key(name)
    p=dim.get(ident,{})
    auction=old.get(original) or old.get(ident)
    record=stat_line(p.get('name',name),p) or (auction and auction[6])
    country=nation(auction,ident,original,code)
    role=profile_role(p,auction) if code=='MARQ' else role_for[code.removeprefix('U')]
    initials=''.join(word[0] for word in name.split()[:2])
    out.append([name,country,role,int(price),initials,f'Set {index//25+1:02}',record,code,team])

assert len({key(p[0]) for p in out}) == 250
print('Filled rows:',*filled,sep='\n',file=sys.stderr)
print('Players with match records:',sum(bool(p[6]) for p in out),file=sys.stderr)
print('// Supplied price sheet and IPL match records. See README for sources.')
print('export const customPlayers = [')
for player in out:
    print('  '+json.dumps(player,ensure_ascii=False,separators=(',',':'))+',')
print('];')
