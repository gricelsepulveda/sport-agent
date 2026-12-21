"""Paso 4: matriz de tiempos puerta a puerta con r5py (motor R5 de Conveyal).

Requiere Java 21 (JAVA_HOME) y, en data/raw/: santiago.osm.pbf y gtfs_dtpm.zip.

    python jobs/matriz_r5py.py --procesos 4

El GTFS de DTPM define los servicios por frecuencia, así que R5 simula muchas salidas
posibles y toma la mediana. Es lento y usa un solo hilo, por eso los orígenes se reparten
en partes que corren en procesos separados y quedan en data/raw/partes/ (reanudable).
"""
import argparse
import datetime as dt
import hashlib
import json
import os
import pathlib
import subprocess
import sys
import time

ap = argparse.ArgumentParser()
ap.add_argument("--procesos", type=int, default=4)
ap.add_argument("--parte", help="uso interno: modo:franja:inicio:fin")
ap.add_argument("--rehacer", action="store_true")
ARGS = ap.parse_args()
JAVA_BREW = "/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home"
if os.path.isdir(JAVA_BREW):
    os.environ.setdefault("JAVA_HOME", JAVA_BREW)
sys.argv = [sys.argv[0], "--max-memory", "4G"]  # r5py lee sus opciones de sys.argv
import geopandas as gpd  # noqa: E402
import pandas as pd  # noqa: E402
import r5py  # noqa: E402

RAIZ = pathlib.Path(__file__).resolve().parent.parent
OSM, GTFS = RAIZ / "data/raw/santiago.osm.pbf", RAIZ / "data/raw/gtfs_dtpm.zip"
CORTE, VENTANA, VEL_PIE = 60, 30, 4.5
# Semana corriente sin feriados, dentro de la vigencia del GTFS (14-nov a 31-dic de 2026)
FRANJAS = {"habil_tarde": dt.datetime(2026, 12, 15, 18, 30), "sabado": dt.datetime(2026, 12, 19, 10, 30),
           "domingo": dt.datetime(2026, 12, 20, 10, 30)}
M = r5py.TransportMode
MODOS = {"pie": [M.WALK], "auto": [M.CAR], "tp": [M.TRANSIT, M.WALK]}


def puntos(filas):
    return gpd.GeoDataFrame({"id": [f["id"] for f in filas]}, crs="EPSG:4326",
                            geometry=gpd.points_from_xy([f["lon"] for f in filas], [f["lat"] for f in filas]))


def sha(p):
    return hashlib.file_digest(open(p, "rb"), "sha256").hexdigest()[:16]


PARTES = RAIZ / "data/raw/partes"
TAMANO = 21


def cargar():
    celdas = json.loads((RAIZ / "data/celdas.json").read_text())["celdas"]
    recintos = [r for r in json.loads((RAIZ / "data/recintos.json").read_text()) if r["lat"] is not None]
    return celdas, recintos


def ruta_parte(modo, franja, a, b):
    return PARTES / f"{modo}_{franja}_{a:03d}_{b:03d}.json"


def calcular(tareas):
    """Proceso hijo: carga la red una vez y calcula sus partes."""
    celdas, recintos = cargar()
    # El GTFS trae nodos interiores de estaciones (location_type 3) sin stop_name; la norma
    # lo permite, pero R5 lo marca como error. No afecta paraderos ni horarios.
    red = r5py.TransportNetwork(str(OSM), [str(GTFS)], allow_errors=True)
    for tarea in tareas:
        modo, franja, a, b = tarea.split(":")
        a, b = int(a), int(b)
        t0, origenes = time.time(), celdas[a:b]
        t = r5py.TravelTimeMatrix(
            red, origins=puntos(origenes), destinations=puntos(recintos), snap_to_network=True,
            departure=FRANJAS[franja], departure_time_window=dt.timedelta(minutes=VENTANA),
            transport_modes=MODOS[modo], max_time=dt.timedelta(minutes=CORTE), speed_walking=VEL_PIE)
        ancho = pd.DataFrame(t).pivot(index="from_id", columns="to_id", values="travel_time").reindex(
            index=[c["id"] for c in origenes], columns=[r["id"] for r in recintos])
        filas = [[None if pd.isna(v) or v > CORTE else int(v) for v in fila] for fila in ancho.to_numpy()]
        ruta_parte(modo, franja, a, b).write_text(json.dumps(filas))
        print(tarea, f"{time.time() - t0:.0f} s", flush=True)


