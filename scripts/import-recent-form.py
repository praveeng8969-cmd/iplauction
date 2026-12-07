"""Build recent IPL form from Cricsheet IPL JSON and Register CSV downloads.

Usage: python scripts/import-recent-form.py ipl_json.zip people.csv names.csv
Run from the repository root and redirect stdout to public/recent-form.js.
Pass a fourth argument (for example, 2026) to export one complete season instead.
"""

import csv
import json
import re
import sys
import unicodedata
import zipfile
from collections import defaultdict
from pathlib import Path


def key(name):
    return re.sub(r'[^a-z0-9]', '', unicodedata.normalize('NFKD', name).lower())


season = sys.argv[4] if len(sys.argv) > 4 else None

dismissals = {'bowled', 'caught', 'caught and bowled', 'lbw', 'stumped', 'hit wicket'}
appearances = defaultdict(list)
with zipfile.ZipFile(sys.argv[1]) as archive:
    for filename in archive.namelist():
        if not filename.endswith('.json'):
            continue
        match = json.loads(archive.read(filename))
        info = match['info']
        people = info['registry']['people']
        date = info['dates'][0]
        figures = {people[name]: [0] * 6 for squad in info['players'].values() for name in squad}
        played = False
        for innings in match['innings']:
            if innings.get('super_over'):
                continue
            for over in innings['overs']:
                for ball in over['deliveries']:
                    played = True
                    batter = figures.setdefault(people[ball['batter']], [0] * 6)
                    bowler = figures.setdefault(people[ball['bowler']], [0] * 6)
                    extras = ball.get('extras', {})
                    batter[0] += ball['runs']['batter']
                    batter[1] += 'wides' not in extras
                    bowler[4] += 'wides' not in extras and 'noballs' not in extras
                    bowler[5] += ball['runs']['total'] - sum(
                        extras.get(kind, 0) for kind in ['byes', 'legbyes', 'penalty'])
                    for wicket in ball.get('wickets', []):
                        bowler[3] += wicket['kind'] in dismissals
                        if wicket['kind'] != 'retired hurt':
                            figures.setdefault(people[wicket['player_out']], [0] * 6)[2] += 1
        if played:
            for identifier, stats in figures.items():
                appearances[identifier].append((date, int(Path(filename).stem), stats))

names = defaultdict(set)
for filename in sys.argv[2:4]:
    with open(filename, encoding='utf-8') as file:
        for row in csv.DictReader(file):
            if row['identifier'] not in appearances:
                continue
            for name in [row['name'], row.get('unique_name', '')]:
                if name:
                    names[key(name)].add(row['identifier'])

aliases = {
    'mohammadwaqarsalamkheil': 'Waqar Salamkheil', 'deepakhooda': 'DJ Hooda',
    'sarfarazkhan': 'SN Khan', 'matheeshapathirana': 'M Pathirana', 'rahulchahar': 'RD Chahar',
    'maheeshtheekshana': 'M Theekshana', 'mayankagarawal': 'MA Agarwal',
    'rahultripathi': 'RA Tripathi', 'jacobduffy': 'JA Duffy', 'matthenry': 'MJ Henry',
    'spencerjohnson': 'SH Johnson',

}
modules = ['active-players.js', 'ranked-players.js', 'players.js', 'experienced.js', 'custom-players.js']
rows = {}
for module in modules:
    for line in (Path('public') / module).read_text().splitlines():
        if line.lstrip().startswith('["'):
            row = json.loads(line.strip().rstrip(','))
            rows.setdefault(key(row[0]), row)

if season:
    mock_source = Path('public/mock-auction.js').read_text()
    for line in mock_source.splitlines():
        if line.lstrip().startswith('["'):
            row = json.loads(line.strip().rstrip(','))
            rows.setdefault(key(row[0]), row)
        elif re.match(r'^  [A-Z]{3}:', line):
            _, squad = json.loads(line.split(':',1)[1].strip().rstrip(','))
            for name in squad:
                name = name.rstrip('*')
                rows.setdefault(key(name), [name,None,None,None,None,None,None])

recent = {}
unmatched = []
for name, row in rows.items():
    identifiers = names[key(aliases.get(name, name))]
    if len(identifiers) != 1 and len(row) > 6 and row[6]:
        candidates = identifiers or appearances.keys()
        matches = {identifier for identifier in candidates
                   if len((sample := [stats for date, _, stats in appearances[identifier]
                                      if '2022' <= date[:4] <= '2026'])) == row[6][0]
                   and [sum(column) for column in zip(*sample)] == row[6][1:]}
        if len(matches) == 1:
            identifiers = matches
    if len(identifiers) != 1:
        if len(row) > 6 and row[6]:
            unmatched.append(row[0])
        continue
    matches = sorted(appearances[next(iter(identifiers))])
    matches = [entry for entry in matches if entry[0][:4] == season] if season else matches[-10:]
    if not matches:
        continue
    figures = [len(matches), *(sum(column) for column in zip(*(stats for _, _, stats in matches)))]
    recent[name] = figures if season else [matches[0][0], matches[-1][0], *figures]

if season:
    variants = {
        'mohdarshadkhan': 'arshadkhan', 'varunchakaravarthy': 'varunchakravarthy',
        'smaranravichandran': 'smaranravichandaran', 'yudhvirsingh': 'yudhvircharak',
        'lungisaningidi': 'lungingidi', 'amanraoperala': 'amanrao',
        'vaibhavsooryavanshi': 'vaibhavsuryavanshi', 'mohammedshami': 'mohammadshami',
    }
    for name, alternate in variants.items():
        if name not in recent and alternate in recent:
            recent[name] = recent[alternate]

print('Players with recorded form:', len(recent), file=sys.stderr)
print('Unmatched players with historical aggregates:', ', '.join(unmatched), file=sys.stderr)
if season:
    print('// IPL ' + season + ' season aggregates from Cricsheet. See README for source and refresh command.')
    print('export const seasonForm = {')
else:
    print('// Last 10 IPL appearances from Cricsheet. See README for source and refresh command.')
    print('export const recentForm = {')
for name, stats in sorted(recent.items()):
    print('  ' + json.dumps(name) + ': ' + json.dumps(stats, separators=(',', ':')) + ',')
print('};')
