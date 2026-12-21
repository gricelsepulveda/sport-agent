"""Paso 2: recintos.json con los lugares que usan los talleres del snapshot."""
import collections
import json
import pathlib

from lugares import LUGARES

RAIZ = pathlib.Path(__file__).resolve().parent.parent
talleres = json.loads((RAIZ / "data/talleres.json").read_text())
uso = collections.Counter(t["recinto_id"] for t in talleres)
salida = []
for i in sorted(uso):
    nombre, direccion, lat, lon, precision, nota = LUGARES[i]
    salida.append({
        "id": i, "nombre": nombre, "direccion": direccion, "lat": lat, "lon": lon,
        "fuente_coordenada": None if lat is None else "Nominatim" if "Nominatim" in nota else "OpenStreetMap",
        # exacta = el objeto de OSM es el recinto o se ubicó su dirección; lo demás espera confirmación en terreno
        "verificado": precision == "exacta", "nota": f"{precision}: {nota}",
    })
(RAIZ / "data/recintos.json").write_text(json.dumps(salida, ensure_ascii=False, indent=1) + "\n")
ruta = RAIZ / "data/metadata.json"
meta = json.loads(ruta.read_text())
prec = lambda r: r["nota"].split(":")[0]
meta["recintos"] = {
    "total": len(salida), "por_precision": dict(collections.Counter(map(prec, salida))),
    "talleres_por_precision": dict(sum((collections.Counter({prec(r): uso[r["id"]]}) for r in salida), collections.Counter())),
}
ruta.write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n")
print(meta["recintos"])
