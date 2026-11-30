"""Vrais prix du jour pour les captures du README : YGOPRODeck (cartes de la
fixture E2E) et Scryfall (échantillon Magic des tests). Écrit le fichier donné
en argument (README_PRICES de e2e/screens/readme.spec.ts). Utilise curl.

    python3 scripts/readme-prices.py /tmp/prices.json
"""
import json, subprocess, sqlite3, pathlib, sys

REPO = pathlib.Path(__file__).resolve().parent.parent
OUT = sys.argv[1] if len(sys.argv) > 1 else 'prices.json'

def curl(args):
    return json.loads(subprocess.run(['curl', '-s', '--fail', *args], check=True, capture_output=True).stdout)

def num(v):
    try:
        n = float(v)
        return round(n, 2) if n > 0 else None
    except (TypeError, ValueError):
        return None

db = sqlite3.connect(REPO / 'e2e/fixtures/cards-ygo.test.db')
ids = [r[0] for r in db.execute('select id from cards')]
ygo = []
for i in range(0, len(ids), 40):
    data = curl([f'https://db.ygoprodeck.com/api/v7/cardinfo.php?id={",".join(ids[i:i+40])}'])['data']
    for c in data:
        p = (c.get('card_prices') or [{}])[0]
        if num(p.get('cardmarket_price')): ygo.append(dict(cardId=str(c['id']), currency='eur', normal=num(p['cardmarket_price']), foil=None, source='cardmarket'))
        if num(p.get('tcgplayer_price')): ygo.append(dict(cardId=str(c['id']), currency='usd', normal=num(p['tcgplayer_price']), foil=None, source='tcgplayer'))

sample = [json.loads(l) for l in open(REPO / 'app/test/unit/fixtures/scryfall-sample.jsonl') if l.strip()]
body = json.dumps({'identifiers': [{'id': c['id']} for c in sample]})
data = curl(['-X', 'POST', 'https://api.scryfall.com/cards/collection', '-H', 'Content-Type: application/json',
             '-H', 'Accept: application/json', '-A', 'card-manager-readme/1.0', '--data', body])['data']
mtg = []
for c in data:
    p = c.get('prices') or {}
    if num(p.get('usd')) or num(p.get('usd_foil')): mtg.append(dict(cardId=c['id'], currency='usd', normal=num(p.get('usd')), foil=num(p.get('usd_foil')), source='tcgplayer'))
    if num(p.get('eur')) or num(p.get('eur_foil')): mtg.append(dict(cardId=c['id'], currency='eur', normal=num(p.get('eur')), foil=num(p.get('eur_foil')), source='cardmarket'))
json.dump({'ygo': ygo, 'mtg': mtg}, open(OUT, 'w'))
print(f'{OUT} : {len(ygo)} prix Yu-Gi-Oh!, {len(mtg)} prix Magic')
