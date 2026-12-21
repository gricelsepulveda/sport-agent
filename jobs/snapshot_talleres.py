"""Paso 1: copia fija de los talleres, solo con campos de la lista blanca.

Uso: python jobs/snapshot_talleres.py [--desde-crudo]
La respuesta de la API trae datos personales. Se filtra en memoria ANTES de escribir:
ni siquiera data/raw/ guarda campos fuera de la lista blanca.
"""
import argparse
import collections
import datetime as dt
import json
import pathlib
import re
import sys
from zoneinfo import ZoneInfo

import requests

from disciplinas import clasificar
from lugares import resolver

RAIZ = pathlib.Path(__file__).resolve().parent.parent
CRUDO = RAIZ / "data/raw/talleres_lista_blanca.json"
API = "https://oboynogo6f.execute-api.sa-east-1.amazonaws.com/production/talleres"
STGO = ZoneInfo("America/Santiago")
CAMPOS = """_id nombre tipoActividad descripcion edadMin edadMax nivelIntensidad esGratuito
soloTarjetaVecino requiereMatricula tipoTaller tipoDuracionSuscripcion inscripcionInicio
inscripcionFin actividadesInicio actividadesFin enCicloActivo estado inscripcionesEstado
accesoPiscina tieneIVA""".split()
CAMPOS_RECINTO = "_id nombre tipo direccion comuna estado".split()
CAMPOS_PAGO = "plan valorVecino valorAdultoMayor valorParticular".split()
EXCLUIR = [(re.compile(p, re.I), motivo) for p, motivo in [
    (r"^Kinesiolog", "atención de salud"), (r"^Parafinoterapia", "atención de salud"),
    (r"^GiftCard", "tarjeta de regalo"), (r"^Membres", "pase de gimnasio"),
    (r"^Sala de M", "sala de máquinas"), (r"^Selecci[oó]n", "selección deportiva"),
    (r"^Academia Preferente", "inscripción excepcional"),
]]
DIRIGIDO = [(re.compile(p, re.I), g) for p, g in [
    (r"femenin|mujeres", "mujeres"), (r"masculin|varones", "hombres"),
    (r"prenatal", "embarazo"), (r"inclusiv", "inclusivo"),
]]
CONTACTO = re.compile(r"\S+@\S+|\+?56\s?9[\s\d]{8,}|\b9\s?\d{4}\s?\d{4}\b")


def limpiar(t):
    """Copia solo lo permitido, campo por campo."""
    r = {k: t.get(k) for k in CAMPOS}
    r["descripcion"] = CONTACTO.sub("[dato de contacto omitido]", r["descripcion"] or "")
    r["recinto"] = {k: (t.get("recinto") or {}).get(k) for k in CAMPOS_RECINTO}
    r["modalidadPago"] = [{k: p.get(k) for k in CAMPOS_PAGO} for p in t.get("modalidadPago") or []]
    r["horarios"] = [{
        "cuposDisponibles": h.get("cuposDisponibles"), "cuposIlimitados": h.get("cuposIlimitados"),
        "bloques": [{k: b.get(k) for k in ("dias", "inicio", "fin")} for b in h.get("bloques") or []],
    } for h in t.get("horarios") or []]
    return r


def descargar():
    talleres, pagina = [], 1
    while True:
        r = requests.get(API, params={"limit": 500, "page": pagina}, timeout=60)
        r.raise_for_status()
        d = r.json()
        talleres += [limpiar(t) for t in d["talleres"]]
        if pagina >= d["totalPages"]:
            break
        pagina += 1
    if len(talleres) != d["total"]:
        raise RuntimeError(f"La API informa {d['total']} talleres y llegaron {len(talleres)}")
    return {"fecha": dt.datetime.now(STGO).isoformat(timespec="seconds"), "talleres": talleres}


def precios(t):
    """Precio mensual por tarifa. En la API, 0 o null significa "sin esa tarifa", no gratis:
    el sitio oficial usa entonces la tarifa vecino y, si no existe, la particular."""
    if t["esGratuito"]:
        return {"vecino": 0, "mayor60": 0, "particular": 0}
    p = next(p for p in t["modalidadPago"] if p["plan"] == "mensual")
    particular = p["valorParticular"]
    if not particular:
        raise ValueError(f"Taller pagado sin precio: {t['nombre']}")
    vecino = p["valorVecino"] or particular
    return {"vecino": vecino, "mayor60": p["valorAdultoMayor"] or vecino, "particular": particular}


