"""Lugares físicos donde se hacen los talleres.

La API publica como "recinto" muchas veces un programa ("Deporte Vecinal", "Escuelas
Abiertas") y no un lugar; el lugar real viene en el nombre del taller, después de "/".
Esta tabla se armó a mano contrastando el nombre con OpenStreetMap (extracto Geofabrik
2026-12-20) y Nominatim. Precisión:
  exacta      el objeto de OSM es el recinto, o se ubicó su dirección con número
  aproximada  se usó el centro del barrio, la villa o la calle (error típico: 100 a 300 m)
  sin_dato    no se encontró una ubicación pública confiable; no se inventa
"""
import re

OSM = "OpenStreetMap"
# id: (nombre, dirección, lat, lon, precisión, objeto OSM o nota)
LUGARES = {
    "polideportivo": ("Polideportivo de Ñuñoa", "Juan Moya Morales 1370", -33.46667, -70.58831, "exacta", "way 157587145"),
    "club-nunoa": ("Club Ñuñoa (Sportlife)", "Ortúzar esquina Simón Bolívar", -33.44867, -70.58305, "exacta", "way 187025925, Av. Simón Bolívar 4509"),
    "estadio-nacional": ("Estadio Nacional", "Av. Grecia 2001", -33.46625, -70.61069, "aproximada", "relación 16289078, centro del parque deportivo; el acceso puede variar"),
    "estadio-nacional-tenis": ("Estadio Nacional, canchas de tenis", "Puerta 1, Av. Marathon", -33.46355, -70.61243, "aproximada", "way 1204042655, centro de tenis"),
    "brigida-walker": ("Liceo Brígida Walker", "Lo Encalada 1101", -33.46168, -70.62368, "exacta", "way 591295905"),
    "eduardo-frei": ("Escuela Eduardo Frei Montalva", "Dublé Almeyda 4757", -33.45918, -70.58101, "exacta", "way 1308530966"),
    "liceo-7": ("Liceo 7 (José Toribio Medina)", "Carmen Covarrubias 39", -33.45428, -70.61161, "exacta", "way 312642663, coincide la dirección publicada"),
    "parque-ramon-cruz": ("Parque Ramón Cruz", "Parque Alcalde Ramón Cruz", -33.45611, -70.58089, "exacta", "way 24400652"),
    "los-jardines": ("Cancha Los Jardines", "Villa Los Jardines", -33.47315, -70.58463, "exacta", "way 406319480, Estadio Los Jardines"),
    "jjvv-los-jardines": ("JJVV Los Jardines", "Villa Los Jardines", -33.47187, -70.58427, "aproximada", "node 4438191184, centro de la villa"),
    "persona-mayor": ("Departamento de la Persona Mayor", "Av. Grecia 4363 (probable)", -33.46600, -70.58779, "aproximada", "way 975520101, Centro Integral de la Persona Mayor; supuesto por confirmar"),
    "los-alerces": ("JJVV Los Alerces", "Villa Los Alerces", -33.47183, -70.59412, "aproximada", "node 11781895944, centro de la villa"),
    "amapolas": ("Sector Amapolas", "Amapolas 4899 y alrededores", -33.44036, -70.57956, "aproximada", "way 916518403, Colegio Amapolas como referencia"),
    "gorostiaga": ("JJVV Gorostiaga", "Parque Gorostiaga", -33.44899, -70.58298, "aproximada", "way 187025924, parque como referencia"),
    "eusebio-lillo": ("JJVV Eusebio Lillo", "Barrio Eusebio Lillo", -33.45582, -70.61145, "aproximada", "node 11779179036, centro del barrio"),
    "rebeca-matte": ("JJVV Rebeca Matte", "Villa Rebeca Matte", -33.46915, -70.61547, "aproximada", "node 11197017879, centro de la villa"),
    "micalvi": ("JJVV Contramaestre Micalvi", "Contramaestre Micalvi 536", -33.45985, -70.57924, "exacta", "node 4244275791, Junta Vecinal 22"),
    "jjvv-ramon-cruz": ("JJVV Ramón Cruz", "Sector Ramón Cruz", -33.45611, -70.58089, "aproximada", "way 24400652, parque como referencia"),
    "san-eugenio": ("JJVV San Eugenio", "Barrio Parque San Eugenio", -33.46684, -70.62356, "aproximada", "node 14145460797, centro del barrio"),
    "villa-olimpica": ("Villa Olímpica", "Villa Olímpica", -33.46350, -70.61970, "aproximada", "node 1690644226, centro de la villa"),
    "exequiel-gonzalez": ("Villa Exequiel González Cortés", "Villa Exequiel González Cortés", -33.46959, -70.61892, "aproximada", "node 12154611129, centro de la villa"),
    "villa-frei": ("JJVV Villa Frei", "Villa Frei", -33.45673, -70.58290, "aproximada", "node 2961650579; OSM ubica otra sede (JJVV 23) unos 950 m al sur"),
    "suarez-mujica": ("JJVV Suárez Mujica", "Barrio Suárez Mujica", -33.45741, -70.61418, "aproximada", "node 11779179035, centro del barrio"),
    "rosita-renard": ("JJVV Rosita Renard", "Población Rosita Renard", -33.46958, -70.60390, "aproximada", "node 11800026150, centro de la población"),
    "ohiggins": ("JJVV Bernardo O'Higgins", "Barrio Bernardo O'Higgins", -33.47297, -70.61648, "aproximada", "node 11800026152, centro del barrio"),
    "salvador-cruz-gana": ("Villa Salvador Cruz Gana", "Villa Salvador Cruz Gana", -33.46718, -70.61829, "aproximada", "node 12154611128, centro de la villa"),
    "puquios": ("Cancha Puquios", "Calle Puquíos", -33.47145, -70.58898, "aproximada", "Nominatim, calle Puquíos"),
    "plaza-zanartu": ("Plaza Zañartu", "Plaza Zañartu", -33.47261, -70.60558, "exacta", "way 24742595"),
    "villa-alemana": ("JJVV Villa Alemana", "Los Tres Antonios 868, interior", -33.46261, -70.60371, "exacta", "dirección informada por la autora, ubicada con Nominatim"),
    "kutral": ("Cancha Kutral", "Pasaje 37", -33.47040, -70.57919, "aproximada", "calle informada por la autora, sin número; Nominatim. Hay una cancha sin nombre a unos 80 m (way 638887837)"),
    "plaza-nunoa-sur": ("Plaza Ñuñoa Sur", "Plaza Ñuñoa, lado sur de Av. Irarrázaval", -33.45606, -70.59392, "exacta", "way 23591946; sector informado por la autora, tiene pista de patinaje"),
    "jjvv-irarrazaval": ("JJVV N.º 8 Irarrázaval", "Av. Ricardo Lyon 2856 A", -33.44726, -70.60247, "exacta", "dirección informada por la autora, ubicada con Nominatim"),
}

