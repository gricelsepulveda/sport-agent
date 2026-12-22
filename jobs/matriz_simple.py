"""Estimación plana (línea recta × 1,3 ÷ velocidad), solo para comparar con r5py."""
import json
import math
import pathlib

RAIZ = pathlib.Path(__file__).resolve().parent.parent
DESVIO, KMH, FIJO = 1.3, {"pie": 4.5, "auto": 25, "tp": 15}, {"pie": 0, "auto": 0, "tp": 8}


def km(a, b):
    f1, f2 = math.radians(a["lat"]), math.radians(b["lat"])
    h = (math.sin((f2 - f1) / 2) ** 2
         + math.cos(f1) * math.cos(f2) * math.sin(math.radians(b["lon"] - a["lon"]) / 2) ** 2)
    return 2 * 6371.0088 * math.asin(math.sqrt(h))


t = json.loads((RAIZ / "data/tiempos.json").read_text())
celdas = {c["id"]: c for c in json.loads((RAIZ / "data/celdas.json").read_text())["celdas"]}
recintos = {r["id"]: r for r in json.loads((RAIZ / "data/recintos.json").read_text())}
minutos = {}
for modo in t["modos"]:
    m = [[round(km(celdas[c], recintos[r]) * DESVIO / KMH[modo] * 60 + FIJO[modo]) for r in t["recintos"]] for c in t["celdas"]]
    m = [[v if v <= t["corte_min"] else None for v in fila] for fila in m]
    minutos[modo] = {f: m for f in t["franjas"]}
(RAIZ / "data/tiempos_simple.json").write_text(json.dumps({**t, "minutos": minutos}, separators=(",", ":")) + "\n")
