"""Línea base v1.0: el modelo DeepSeek hace los 3 métodos, contrastado con el código.

    .venv/bin/python jobs/linea_base_v1.py      (lee la clave de .env; 12 llamadas)
    ... --faltantes     repite solo las que la API no atendió (error HTTP)

Se corrió DESPUÉS de construir la v2.x, como comparación. Compara contra los mismos tres
métodos en código (sin Kano: ni favoritos ni objetivo). Escribe docs/evaluacion/linea_base_v1.json.
"""
import datetime as dt
import json
import os
import re
import sys
import time
from concurrent.futures import ThreadPoolExecutor

import requests

from validar import EVAL, MATRICES, RAIZ, TALLERES, ahp, factibles, topsis

ENV = dict(l.split("=", 1) for l in (RAIZ / ".env").read_text().splitlines() if "=" in l and not l.startswith("#"))
CONF = {k: (os.environ.get(k) or ENV.get(k, "")).strip().strip("\"'") for k in ("DEEPSEEK_API_KEY", "LLM_BASE_URL", "LLM_MODEL")}
BASE = CONF["LLM_BASE_URL"] or "https://api.deploy.com/api/v1"
MODELO = CONF["LLM_MODEL"] or "deepseek-ai/deepseek-v4.1-flash-1214"
PROMPT = (RAIZ / "prompts/prompt-v1.0.md").read_text()
CORTO = {t["id"]: f"T{i:03d}" for i, t in enumerate(TALLERES, 1)}
LARGO = {v: k for k, v in CORTO.items()}
POR_ID = {t["id"]: t for t in TALLERES}


def tabla(p, celda):
    tm = MATRICES["r5py"]
    minutos = dict(zip(tm["recintos"], tm["minutos"][p["modo"]][p["franja"]][tm["celdas"].index(celda)]))
    v = lambda x: "" if x is None else str(x)
    filas = ["id|disciplina|recinto|edad_min|edad_max|intensidad|horarios|precio|minutos|cupos|dirigido_a|solo_tarjeta_vecino"]
    for t in TALLERES:
        h = "; ".join(f"{x['dia']} {x['inicio']}-{x['fin']}" for x in t["horarios"])
        filas.append("|".join([CORTO[t["id"]], t["disciplina"], t["recinto_id"], v(t["edad_min"]), v(t["edad_max"]), t["intensidad"], h,
                               v(t["precios"][p["tarifa"]]), v(minutos.get(t["recinto_id"])),
                               "sin límite" if t["cupos_disponibles"] is None else v(t["cupos_disponibles"]),
                               v(t["dirigido_a"]), "sí" if t["solo_tarjeta_vecino"] else "no"]))
    return "\n".join(filas)


def correr(tarea):
    n, caso, razonamiento, rep = tarea
    p = caso["perfil"]
    campos = "edad tarifa excluidos disponibilidad tiempo_max presupuesto_max intensidad dirigidos ahp".split()
    usuario = "PERFIL\n" + json.dumps({k: p[k] for k in campos}, ensure_ascii=False) + "\n\nTALLERES\n" + tabla(p, caso["celda"])
    fila, t0 = {"caso": n, "razonamiento": razonamiento, "repeticion": rep}, time.time()
    try:
        r = requests.post(f"{BASE}/chat/completions", timeout=280, headers={"Authorization": f"Bearer {CONF['DEEPSEEK_API_KEY']}"}, json={
            "model": MODELO, "messages": [{"role": "system", "content": PROMPT}, {"role": "user", "content": usuario}],
            "temperature": 0, "reasoning_effort": razonamiento, "max_completion_tokens": 60000 if razonamiento != "none" else 2000})
        fila["segundos"] = round(time.time() - t0)
        if not r.ok:
            return {**fila, "error": f"HTTP {r.status_code}"}
        d = r.json()
        fila["uso"] = {k: d.get("usage", {}).get(k) for k in ("prompt_tokens", "completion_tokens")}
        texto = d["choices"][0]["message"]["content"] or ""
        fila["texto"] = texto
        x = json.loads(re.search(r"\{.*\}", texto, re.S)[0])
        ids = [LARGO.get(str(o["id"])) for o in x["top3"]]
    except (requests.RequestException, ValueError, TypeError, KeyError, IndexError) as e:
        return {**fila, "segundos": round(time.time() - t0), "error": type(e).__name__}
    sin_kano = {**p, "favoritos": [], "objetivo": None}
    ok = list(factibles(sin_kano, caso["celda"], MATRICES["r5py"], p["franja"]))
    w = ahp(p["ahp"])[0]
    grupos = topsis(ok, w, sin_kano)[1][:3]
    validos = {t["id"] for t, _, _ in ok}
    clave = lambda i: f"{POR_ID[i]['disciplina']}|{POR_ID[i]['recinto_id']}" if i else "INVENTADO"
    modelo = [clave(i) for i in ids]
    return {**fila, "factibles_modelo": x.get("factibles"), "factibles_codigo": len(ok), "pesos_modelo": x.get("pesos"),
            "pesos_codigo": [round(float(a), 4) for a in w], "top3_modelo": modelo, "top3_codigo": grupos,
            "inventados": ids.count(None), "no_cumplen_filtros": sum(i is not None and i not in validos for i in ids),
            "primera_correcta": modelo[:1] == grupos[:1], "aciertos_top3": len(set(modelo) & set(grupos)), "top3_identico": modelo == grupos}


def main():
    casos = {f.stem: json.loads(f.read_text()) for f in sorted((EVAL / "perfiles").glob("[123]_*.json"))}
    tareas = [(n, c, r, k) for r in ("none", "high") for n, c in casos.items() for k in (1, 2)]
    salida, previas = EVAL / "linea_base_v1.json", {}
    if "--faltantes" in sys.argv:
        clave = lambda f: (f["caso"], f["razonamiento"], f["repeticion"])
        previas = {clave(f): f for f in json.loads(salida.read_text())["corridas"] if not f.get("error", "").startswith("HTTP")}
    with ThreadPoolExecutor(4) as ex:
        filas = list(ex.map(lambda t: previas.get((t[0], t[2], t[3])) or correr(t), tareas))
    salida.write_text(json.dumps(
        {"fecha": dt.datetime.now().astimezone().isoformat(timespec="seconds"), "modelo": MODELO, "corridas": filas}, ensure_ascii=False, indent=2) + "\n")
    for f in filas:
        print({k: v for k, v in f.items() if k not in ("texto", "top3_codigo", "pesos_codigo")})


if __name__ == "__main__":
    main()
