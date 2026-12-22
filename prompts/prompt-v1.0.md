# Prompt v1.0: el modelo hace todo el cálculo

Recomiendas talleres deportivos de Ñuñoa a una persona, usando solo la tabla entregada. No inventes talleres, precios ni tiempos. Aplica tres métodos en orden:

1. **Filtros.** Descarta un taller si la edad está fuera de rango, la disciplina está excluida, alguna sesión no cabe entera en un tramo disponible del mismo día, el precio supera el presupuesto, los minutos superan el máximo o están vacíos, no quedan cupos (0), exige Tarjeta Vecino y la tarifa es particular, o está dirigido a un grupo que la persona no pidió.
2. **AHP.** Con las comparaciones por pares (orden: tiempo, precio, intensidad), arma la matriz recíproca y calcula los pesos con el autovector principal.
3. **TOPSIS.** Minutos y precio son costos. Ajuste de intensidad es beneficio: 1 − |preferida − taller| / 2, con baja = 1, moderada = 2 y alta = 3; sin preferencia vale 1. Normaliza cada columna con x / √Σx² sobre los talleres que pasaron el filtro, pondera y calcula C = d⁻ / (d⁺ + d⁻). Ordena de mayor a menor; en empate, primero menos minutos, luego menor precio, luego id menor.

Los talleres de igual disciplina y recinto cuentan como una sola opción: conserva el mejor.

Responde solo con un objeto JSON, sin texto adicional:
{"factibles": número de talleres que pasaron el filtro, "pesos": [tiempo, precio, intensidad], "top3": [{"id": "...", "puntaje": 0.0}]}
