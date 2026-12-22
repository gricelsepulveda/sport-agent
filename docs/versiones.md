# Registro de versiones del agente

Solo se registra lo que de verdad se hizo. Lo pendiente queda marcado como tal, sin fechas ni resultados supuestos.

| Versión | Qué es | Métodos | Estado |
|---|---|---|---|
| v1.0 | Línea base: el modelo hace los cálculos, vía API | Filtros, AHP y TOPSIS | **Ejecutada el 21-dic-2026.** Sin razonamiento falla los 6 top 3; con razonamiento acierta 4 y no termina 2 |
| v2.0 | Web con el cálculo en código; DeepSeek solo explica | Kano, filtros, AHP, TOPSIS y sensibilidad | **Construida en local el 21-dic-2026.** La primera evaluación encontró tres problemas |
| v2.1 | Correcciones de esa evaluación | Los mismos 5 | **Hecha en local el 21-dic-2026** y evaluada (`docs/evaluacion/`) |
| v2.2 | Conexión con DeepSeek a través de Deploy | Los mismos 5 | **Probada con respuestas reales el 21-dic-2026.** Mostró un error al explicar el caso sin resultados |
| v2.3 | Corrección de ese error | Los mismos 5 | **Probada con respuestas reales el 21-dic-2026** |
| v2.4 | Límites de uso para poder publicar | Los mismos 5 | **Probada en el entorno local de Netlify el 21-dic-2026** |
| v2.5 | El prompt aclara de qué depende el orden | Los mismos 5 | **Publicada el 21-dic-2026** |
| v2.6 | Búsqueda de direcciones corregida | Los mismos 5 | **Publicada el 21-dic-2026** |
| v2.7 | Numeración prolongada por el trazado de la calle | Los mismos 5 | **Versión actual, publicada el 21-dic-2026** en <https://muevete-nunoa.netlify.app> |

## Qué cambia entre versiones y por qué

**Sobre el orden.** La v1.0 se numera primero porque es la más simple, pero se preparó después de la v2.1, como comparación. El desarrollo no pasó por un chat externo: el código se construyó con Claude y DeepSeek es solo el motor que conversa y explica.

**De v1.0 a v2.0.** El cálculo sale del modelo de lenguaje y pasa a código. Se agregan Kano, para separar lo obligatorio de lo deseable, y sensibilidad, para saber si la recomendación es firme. La línea base muestra el motivo: sin razonamiento el modelo se equivoca, y con razonamiento tarda más de un minuto y a veces no termina.

**De v2.0 a v2.1.** Los talleres dirigidos a un grupo entran solo si la persona los pide, se propone una combinación de cambios cuando uno solo no basta, y se aplica el corte de 60 minutos en la matriz. El detalle está en `docs/evaluacion/resultados.md`.

**De v2.1 a v2.2.** La función usa el modelo DeepSeek alojado en Deploy (ex Hive) y permite cambiar proveedor y modelo con variables de entorno. El prompt maestro pierde el modo chat.

**De v2.2 a v2.3.** DeepSeek juntó dos datos ambiguos y dijo que con 17 minutos se recuperaban 42 talleres, cuando se recupera 1. Se renombraron esos datos y se aclaró el prompt.

**De v2.3 a v2.4.** La función acepta 6 consultas por minuto por persona y 100 al día en total. Al llegar al tope, el ranking sigue disponible.

**De v2.4 a v2.5.** Al tomar capturas, DeepSeek explicó el orden por el horario, que es un filtro. El prompt ahora enumera lo que define el orden y prohíbe suponer qué opción subiría con otros pesos.

**De v2.5 a v2.6.** Al probar la página publicada, «Zanartu 980» se ubicó en el barrio Plaza Zañartu, a más de 1 km, porque Nominatim no tiene ese número y se tomaba su primer resultado. Eso cambiaba los tiempos de viaje. Además, el aviso pedía un número que ya estaba escrito y mostraba un código interno. Ahora se busca primero en un índice propio (`data/calles.json`, 766 calles y 14.547 números de OpenStreetMap), sin importar tildes ni eñes. Los números que faltan se estiman con los vecinos y se avisa. Al ocultar cada número conocido y volver a estimarlo, el 89% quedó en la misma zona y el 0,02% a más de 700 m.

**De v2.6 a v2.7.** Zañartu 980 existe, pero en OpenStreetMap la numeración de esa calle parte en el 1287, aunque el trazado sigue hasta Vicuña Mackenna. La v2.6 usaba el 1287. Ahora, donde el mapa trae la calle pero no sus números, se prolonga la numeración por el trazado (93 extremos de calle). Al ocultar números conocidos de los extremos y volver a estimarlos (2.485 casos), el error mediano bajó de 161 a 37 metros, y 9 de cada 10 quedaron a menos de 93 metros. No se sumó otro buscador externo: habría que enviarle la dirección de la persona.

## Decisiones tomadas al construir la v2.0 con los datos reales

| Hallazgo | Decisión |
|---|---|
| La API marca intensidad «moderada» en casi todos los talleres | Intensidad estimada por disciplina, declarada como supuesto. El valor original se conserva en `intensidad_api` |
| Una tarifa de adulto mayor igual a 0 significa «sin tarifa», no «gratis» (así lo trata el sitio oficial) | Se usa la tarifa vecino. Interpretarla como gratis habría distorsionado el ranking |
| Muchos «recintos» de la API son programas, no lugares | El lugar se obtiene del nombre del taller y se ubica con OpenStreetMap |
| 4 lugares no tienen ubicación pública confiable | Sus talleres quedaron fuera, sin inventar coordenadas, hasta tener las direcciones. Se agregaron el 21-dic-2026 |
| Hay talleres sin cupos | Se descartan por defecto, y la persona puede cambiarlo |
| El mismo taller se repite en varios horarios y llenaba el top 5 | Se agrupa por disciplina y recinto |
| El transporte público del GTFS se define por frecuencias, y r5py lo simula con azar | La matriz se calcula una vez y se versiona como archivo |
| Proveedor de IA: Gemini → DeepSeek, alojado en Deploy | Es el servicio con saldo disponible. Modelo `deepseek-ai/deepseek-v4.1-flash-1214`, de pago por uso |

## Evidencia que falta reunir

- [x] v1.0: resultados de la línea base (`docs/evaluacion/linea_base_v1.json`).
- [x] v2.5: prueba de repetibilidad (`docs/evaluacion/repetibilidad.json`).
- [x] v2.5: capturas en local (`docs/informe/img`).
- [x] v2.5: web publicada y verificada con una consulta real.