def fecha(iso):
    if not iso:
        return None
    return dt.datetime.fromisoformat(iso.replace("Z", "+00:00")).astimezone(STGO).date().isoformat()


def normalizar(t):
    nombre = re.sub(r"\s+", " ", t["nombre"]).strip()
    disciplina, intensidad, objetivos = clasificar(nombre)
    for i, h in enumerate(t["horarios"], 1):
        yield {
            "id": t["_id"] + (f"-{i}" if i > 1 else ""), "taller_id": t["_id"], "nombre": nombre,
            "disciplina": disciplina, "programa": t["tipoActividad"],
            "recinto_id": resolver(nombre, t["recinto"]["nombre"]),
            "edad_min": t["edadMin"], "edad_max": t["edadMax"],
            "intensidad": intensidad, "intensidad_api": t["nivelIntensidad"], "objetivos": objetivos,
            "horarios": [{"dia": d, "inicio": b["inicio"], "fin": b["fin"]}
                         for b in h["bloques"] for d in b["dias"]],
            "gratis": t["esGratuito"], "precios": precios(t), "periodo_precio": "mensual",
            "dirigido_a": next((g for p, g in DIRIGIDO if p.search(nombre)), None),
            "solo_tarjeta_vecino": t["soloTarjetaVecino"], "requiere_matricula": t["requiereMatricula"],
            "cupos_disponibles": None if h["cuposIlimitados"] else h["cuposDisponibles"],
            "actividades_inicio": fecha(t["actividadesInicio"]), "actividades_fin": fecha(t["actividadesFin"]),
            "enlace": f"https://talleres.nunoadeportes.cl/talleres/{t['_id']}",
            "en_ciclo_activo": t["enCicloActivo"],
        }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--desde-crudo", action="store_true", help="no descarga; usa la copia local filtrada")
    if ap.parse_args().desde_crudo:
        crudo = json.loads(CRUDO.read_text())
    else:
        crudo = descargar()
        CRUDO.parent.mkdir(parents=True, exist_ok=True)
        CRUDO.write_text(json.dumps(crudo, ensure_ascii=False))

    salida, excluidos = [], collections.Counter()
    for t in crudo["talleres"]:
        motivo = next((m for p, m in EXCLUIR if p.search(t["nombre"].strip())), None)
        if motivo is None and t["recinto"]["nombre"] == "ACTIVIDADES INACTIVAS":
            motivo = "recinto marcado como inactivo"
        if motivo:
            excluidos[motivo] += 1
        else:
            salida += normalizar(t)
    salida.sort(key=lambda t: t["id"])
    (RAIZ / "data/talleres.json").write_text(json.dumps(salida, ensure_ascii=False, indent=1) + "\n")

    ruta = RAIZ / "data/metadata.json"
    meta = json.loads(ruta.read_text()) if ruta.exists() else {}
    meta["talleres"] = {
        "fecha_snapshot": crudo["fecha"], "fuente": API, "en_api": len(crudo["talleres"]),
        "excluidos": sum(excluidos.values()), "excluidos_por_motivo": dict(excluidos),
        "talleres_unicos": len({t["taller_id"] for t in salida}), "registros": len(salida),
        "disciplinas": len({t["disciplina"] for t in salida}),
        "gratis": sum(t["gratis"] for t in salida),
        "dirigidos_a_un_grupo": sum(t["dirigido_a"] is not None for t in salida),
        "sin_cupos": sum(t["cupos_disponibles"] == 0 for t in salida),
        "intensidad_api": dict(collections.Counter(t["intensidad_api"] for t in salida)),
        "intensidad_estimada": dict(collections.Counter(t["intensidad"] for t in salida)),
    }
    ruta.write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n")
    print(json.dumps(meta["talleres"], ensure_ascii=False, indent=2))


if __name__ == "__main__":
    sys.exit(main())
