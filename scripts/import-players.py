"""Build the IPL player module from pdftotext -layout output and Cricsheet downloads."""
import csv
import json
import re
import sys
import unicodedata
import zipfile
from collections import defaultdict
from pathlib import Path

source = Path(sys.argv[1])
row = re.compile(r'^\s*(\d+)\s+(\d+)\s+(\w+)\s+(.+?)\s+\d{2}/\d{2}/\d{4}\s+\d+\s+(BATTER|BOWLER|WICKETKEEPER|ALL-ROUNDER)\b')
roles = {'BATTER':'Batter','BOWLER':'Bowler','WICKETKEEPER':'Wicketkeeper','ALL-ROUNDER':'All-rounder'}

def key(name):
    return re.sub(r'[^a-z0-9]', '', unicodedata.normalize('NFKD', name).lower())

stats = defaultdict(lambda:[0]*7)
seasons = set()
with zipfile.ZipFile(source/'ipl.zip') as archive:
    for filename in archive.namelist():
        if not filename.endswith('.json'):
            continue
        match = json.loads(archive.read(filename))
        info = match['info']
        year = int(info['dates'][0][:4])
        if not 2022 <= year <= 2026:
            continue
        seasons.add(year)
        ids = info['registry']['people']
        for name in {name for squad in info['players'].values() for name in squad}:
            stats[ids[name]][0] += 1
        for innings in match['innings']:
            if innings.get('super_over'):
                continue
            for over in innings['overs']:
                for delivery in over['deliveries']:
                    batter = stats[ids[delivery['batter']]]
                    bowler = stats[ids[delivery['bowler']]]
                    extras = delivery.get('extras',{})
                    runs = delivery['runs']
                    batter[1] += runs['batter']
                    batter[2] += int('wides' not in extras)
                    bowler[5] += int('wides' not in extras and 'noballs' not in extras)
                    bowler[6] += runs['total'] - extras.get('byes',0) - extras.get('legbyes',0) - extras.get('penalty',0)
                    for wicket in delivery.get('wickets',[]):
                        kind = wicket['kind']
                        if kind in {'bowled','caught','caught and bowled','lbw','stumped','hit wicket'}:
                            bowler[4] += 1
                        if kind != 'retired hurt':
                            stats[ids[wicket['player_out']]][3] += 1

names = defaultdict(set)
for filename in ['people.csv','names.csv']:
    with (source/filename).open() as fp:
        for person in csv.DictReader(fp):
            names[key(person['name'])].add(person['identifier'])
            if person.get('unique_name'):
                names[key(person['unique_name'])].add(person['identifier'])

aliases = {
    'mohammadwaqarsalamkheil':'Waqar Salamkheil', 'deepakhooda':'DJ Hooda',
    'sarfarazkhan':'SN Khan', 'matheeshapathirana':'M Pathirana', 'rahulchahar':'RD Chahar',
    'maheeshtheekshana':'M Theekshana', 'mayankagarawal':'MA Agarwal', 'rahultripathi':'RA Tripathi',
    'jacobduffy':'JA Duffy','matthenry':'MJ Henry','spencerjohnson':'SH Johnson',
}
players = []
for line in (source/'list.txt').read_text().splitlines():
    match = row.search(line)
    if not match:
        continue
    number,_,group,columns,role = match.groups()
    first,last,country,*_ = re.split(r'\s{2,}',columns.strip())
    name = first+' '+last
    price = re.search(r'(?:Uncapped|Capped|Associate)\s+(\d+)\b',line,re.I)
    assert price, line
    candidate = key(name)
    identifiers = {identity for identity in names[key(aliases.get(candidate,name))] if stats[identity][0]}
    summary = stats[next(iter(identifiers))] if len(identifiers) == 1 else None
    players.append([name,country,roles[role],int(price[1]),first[0]+last[0],group,summary])

assert len(players) == 369 and len({player[0] for player in players}) == 369
print('Seasons:',sorted(seasons),'Players:',len(players),'Matched IPL stats:',sum(p[-1] is not None for p in players),file=sys.stderr)
print('// IPL auction list and Cricsheet IPL 2022–26 aggregates. See README for source links.')
print('export const auctionPlayers = [')
for player in players:
    print('  '+json.dumps(player,ensure_ascii=False,separators=(',',':'))+',')
print('];')
