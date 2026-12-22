"""Índice de calles y números para ubicar direcciones sin depender de un buscador externo.

Usa las direcciones numeradas de OpenStreetMap dentro de las celdas con cobertura.
Donde el mapa trae la calle pero no sus números, prolonga la numeración hasta el extremo del trazado.
Salida `data/calles.json`: {calle: [[número, lat, lon], ...]}; un 1 al final marca un extremo estimado. Sin nombres de personas ni de locales.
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


def extremo(filas, vertices, alza):
    """Número estimado para el final del trazado, a un lado de los números conocidos; None si no es claro."""
    orden = filas[::-1] if alza else filas
    n0, y0, x0 = orden[0]
    ref = [f for f in orden if 100 <= abs(f[0] - n0) <= 600]
    if not ref:
        return None
    n1, y1, x1 = ref[-1]
    dy, dx = (y0 - y1) * 111_000, (x0 - x1) * 92_600
    largo = (dx * dx + dy * dy) ** 0.5
    metros_por_numero = largo / abs(n1 - n0)
    if not 0.5 <= metros_por_numero <= 2:
        return None
    mejor = None
    for y, x in vertices:
        vy, vx = (y - y0) * 111_000, (x - x0) * 92_600
        avance, desvio = (vx * dx + vy * dy) / largo, abs(vx * dy - vy * dx) / largo
        if 60 < avance <= 500 and desvio <= 100 and (mejor is None or avance > mejor[0]):
            mejor = (avance, y, x)
    if mejor is None:
        return None
    numero = round(n0 + (1 if alza else -1) * mejor[0] / metros_por_numero)
    return [numero, round(mejor[1], 5), round(mejor[2], 5), 1] if numero > 0 else None


def prolongar(filas, vertices):
    if len(filas) < 5:
        return filas
    a, b = extremo(filas, vertices, False), extremo(filas, vertices, True)
    return ([a] if a else []) + filas + ([b] if b else [])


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

trazado = defaultdict(set)
with tempfile.TemporaryDirectory() as tmp:
    pbf, geo = f"{tmp}/v.osm.pbf", f"{tmp}/v.geojsonseq"
    subprocess.run(["osmium", "tags-filter", str(PBF), "w/highway", "-o", pbf], check=True)
    subprocess.run(["osmium", "export", pbf, "-f", "geojsonseq", "-x", "print_record_separator=false",
                    "--geometry-types=linestring", "-o", geo], check=True)
    for linea in open(geo):
        f = json.loads(linea)
        if f["properties"].get("name") in puntos:
            for x, y in f["geometry"]["coordinates"]:
                if h3.latlng_to_cell(y, x, 9) in celdas:
                    trazado[f["properties"]["name"]].add((y, x))

calles = {}
quitados = 0
for calle in sorted(puntos):
    filas = []
    for numero, ps in sorted(puntos[calle].items()):
        # Si el número se repite dentro y fuera de la comuna, vale el de la comuna.
        ps = [p for p in ps if not p[0]] or ps
        filas.append([numero, round(median(p[1] for p in ps), 5), round(median(p[2] for p in ps), 5)])
    limpias = coherentes(filas)
    quitados += len(filas) - len(limpias)
    calles[calle] = prolongar(limpias, sorted(trazado[calle]))

(RAIZ / "data/calles.json").write_text(
    "{\n" + ",\n".join(f"{json.dumps(c, ensure_ascii=False)}:{json.dumps(f, separators=(',', ':'))}"
                       for c, f in calles.items()) + "\n}\n")
ruta = RAIZ / "data/metadata.json"
m = json.loads(ruta.read_text())
m["calles"] = {"fuente": "OpenStreetMap, el mismo extracto de los tiempos de viaje",
               "calles": len(calles), "numeros": sum(len(r) == 3 for f in calles.values() for r in f), "descartados": quitados,
               "extremos_estimados": sum(len(r) == 4 for f in calles.values() for r in f)}
ruta.write_text(json.dumps(m, ensure_ascii=False, indent=2) + "\n")
print(m["calles"])

# Comprobación: ocultar los primeros números de cada calle y ver cuánto se aleja la prolongación del lugar real.
prolongada, cercana = [], []
for calle, todas in calles.items():
    reales = [r for r in todas if len(r) == 3]
    for filas, alza in ((reales, False), (reales[::-1], True)):
        ocultas = [f for f in filas if abs(f[0] - filas[0][0]) <= 300]
        resto = sorted(filas[len(ocultas):])
        fin = extremo(resto, sorted(trazado[calle]), alza) if len(resto) >= 5 else None
        if not fin:
            continue
        borde = resto[-1] if alza else resto[0]
        for n, y, x in ocultas:
            t = (n - borde[0]) / (fin[0] - borde[0]) if fin[0] != borde[0] else 2
            if 0 <= t <= 1:
                ey, ex = borde[1] + t * (fin[1] - borde[1]), borde[2] + t * (fin[2] - borde[2])
                for lista, (py, px) in ((prolongada, (ey, ex)), (cercana, borde[1:])):
                    lista.append((((py - y) * 111_000) ** 2 + ((px - x) * 92_600) ** 2) ** 0.5)
for nombre, d in (("prolongando la calle", sorted(prolongada)), ("usando el número más cercano", sorted(cercana))):
    print(f"{nombre}: {len(d)} casos, error mediano {median(d):.0f} m, 9 de cada 10 bajo {d[int(len(d) * 0.9)]:.0f} m")
