"""Refresh the NHTSA vPIC suggestion index. Use --source-dir to reuse downloaded API files."""
import argparse
import csv
import io
import json
import re
import unicodedata
from pathlib import Path
from urllib.parse import quote
from urllib.request import urlopen

API = 'https://vpic.nhtsa.dot.gov/api/vehicles'
VEHICLES = ('Passenger Car', 'Multipurpose Passenger Vehicle', 'Truck', 'Bus', 'Motorcycle', 'Incomplete Vehicle')
ROOT = Path(__file__).resolve().parent.parent


def read_api(directory, filename, url):
    if directory:
        return (directory / filename).read_text(encoding='utf-8-sig')
    with urlopen(url, timeout=50) as response:
        return response.read().decode('utf-8-sig')


def key(text):
    ascii_text = unicodedata.normalize('NFKD', text).encode('ascii', 'ignore').decode('ascii').lower()
    return re.sub(r'[^a-z0-9]', '', ascii_text)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source-dir', type=Path)
    args = parser.parse_args()

    makes = {}
    for vehicle_type in VEHICLES:
        filename = 'vpic-' + vehicle_type.replace(' ', '-') + '.json'
        response = read_api(args.source_dir, filename, API + f'/GetMakesForVehicleType/{quote(vehicle_type)}?format=json')
        for row in json.loads(response)['Results']:
            makes.setdefault(int(row['MakeId']), set()).add(vehicle_type)

    models = read_api(args.source_dir, 'vpic-models.csv', API + '/GetModelsForMakeId/0?format=csv')
    indexed = {}
    for row in csv.DictReader(io.StringIO(models)):
        types = makes.get(int(row['make_id']))
        name, model = row['make_name'].strip(), row['model_name'].strip()
        make_key, model_key = key(name), key(model)
        if not types or not make_key or not model_key or make_key == model_key:
            continue
        # A make with only passenger-car models still has multiple body styles.
        hint = 'motorcycle' if types == {'Motorcycle'} else ''
        group = indexed.setdefault(make_key, [name, hint, {}])
        if group[1] != hint:
            group[1] = ''
        group[2].setdefault(model_key, model)

    catalog = {
        make: [name, hint, sorted(models.values(), key=str.casefold)]
        for make, (name, hint, models) in sorted(indexed.items())
    }
    out = ROOT / 'public' / 'web' / 'web-assets' / 'vehicle-index.json'
    out.write_text(json.dumps(catalog, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    print(f"{len(catalog)} makes; {sum(len(entry[2]) for entry in catalog.values())} make-model pairs; {out.stat().st_size} bytes")


if __name__ == '__main__':
    main()
