"""Índice de calles y números para ubicar direcciones sin depender de un buscador externo.

Usa las direcciones numeradas de OpenStreetMap dentro de las celdas con cobertura.
Salida `data/calles.json`: {calle: [[número, lat, lon], ...]}, sin nombres de personas ni de locales.
"""
import json
import pathlib
import re
import subprocess
import tempfile
from collections import defaultdict
from statistics import median

import h3
from shapely.geometry import shape

RAIZ = pathlib.Path(__file__).resolve().parent.parent
PBF = RAIZ / "data/raw/santiago.osm.pbf"



def coherentes(filas):
    """Quita los números mal puestos en el mapa: lejos de la mediana de sus 6 vecinos de numeración."""
    if len(filas) < 5:
        return filas
    buenas = []
    for i, f in enumerate(filas):
        ini = min(max(0, i - 3), len(filas) - min(7, len(filas)))
        vecinos = [v for j, v in enumerate(filas[ini:ini + 7], ini) if j != i and abs(v[0] - f[0]) <= 400]
        if len(vecinos) >= 3:
            dy = (f[1] - median(v[1] for v in vecinos)) * 111_000
            dx = (f[2] - median(v[2] for v in vecinos)) * 92_600
            if (dx * dx + dy * dy) ** 0.5 > 600:
                continue
        buenas.append(f)
    return buenas


celdas = {c["id"]: c["borde"] for c in json.loads((RAIZ / "data/celdas.json").read_text())["celdas"]}
puntos = defaultdict(lambda: defaultdict(list))
with tempfile.TemporaryDirectory() as tmp:
    pbf, geo = f"{tmp}/d.osm.pbf", f"{tmp}/d.geojsonseq"
    subprocess.run(["osmium", "tags-filter", str(PBF), "nwr/addr:housenumber", "-o", pbf], check=True)
    subprocess.run(["osmium", "export", pbf, "-f", "geojsonseq", "-x", "print_record_separator=false",
                    "-o", geo], check=True)
    for linea in open(geo):
        f = json.loads(linea)
        calle = (f["properties"].get("addr:street") or "").strip()
        numero = re.match(r"\s*(\d{1,5})\b", f["properties"].get("addr:housenumber", ""))
        if not calle or not numero or int(numero[1]) == 0:
            continue
        p = shape(f["geometry"]).representative_point()
        celda = h3.latlng_to_cell(p.y, p.x, 9)
        if celda in celdas:
            puntos[calle][int(numero[1])].append((celdas[celda], p.y, p.x))

calles = {}
quitados = 0
for calle in sorted(puntos):
    filas = []
    for numero, ps in sorted(puntos[calle].items()):
        # Si el número se repite dentro y fuera de la comuna, vale el de la comuna.
        ps = [p for p in ps if not p[0]] or ps
        filas.append([numero, round(median(p[1] for p in ps), 5), round(median(p[2] for p in ps), 5)])
    calles[calle] = coherentes(filas)
    quitados += len(filas) - len(calles[calle])

(RAIZ / "data/calles.json").write_text(
    "{\n" + ",\n".join(f"{json.dumps(c, ensure_ascii=False)}:{json.dumps(f, separators=(',', ':'))}"
                       for c, f in calles.items()) + "\n}\n")
ruta = RAIZ / "data/metadata.json"
m = json.loads(ruta.read_text())
m["calles"] = {"fuente": "OpenStreetMap, el mismo extracto de los tiempos de viaje",
               "calles": len(calles), "numeros": sum(map(len, calles.values())), "descartados": quitados}
ruta.write_text(json.dumps(m, ensure_ascii=False, indent=2) + "\n")
print(m["calles"])