# Se prueba en orden sobre el nombre del taller.
EN_NOMBRE = [(re.compile(p, re.I), i) for p, i in [
    (r"Br[ií]gida Walker", "brigida-walker"), (r"Eduardo Frei", "eduardo-frei"), (r"Liceo 7", "liceo-7"),
    (r"JJVV Ram[oó]n Cruz", "jjvv-ramon-cruz"), (r"Ram[oó]n Cruz", "parque-ramon-cruz"),
    (r"JJVV Los Jardines", "jjvv-los-jardines"), (r"Los Jardines", "los-jardines"),
    (r"Persona Mayor\b", "persona-mayor"), (r"Los Alerces", "los-alerces"),
    (r"Amapolas|Ampolas", "amapolas"), (r"Gorostiaga", "gorostiaga"), (r"Eusebio Lillo", "eusebio-lillo"),
    (r"Rebeca Matte", "rebeca-matte"), (r"Mi?calvi", "micalvi"), (r"San Eugenio", "san-eugenio"),
    (r"Villa Ol[ií]mpica", "villa-olimpica"), (r"Exequiel", "exequiel-gonzalez"), (r"Villa Frei", "villa-frei"),
    (r"Su[aá]rez Mujica", "suarez-mujica"), (r"Rosita Renard", "rosita-renard"), (r"O.Higgins", "ohiggins"),
    (r"Salvador Cruz", "salvador-cruz-gana"), (r"Puquios", "puquios"), (r"Zañartu", "plaza-zanartu"),
    (r"Villa Alemana", "villa-alemana"), (r"Kutral", "kutral"), (r"Plaza Ñuñoa Sur", "plaza-nunoa-sur"),
    (r"JJVV Irarr[aá]zaval", "jjvv-irarrazaval"), (r"Club Ñuñoa", "club-nunoa"),
    (r"Estadio Nacional", "estadio-nacional"),
]]
POR_RECINTO_API = {
    "Polideportivo de Ñuñoa": "polideportivo", "Piscina Polideportivo": "polideportivo",
    "Personas Mayores": "polideportivo", "Academias Deportivas": "polideportivo",
    "Club Ñuñoa": "club-nunoa", "Estadio Nacional - Canchas de Tenis": "estadio-nacional-tenis",
}


def resolver(nombre_taller, recinto_api):
    """Devuelve el id del lugar, o falla si aparece uno desconocido."""
    for patron, lugar in EN_NOMBRE:
        if patron.search(nombre_taller):
            return lugar
    if recinto_api in POR_RECINTO_API:
        return POR_RECINTO_API[recinto_api]
    raise ValueError(f"Lugar desconocido: {nombre_taller!r} / {recinto_api!r}")
