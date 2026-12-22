# Estado del proyecto

Al 21-dic-2026, agente v2.3. Todo está en local: sin publicar en Netlify ni subir a GitHub.

## Hecho

| Paso de SPEC | Resultado |
|---|---|
| 1. Talleres | 350 en la API, 20 excluidos, 330 talleres en 331 registros y 37 disciplinas |
| 2. Recintos | 32 lugares: 13 con ubicación exacta y 19 aproximada |
| 3. Celdas | 249 celdas H3 (187 en la comuna y 62 de borde) |
| 4. Tiempos | 71.712 combinaciones, 67.686 con tiempo; r5py 1.1.7, OSM del 20-dic y GTFS V171 |
| 5. Prompt maestro | `prompts/prompt-maestro.md` |
| 6. Web y función | Motor, página y función para DeepSeek; 75 pruebas aprobadas |
| 7. Evaluación | Exactitud, robustez y repetibilidad cumplen; línea base v1.0 ejecutada; ver `docs/evaluacion/resultados.md` |
| 8. Versiones | `docs/versiones.md`, con lo pendiente marcado |

La página se probó en un navegador, en escritorio y a 375 px, con los datos reales.

## Pendiente

**Necesita a la autora**
- Decidir si se publica en Netlify, y cuándo.
- Decidir si `docs/plan-tarea-agente.md` entra al repositorio: trae información personal y quedó fuera de los commits.

**Resuelto el 21-dic-2026:** la clave de Deploy funciona; los 4 recintos sin ubicación y la dirección del Departamento de la Persona Mayor (Av. Grecia 4369) se ubicaron con los datos que entregó la autora; la intensidad y los objetivos estimados fueron aceptados, y siguen declarados como supuesto.

**Antes de publicar**
- Probar la función en Netlify. La CLI no está instalada, así que no se verificaron el empaquetado, la redirección ni el límite de 10 solicitudes por minuto.
- La URL directa `/.netlify/functions/agente` podría saltarse ese límite. Conviene usar una clave exclusiva para este proyecto y desactivarla al terminar.

**Vigencia:** los talleres corresponden al ciclo de enero de 2027 y el GTFS vence el 31-dic-2026.

## Comandos

Ver la página en local:

```bash
npm --prefix web ci
```

```bash
npm --prefix web run dev
```

Pruebas del motor, la función y la web:

```bash
npm --prefix web test
```

Prueba de repetibilidad, después de crear `.env` a partir de `.env.example`:

```bash
cd web && node --env-file=../.env scripts/repetibilidad.ts
```

Línea base v1.0, en que el modelo calcula (12 llamadas, unos 7 minutos):

```bash
.venv/bin/python jobs/linea_base_v1.py
```

Validación contra Python (requiere el entorno de abajo):

```bash
.venv/bin/python jobs/validar.py
```

## Regenerar los datos

Solo si se quiere un snapshot nuevo: cambia los talleres y obliga a repetir la evaluación.

```bash
brew install openjdk@21 osmium-tool && python3.11 -m venv .venv && .venv/bin/pip install -r jobs/requirements.txt
```

Las fuentes de OSM y GTFS están en `data/metadata.json`. Se guardan como `data/raw/chile.osm.pbf` y `data/raw/gtfs_dtpm.zip`, y OSM se recorta así:

```bash
osmium extract -b -70.85,-33.65,-70.45,-33.30 data/raw/chile.osm.pbf -o data/raw/santiago.osm.pbf -s smart
```

Después, en orden: `snapshot_talleres.py`, `recintos.py`, `celdas.py`, `matriz_r5py.py` (unos 10 minutos; los recintos nuevos o movidos se calculan solos; agrega `--rehacer` si cambian las celdas), `matriz_simple.py` y `validar.py`, todos en `jobs/`.
