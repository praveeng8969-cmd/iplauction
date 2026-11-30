"""Generate ten 25-player sets from IPL squad profiles and Cricsheet match records."""
import contextlib
import csv
import io
import json
import runpy
import sys
from pathlib import Path

folder = Path(sys.argv[1])
with contextlib.redirect_stdout(io.StringIO()):
    source = runpy.run_path(str(Path(__file__).with_name('import-players.py')))
stats, names, key, aliases, old = (source[name] for name in ['stats','names','key','aliases','players'])

def resolve(name):
    candidates = {i for i in names[key(aliases.get(key(name),name))] if stats[i][0]}
    return next(iter(candidates)) if len(candidates) == 1 else None

with (folder/'squads2026.csv').open() as file:
    countries = {key(row['player']):'India' if row['nationality']=='Indian' else 'Overseas' for row in csv.DictReader(file)}
countries.update(dict.fromkeys([
    'abishekporel','tnatarajan','mshahrukhkhan','devduttpadikkal','ayushmhatre','shivamdube',
],'India'))

profiles = {}
for player in old:
    identity = resolve(player[0])
    if identity:
        profiles[identity] = player[:3]

with (folder/'dim.csv').open() as file:
    for row in csv.DictReader(file):
        identity = row['cricsheet_player_id'] or resolve(row['name'])
        if not identity or not stats[identity][0]:
            continue
        label = row['role'].lower()
        role = ('Wicketkeeper' if 'keeper' in label else 'All-rounder' if 'rounder' in label else
                'Bowler' if 'bowler' in label else 'Batter' if 'batter' in label else None)
        country = profiles.get(identity,[None,countries.get(key(row['name']))])[1]
        if role and country:
            profiles[identity] = [row['name'],country,role]

def importance(identity):
    matches,runs,_,_,wickets,_,_ = stats[identity]
    return runs + wickets * 23 + matches * 4

eligible = [id for id in profiles if stats[id][2] or stats[id][5]]
selected = sorted(eligible,key=lambda id:(-importance(id),profiles[id][0]))[:250]
assert len(selected)==250

print('// Experienced IPL pool · Cricsheet 2022–2026 · see README.')
print('export const experiencedPlayers = [')
for index,identity in enumerate(selected):
    name,country,role = profiles[identity]
    initials = ''.join(word[0] for word in name.split()[:2])
    reserve = [200,200,150,150,100,100,75,75,50,30][index//25]
    row = [name,country,role,reserve,initials,f'Set {index//25+1:02}',stats[identity]]
    print('  '+json.dumps(row,ensure_ascii=False,separators=(',',':'))+',')
print('];')
