"""Paso 7: verificación independiente del motor web y comparación r5py / estimación plana.

Reimplementa las etapas a partir de docs/contratos.md con otra técnica (numpy; pesos AHP
con np.linalg.eig) y contrasta con el motor TypeScript, que corre como proceso aparte.
Escribe docs/evaluacion/{resultados.json,exactitud.csv,r5py_vs_simple.csv}.
"""
import csv
import datetime as dt
import json
import pathlib
import subprocess
import tempfile
import unicodedata
from concurrent.futures import ThreadPoolExecutor

import numpy as np

RAIZ = pathlib.Path(__file__).resolve().parent.parent
EVAL = RAIZ / "docs/evaluacion"
NIVEL = {"baja": 1, "moderada": 2, "alta": 3}
leer = lambda p: json.loads((RAIZ / p).read_text())
TALLERES = leer("data/talleres.json")
CON_COORD = {r["id"] for r in leer("data/recintos.json") if r["lat"] is not None}
MATRICES = {"r5py": leer("data/tiempos.json"), "simple": leer("data/tiempos_simple.json")}


def plano(s):
    return "".join(c for c in unicodedata.normalize("NFD", s) if not unicodedata.combining(c)).lower()


def minuto(tm, celda, recinto, modo, franja):
    if recinto not in tm["recintos"]:
        return None
    return tm["minutos"][modo][franja][tm["celdas"].index(celda)][tm["recintos"].index(recinto)]


def factibles(p, celda, tm, franja):
    fila = tm["minutos"][p["modo"]][franja][tm["celdas"].index(celda)]
    minutos = dict(zip(tm["recintos"], fila))
    for t in TALLERES:
        m, precio = minutos.get(t["recinto_id"]), t["precios"][p["tarifa"]]
        cabe = all(any(plano(d["dia"]) == plano(h["dia"]) and d["inicio"] <= h["inicio"] and h["fin"] <= d["fin"]
                       for d in p["disponibilidad"]) for h in t["horarios"])
        if (t["recinto_id"] in CON_COORD and cabe and m is not None and m <= p["tiempo_max"]
                and (t["edad_min"] is None or p["edad"] >= t["edad_min"])
                and (t["edad_max"] is None or p["edad"] <= t["edad_max"])
                and t["disciplina"] not in p["excluidos"]
                and not (t["solo_tarjeta_vecino"] and p["tarifa"] == "particular")
                and (p["presupuesto_max"] is None or precio <= p["presupuesto_max"])
                and not (p["solo_con_cupos"] and t["cupos_disponibles"] == 0)):
            yield t, m, precio


def ahp(c):
    a, b, d = c["tiempo_precio"], c["tiempo_intensidad"], c["precio_intensidad"]
    valores, vectores = np.linalg.eig(np.array([[1, a, b], [1 / a, 1, d], [1 / b, 1 / d, 1]], float))
    k = np.argmax(valores.real)
    w = np.abs(vectores[:, k].real)
    return w / w.sum(), (valores[k].real - 3) / 2 / 0.58


def topsis(filas, w, p):
    """Devuelve {id: puntaje} y las claves de grupo en orden."""
    if not filas:
        return {}, []
    X = np.array([[m, pr, 1 if p["intensidad"] is None else 1 - abs(NIVEL[p["intensidad"]] - NIVEL[t["intensidad"]]) / 2]
                  for t, m, pr in filas], float)
    norma = np.linalg.norm(X, axis=0)
    V = np.divide(X, norma, out=np.zeros_like(X), where=norma > 0) * w * np.array([-1, -1, 1])  # todo a "más es mejor"
    dp, dm = np.linalg.norm(V - V.max(0), axis=1), np.linalg.norm(V - V.min(0), axis=1)
    s = dp + dm
    c = np.divide(dm, s, out=np.full_like(s, 0.5), where=s > 0)
    bono = np.array([0.10 * (t["disciplina"] in p["favoritos"]) + 0.05 * (p["objetivo"] in t["objetivos"]) for t, _, _ in filas])
    puntaje = (c + bono) / 1.15
    orden = sorted(range(len(filas)), key=lambda i: (-round(puntaje[i], 9), filas[i][1], filas[i][2], filas[i][0]["id"]))
    grupos = dict.fromkeys(f"{filas[i][0]['disciplina']}|{filas[i][0]['recinto_id']}" for i in orden)
    return {t["id"]: x for (t, _, _), x in zip(filas, puntaje)}, list(grupos)


def recomendar(p, celda, tm, franja=None, w=None):
    return topsis(list(factibles(p, celda, tm, franja or p["franja"])), ahp(p["ahp"])[0] if w is None else w, p)


def sensibilidad(p, celda, tm):
    w = ahp(p["ahp"])[0]
    base = set(recomendar(p, celda, tm)[1][:3])
    cambian = []
    for nombre, f in (("tiempo_mas_20", 1.2), ("tiempo_menos_20", 0.8)):
        t = min(w[0] * f, 0.95)
        otro = np.array([t, *(w[1:] * (1 - t) / w[1:].sum())])
        if set(recomendar(p, celda, tm, w=otro)[1][:3]) != base:
            cambian.append(nombre)
    for f in tm["franjas"]:
        if f != p["franja"] and set(recomendar(p, celda, tm, franja=f)[1][:3]) != base:
            cambian.append(f"franja_{f}")
    return cambian


