"""Paso 3: celdas H3 (resolución 9) de Ñuñoa más un anillo de borde.

El límite comunal sale del extracto OSM local (relación admin_level=8), no de Overpass,
para que el resultado dependa solo de un archivo con versión fija.
"""
import json
import pathlib
import subprocess
import tempfile

import h3
from shapely.geometry import shape

RAIZ = pathlib.Path(__file__).resolve().parent.parent
PBF = RAIZ / "data/raw/santiago.osm.pbf"
RES = 9


def limite():
    with tempfile.TemporaryDirectory() as tmp:
        admin, geo = f"{tmp}/a.osm.pbf", f"{tmp}/a.geojsonseq"
        subprocess.run(["osmium", "tags-filter", str(PBF), "r/admin_level=8", "-o", admin], check=True)
        subprocess.run(["osmium", "export", admin, "-f", "geojsonseq", "-x", "print_record_separator=false",
                        "--geometry-types=polygon", "-o", geo], check=True)
        for linea in open(geo):
            f = json.loads(linea)
            if f["properties"].get("name") == "Ñuñoa" and f["properties"].get("admin_level") == "8":
                return shape(f["geometry"])
    raise SystemExit("No se encontró el límite de Ñuñoa en el extracto OSM")


pol = limite()
dentro = set(h3.geo_to_cells(pol.__geo_interface__, RES))
todas = {v for c in dentro for v in h3.grid_disk(c, 1)}
celdas = []
for c in sorted(todas):
    lat, lon = h3.cell_to_latlng(c)
    celdas.append({"id": c, "lat": round(lat, 6), "lon": round(lon, 6), "borde": c not in dentro})
(RAIZ / "data/celdas.json").write_text(json.dumps({"resolucion": RES, "celdas": celdas}, indent=1) + "\n")
ruta = RAIZ / "data/metadata.json"
meta = json.loads(ruta.read_text())
meta["celdas"] = {"resolucion": RES, "total": len(celdas), "comuna": len(dentro), "borde": len(celdas) - len(dentro)}
ruta.write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n")
print(meta["celdas"])
