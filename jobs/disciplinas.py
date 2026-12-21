"""Disciplina a partir del nombre, con intensidad y objetivos asociados.

SUPUESTO declarado: la API marca "moderada" en 331 de 350 talleres, por lo que ese campo
casi no distingue. La intensidad y los objetivos de esta tabla son un supuesto del proyecto
por disciplina, no un dato de la Corporación. El valor original queda en `intensidad_api`.
"""
import re

B, M, A = "baja", "moderada", "alta"
S, C, K, R = "salud", "socializar", "competir", "relajarse"
# (patrón, disciplina, intensidad, objetivos). Se prueba en orden.
TABLA = [(re.compile(p, re.I), *r) for p, *r in [
    (r"^Hidrogimnasia|^Aquafitness", "Hidrogimnasia", B, [S, R]),
    (r"^Recuperaci[oó]n f[ií]sica", "Recuperación física", B, [S]),
    (r"^Habilitaci[oó]n", "Habilitación física", B, [S]),
    (r"^Matronataci", "Matronatación", B, [S, C]),
    (r"^Ñuñoa M[aá]ster|^Nataci[oó]n Ñuñoa", "Natación competitiva", A, [K]),
    (r"^Nado Libre", "Nado libre", M, [S, R]),
    (r"^Nataci", "Natación", M, [S]),
    (r"^Yoga Fusi", "Yoga", B, [R, S]), (r"^Yoga", "Yoga", B, [R, S]),
    (r"^Pilates", "Pilates", B, [S, R]), (r"^Chikung", "Chikung", B, [R, S]),
    (r"^Gimnasia Personas Mayores", "Gimnasia personas mayores", B, [S, C]),
    (r"^Gimnasia Prenatal", "Gimnasia prenatal", B, [S, R]),
    (r"^Gimnasia R[ií]tmica", "Gimnasia rítmica", M, [K]),
    (r"^Entrenamiento Fuerza Personas Mayores", "Fuerza personas mayores", M, [S]),
    (r"^Baile|^Danza|^Dance", "Baile", M, [C, S]), (r"^Zumba", "Zumba", M, [C, S]),
    (r"^Crossfit", "Crossfit", A, [S, K]), (r"^HIIT", "HIIT", A, [S]),
    (r"^Aero", "Aeróbica", A, [S]), (r"^GAP", "GAP", M, [S]),
    (r"^(Entrenamiento|Full Body|Acondicionamiento)", "Entrenamiento funcional", M, [S]),
    (r"^Halterofilia", "Halterofilia", A, [K]),
    (r"^Boxeo", "Boxeo", A, [S, K]),
    (r"^(Karate|Taekwondo|Hapkido|Defensa)", "Artes marciales", M, [K, S]),
    (r"^B[aá]squetbol", "Básquetbol", A, [K, C]), (r"^V[oó]leibol", "Vóleibol", M, [K, C]),
    (r"^Newcom", "Newcom", B, [C, S]),
    (r"^(F[uú]tbol|Escuela de F[uú]tbol|Futsal)", "Fútbol", A, [K, C]),
    (r"^Hockey", "Hockey", A, [K, C]), (r"^Tenis de Mesa", "Tenis de mesa", M, [C, K]),
    (r"^Tenis", "Tenis", M, [K, C]), (r"^Golf", "Golf", B, [R, C]),
    (r"^Escalada", "Escalada", A, [S, K]), (r"^Patinaje", "Patinaje", M, [C, S]),
    (r"^Skate", "Skate", M, [C]), (r"^Running", "Running", A, [S, K]),
    (r"^(Multideportivo|Motricidad|Verano Activo)", "Multideporte infantil", M, [C, S]),
]]


def clasificar(nombre):
    for patron, disciplina, intensidad, objetivos in TABLA:
        if patron.search(nombre.strip()):
            return disciplina, intensidad, objetivos
    raise ValueError(f"Disciplina desconocida: {nombre!r}")