def main():
    PARTES.mkdir(parents=True, exist_ok=True)
    celdas, recintos = cargar()
    ids_c, ids_r = [c["id"] for c in celdas], [r["id"] for r in recintos]
    n = len(celdas)
    # A pie y en auto (sin tráfico) el tiempo no depende de la hora: una sola franja.
    todo = [(m, "habil_tarde", 0, n) for m in ("pie", "auto")]
    todo += [("tp", f, a, min(a + TAMANO, n)) for a in range(0, n, TAMANO) for f in FRANJAS]
    faltan = [t for t in todo if ARGS.rehacer or not ruta_parte(*t).exists()]
    print(f"{len(faltan)} de {len(todo)} partes por calcular", flush=True)
    hijos = []
    for i in range(ARGS.procesos):
        mias = [":".join(map(str, t)) for t in faltan[i::ARGS.procesos]]
        if mias:
            hijos.append(subprocess.Popen([sys.executable, "-W", "ignore", __file__, "--parte", ",".join(mias)]))
    if any([h.wait() for h in hijos]):
        raise SystemExit("Falló alguna parte; vuelve a correr para retomar")

    # R5 puede devolver 61 por redondeo: se aplica el corte también al leer.
    leer = lambda *t: [[v if v is not None and v <= CORTE else None for v in fila] for fila in json.loads(ruta_parte(*t).read_text())]
    minutos = {m: dict.fromkeys(FRANJAS, leer(m, "habil_tarde", 0, n)) for m in ("pie", "auto")}
    minutos["tp"] = {f: [fila for m, g, a, b in todo if (m, g) == ("tp", f) for fila in leer(m, g, a, b)] for f in FRANJAS}
    assert all(len(x) == n for m in minutos.values() for x in m.values())
    (RAIZ / "data/tiempos.json").write_text(json.dumps(
        {"corte_min": CORTE, "modos": list(MODOS), "franjas": list(FRANJAS), "celdas": ids_c, "recintos": ids_r,
         "minutos": minutos}, separators=(",", ":")) + "\n")
    ruta = RAIZ / "data/metadata.json"
    meta = json.loads(ruta.read_text())
    meta["tiempos"] = {
        "motor": f"r5py {r5py.__version__}", "corte_min": CORTE, "ventana_salida_min": VENTANA,
        "percentil": 50, "velocidad_pie_kmh": VEL_PIE,
        "salidas": {k: v.isoformat(timespec="minutes") for k, v in FRANJAS.items()},
        "combinaciones": len(ids_c) * len(ids_r) * len(MODOS) * len(FRANJAS),
        "con_tiempo": sum(v is not None for m in minutos.values() for f in m.values() for fila in f for v in fila),
        "osm": {"fuente": "https://download.geofabrik.de/south-america/chile/chile-261220.osm.pbf",
                "recorte_bbox": [-70.85, -33.65, -70.45, -33.30], "sha256_16": sha(OSM)},
        "gtfs": {"fuente": "https://www.dtpm.cl/descargas/gtfs/GTFS_20261114_v2.zip",
                 "version": "V171.20261114", "vigencia": ["2026-11-14", "2026-12-31"], "sha256_16": sha(GTFS)},
        "supuestos": ["Auto sin tráfico ni tiempo de estacionamiento", "Origen: centro de la celda H3",
                      "A pie y en auto, el mismo tiempo en las tres franjas"],
    }
    ruta.write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    calcular(ARGS.parte.split(",")) if ARGS.parte else main()
