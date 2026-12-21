# Muévete Ñuñoa

Agente que recomienda talleres deportivos de Ñuñoa según perfil, horario, presupuesto y tiempo de viaje. Proyecto académico, sin relación oficial con la Corporación de Deportes.

**Cadena de métodos:** Kano → filtros duros → AHP → TOPSIS → sensibilidad. El cálculo es código; el modelo de lenguaje (DeepSeek) solo explica.

Estado, comandos y pendientes: [docs/ESTADO.md](docs/ESTADO.md) · Contratos: [docs/contratos.md](docs/contratos.md) · Evaluación: [docs/evaluacion/](docs/evaluacion/)

## Verlo en local

```bash
npm --prefix web ci
```

```bash
npm --prefix web run dev
```

## Datos

- Talleres: API pública de la Corporación de Deportes de Ñuñoa, sin datos personales.
- Mapas: © colaboradores de OpenStreetMap (ODbL), extracto de Geofabrik.
- Transporte público: GTFS de DTPM, Red Metropolitana de Movilidad.
