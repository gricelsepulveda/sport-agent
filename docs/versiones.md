# Registro de versiones del agente

Solo se registra lo que de verdad se hizo. Lo pendiente queda marcado como tal, sin fechas ni resultados supuestos.

| Versión | Qué es | Métodos | Estado |
|---|---|---|---|
| v1.0 | Prompt en el chat web de DeepSeek, con una prueba simple | Filtros, AHP y TOPSIS | **Pendiente de ejecutar.** Faltan la conversación y las capturas |
| v1.1 | Prompt con los 5 métodos y contratos, sobre datos reales | Kano, filtros, AHP, TOPSIS y sensibilidad | **Prompt listo** (`prompts/prompt-maestro.md`, modo A). Falta probarlo en el chat y anotar las correcciones |
| v2.0 | Web con el cálculo en código; DeepSeek solo explica | Los mismos 5 | **Construida en local el 21-dic-2026.** La primera evaluación encontró tres problemas |
| v2.1 | Correcciones de esa evaluación | Los mismos 5 | **Hecha en local el 21-dic-2026** y evaluada (`docs/evaluacion/`). Falta publicarla y probar la explicación con la API |

## Qué cambia entre versiones y por qué

**De v1.0 a v1.1.** Se agregan Kano, para separar lo obligatorio de lo deseable, y sensibilidad, para saber si la recomendación es firme. Cada etapa pasa a tener entrada, regla, salida y control.

**De v1.1 a v2.0.** El cálculo sale del modelo de lenguaje y pasa a código, porque filtrar cientos de registros y buscar en una matriz de miles de tiempos no es confiable en un chat. El modelo queda para conversar y explicar.

**De v2.0 a v2.1.** Los talleres dirigidos a un grupo entran solo si la persona los pide, se propone una combinación de cambios cuando uno solo no basta, y se aplica el corte de 60 minutos en la matriz. El detalle está en `docs/evaluacion/resultados.md`.

## Decisiones tomadas al construir la v2.0 con los datos reales

| Hallazgo | Decisión |
|---|---|
| La API marca intensidad «moderada» en casi todos los talleres | Intensidad estimada por disciplina, declarada como supuesto. El valor original se conserva en `intensidad_api` |
| Una tarifa de adulto mayor igual a 0 significa «sin tarifa», no «gratis» (así lo trata el sitio oficial) | Se usa la tarifa vecino. Interpretarla como gratis habría distorsionado el ranking |
| Muchos «recintos» de la API son programas, no lugares | El lugar se obtiene del nombre del taller y se ubica con OpenStreetMap |
| 4 lugares no tienen ubicación pública confiable | Sus talleres no se recomiendan. No se inventan coordenadas |
| Hay talleres sin cupos | Se descartan por defecto, y la persona puede cambiarlo |
| El mismo taller se repite en varios horarios y llenaba el top 5 | Se agrupa por disciplina y recinto |
| El transporte público del GTFS se define por frecuencias, y r5py lo simula con azar | La matriz se calcula una vez y se versiona como archivo |
| Proveedor de IA: Gemini → DeepSeek | Es la clave disponible. Modelo `deepseek-flash`, de pago por uso |

## Evidencia que falta reunir

- [ ] v1.0 y v1.1: conversación en el chat de DeepSeek, capturas y qué hubo que corregir.
- [ ] v2.1: capturas de la web publicada y resultado de la prueba de repetibilidad.