def motor_ts(caso, tiempos="tiempos.json"):
    with tempfile.NamedTemporaryFile("w", suffix=".json") as f:
        json.dump(caso["perfil"], f)
        f.flush()
        r = subprocess.run(["node", "scripts/correr-motor.ts", "--perfil", f.name, "--celda", caso["celda"],
                            "--tiempos", str(RAIZ / "data" / tiempos)], cwd=RAIZ / "web", capture_output=True, text=True)
    if r.returncode:
        raise RuntimeError(r.stderr)
    return json.loads(r.stdout)


def comparar_minutos():
    a, b = MATRICES["r5py"], MATRICES["simple"]
    salida = {}
    for modo in a["modos"]:
        x, y = (np.array(m["minutos"][modo]["habil_tarde"], float) for m in (a, b))
        ok = ~np.isnan(x) & ~np.isnan(y)
        d = y[ok] - x[ok]
        salida[modo] = {"pares": int(ok.sum()), "sesgo_simple_menos_r5py": round(float(d.mean()), 1),
                        "error_absoluto_medio": round(float(np.abs(d).mean()), 1),
                        "p90_error_absoluto": round(float(np.percentile(np.abs(d), 90)), 1),
                        "max_error_absoluto": int(np.abs(d).max())}
    return salida


def main():
    casos = {f.stem: json.loads(f.read_text()) for f in sorted((EVAL / "perfiles").glob("*.json"))}
    with ThreadPoolExecutor(5) as ex:
        ts = dict(zip(casos, ex.map(motor_ts, casos.values())))
    nombre = {t["id"]: t["nombre"] for t in TALLERES}
    exactitud, comparacion, filas_csv = {}, {}, []
    for n in [n for n in casos if n[0] in "123"]:
        c, r, p = casos[n], ts[n], casos[n]["perfil"]
        w, cr = ahp(p["ahp"])
        py, grupos = recomendar(p, c["celda"], MATRICES["r5py"])
        js = {f["id"]: f["puntaje"] for f in (r["topsis"] or {"filas": []})["filas"]}
        grupos_js = [g["clave"] for g in (r["topsis"] or {"grupos": []})["grupos"]]
        dif = max((abs(py[i] - js[i]) for i in py.keys() & js.keys()), default=None)
        dif_w = float(max(abs(w - np.array(r["ahp"]["pesos"]))))
        cambian = sensibilidad(p, c["celda"], MATRICES["r5py"])
        mismos = py.keys() == js.keys()
        exactitud[n] = {
            "factibles": len(py), "mismos_factibles": mismos, "pesos": [round(float(x), 4) for x in w], "cr": round(float(cr), 4),
            "dif_max_puntaje": dif, "dif_max_pesos": dif_w, "top3": grupos[:3], "top3_identico": grupos[:3] == grupos_js[:3],
            "orden_completo_identico": grupos == grupos_js, "escenarios_que_cambian": cambian,
            "sensibilidad_identica": sorted(cambian) == sorted(r["sensibilidad"]["escenarios_que_cambian"]) if r["sensibilidad"] else None,
            "aprueba": bool(py and mismos and dif < 1e-3 and dif_w < 1e-3 and grupos[:3] == grupos_js[:3]),
        }
        filas_csv += [[n, g["posicion"], nombre[g["id"]], g["clave"], g["puntaje"], py.get(g["id"])] for g in r["recomendaciones"]]
        simple = recomendar(p, c["celda"], MATRICES["simple"])[1][:3]
        # Todas las celdas de la comuna: ¿qué tan seguido cambia el top 3 con la estimación plana?
        distintos = primero = total = 0
        for celda in MATRICES["r5py"]["celdas"]:
            a, b = (recomendar(p, celda, m)[1][:3] for m in MATRICES.values())
            if a or b:
                total += 1
                distintos += set(a) != set(b)
                primero += a[:1] != b[:1]
        comparacion[n] = {"top3_r5py": grupos[:3], "top3_simple": simple, "celdas_con_opciones": total,
                          "celdas_top3_distinto": distintos, "celdas_primera_distinta": primero}
    robustez = {n: {"estado": ts[n]["estado"], "faltantes": ts[n]["kano"]["faltantes"],
                    "sugerencias": (ts[n]["filtros"] or {}).get("sugerencias"),
                    "motivos": (ts[n]["filtros"] or {}).get("conteo_motivos"), "recomendaciones": len(ts[n]["recomendaciones"])}
                for n in casos if n[0] in "45"}
    minutos = comparar_minutos()
    salida = {"fecha": dt.datetime.now().astimezone().isoformat(timespec="seconds"), "version_agente": "2.0",
              "snapshot": leer("data/metadata.json")["talleres"]["fecha_snapshot"], "exactitud": exactitud,
              "robustez": robustez, "minutos_r5py_vs_simple": minutos, "top3_r5py_vs_simple": comparacion}
    (EVAL / "resultados.json").write_text(json.dumps(salida, ensure_ascii=False, indent=2) + "\n")
    with open(EVAL / "exactitud.csv", "w", newline="") as f:
        csv.writer(f).writerows([["caso", "posicion", "taller", "grupo", "puntaje_motor", "puntaje_python"], *filas_csv])
    with open(EVAL / "r5py_vs_simple.csv", "w", newline="") as f:
        csv.writer(f).writerows([["modo", *minutos["pie"]], *([m, *v.values()] for m, v in minutos.items())])
    print(json.dumps(salida, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
