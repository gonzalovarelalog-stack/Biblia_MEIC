"""Añade códigos Strong al texto bíblico a partir de la Reina-Valera 1909, que los trae palabra por palabra.

Uso: python3 anadir_strong.py biblia.json spa-rv1909.usfx.xml strongs-hebrew-dictionary.js strongs-greek-dictionary.js salida.json

Fuentes:
  - Reina-Valera 1909 con Strong (dominio público): github.com/seven1m/open-bibles
  - Palabra original y transliteración (CC BY-SA, Open Scriptures): github.com/openscriptures/strongs

Alinea cada versículo con el de 1909 y asigna el código solo si la palabra coincide, se parece mucho o es la
única distinta entre dos coincidencias. Los fragmentos formados solo por artículos, preposiciones y similares se omiten.
"""
import difflib
import json
import re
import sys
import unicodedata
import xml.etree.ElementTree as ET
from collections import Counter, defaultdict
from functools import lru_cache
from multiprocessing import Pool
from pathlib import Path

VACIAS = set(
    "a al ante con de del desde e el ella ellas ellos en entre es esta este esto estos estas eso ese esa esos esas aquel aquella "
    "aquellos aquellas ha han he la las le les lo los mas me mi mis ni nos o oh os para pero por porque pues que se si sin sobre "
    "su sus te ti tu tus u un una unos unas vos y ya yo como cuando cual cuales donde asi tambien fue era sea son sera hasta "
    "vosotros nosotros mio tuyo suyo suya vuestro vuestra vuestros vuestras nuestro nuestra nuestros nuestras quien quienes".split()
)
VENTANA = 25  # versículos vecinos que se miran cuando la numeración de las dos ediciones difiere


@lru_cache(maxsize=None)
def normalizar(palabra):
    sin_tildes = "".join(c for c in unicodedata.normalize("NFD", palabra.lower()) if not unicodedata.combining(c))
    return sin_tildes.replace("ph", "f").replace("th", "t").replace("ch", "c")


@lru_cache(maxsize=None)
def parecido(a, b):
    """1 si son iguales, 0 si no se corresponden."""
    if a == b:
        return 1.0
    if a in VACIAS or b in VACIAS or min(len(a), len(b)) < 3:
        return 0.0
    r = difflib.SequenceMatcher(None, a, b, False).ratio()
    return 0.8 if r >= 0.75 and a[0] == b[0] else 0.0


def leer_1909(ruta):
    """{libro: [(id, [(texto, [códigos])])]}"""
    libros = defaultdict(list)
    libro = cap = None
    actual = None

    def recorrer(e):
        nonlocal libro, cap, actual
        if e.tag == "book":
            libro, actual = e.get("id"), None
        elif e.tag == "c":
            cap, actual = e.get("id"), None
        elif e.tag == "v":
            actual = []
            libros[libro].append((f"{libro}-{cap}-{e.get('id')}", actual))
        elif e.tag == "ve":
            actual = None
        elif e.tag in ("f", "x"):
            return
        elif e.tag == "w" and actual is not None:
            codigos = [f"{c[0]}{int(c[1:])}" for c in e.get("s", "").split()]
            actual.append(("".join(e.itertext()), codigos))
            return
        elif actual is not None and e.text:
            actual.append((e.text, []))
        for hijo in e:
            recorrer(hijo)
            if actual is not None and hijo.tail:
                actual.append((hijo.tail, []))

    recorrer(ET.parse(ruta).getroot())
    return libros


def alinear(a, b):
    """Pares (i, j) de palabras correspondientes, en orden (programación dinámica)."""
    n, m = len(a), len(b)
    tabla = [[0.0] * (m + 1) for _ in range(n + 1)]
    for i in range(n - 1, -1, -1):
        fila, abajo, peso = tabla[i], tabla[i + 1], 0.3 if a[i] in VACIAS else 1.0
        for j in range(m - 1, -1, -1):
            p = parecido(a[i], b[j])
            mejor = abajo[j] if abajo[j] >= fila[j + 1] else fila[j + 1]
            if p and p * peso + abajo[j + 1] > mejor:
                mejor = p * peso + abajo[j + 1]
            fila[j] = mejor
    pares, i, j = {}, 0, 0
    while i < n and j < m:
        p = parecido(a[i], b[j])
        if p and abs(tabla[i][j] - (p * (0.3 if a[i] in VACIAS else 1.0) + tabla[i + 1][j + 1])) < 1e-9:
            pares[i] = j
            i, j = i + 1, j + 1
        elif tabla[i + 1][j] >= tabla[i][j + 1]:
            i += 1
        else:
            j += 1
    return pares


def sinonimos(a, b, pares):
    """Una sola palabra con contenido distinta a cada lado, entre dos coincidencias: se corresponden."""
    extra = {}
    anclas = [(-1, -1), *sorted(pares.items()), (len(a), len(b))]
    for (i0, j0), (i1, j1) in zip(anclas, anclas[1:]):
        libres_a = [i for i in range(i0 + 1, i1) if a[i] not in VACIAS]
        libres_b = [j for j in range(j0 + 1, j1) if b[j] not in VACIAS]
        if len(libres_a) == len(libres_b) == 1 and i1 - i0 <= 3 and j1 - j0 <= 3:
            extra[libres_a[0]] = libres_b[0]
    return extra


def posicion_en_texto(texto, palabra, desde):
    """La misma búsqueda que hace la aplicación al mostrar los códigos."""
    m = re.compile(rf"(?<!\w){re.escape(palabra)}(?!\w)", re.I).search(texto, desde)
    return m.start() if m else -1


def asignar(texto, fragmentos):
    """Lista de (fragmento de «texto», código) en orden de aparición."""
    nuevas = [(m.start(), m.end()) for m in re.finditer(r"\w+(?:-\w+)*", texto)]
    b = [normalizar(texto[i:f]) for i, f in nuevas]
    a, grupos = [], []
    for contenido, codigos in fragmentos:
        palabras = [normalizar(p) for p in re.findall(r"\w+(?:-\w+)*", contenido)]
        if codigos:
            grupos.append((range(len(a), len(a) + len(palabras)), codigos))
        a += palabras
    pares = alinear(a, b)
    todos = {**pares, **sinonimos(a, b, pares)}
    salida, desde, total = [], 0, 0
    for indices, codigos in grupos:
        contenido = [i for i in indices if a[i] not in VACIAS]
        if not contenido:
            continue
        total += 1
        hallados = [todos[i] for i in contenido if i in todos]
        if len(hallados) * 2 <= len(contenido) and len(hallados) < len(contenido):
            continue
        inicio, fin = min(hallados), max(hallados)
        if fin - inicio > len(indices):
            continue
        # El fragmento incluye las palabras cortas que lo preceden si también coinciden («los cielos»).
        while inicio and b[inicio - 1] in VACIAS and any(todos.get(i) == inicio - 1 for i in indices):
            inicio -= 1
        palabra = texto[nuevas[inicio][0]:nuevas[fin][1]]
        if nuevas[inicio][0] < desde or posicion_en_texto(texto, palabra, desde) != nuevas[inicio][0]:
            continue
        salida += [(palabra, c) for c in codigos]
        desde = nuevas[fin][1]
    return salida, total


def mejor_versiculo(texto, indice, versiculos):
    """El versículo de 1909 que corresponde, aunque su numeración sea otra."""
    palabras = [p for p in map(normalizar, re.findall(r"\w+", texto)) if p not in VACIAS]

    def similitud(k):
        otras = {p for t, _ in versiculos[k][1] for p in map(normalizar, re.findall(r"\w+", t)) if p not in VACIAS}
        return 2 * len(otras & set(palabras)) / max(1, len(otras) + len(set(palabras)))

    directa = similitud(indice)
    if directa >= 0.45:
        return indice
    vecinos = range(max(0, indice - VENTANA), min(len(versiculos), indice + VENTANA + 1))
    mejor = max(vecinos, key=lambda k: (similitud(k), -abs(k - indice)))
    return mejor if similitud(mejor) > max(0.45, directa + 0.15) else indice


def leer_diccionario(ruta):
    crudo = open(ruta, encoding="utf-8").read()
    crudo = crudo[re.search(r"=\s*\{", crudo).end() - 1:]
    return json.JSONDecoder().raw_decode(crudo)[0]


def sin_vacias(fragmento):
    palabras = fragmento.split()
    while len(palabras) > 1 and normalizar(palabras[0]) in VACIAS:
        palabras.pop(0)
    return " ".join(palabras).strip(" ,.;:¿?¡!()")


def resumir(formas):
    """Traducciones más frecuentes, uniendo «Creó» y «creó» bajo la forma más usada."""
    grupos = defaultdict(Counter)
    for forma, n in formas.items():
        if forma and not re.search(r"[,.;:?!]", forma):
            grupos[forma.lower()][forma] += n
    totales = sorted(((sum(c.values()), c.most_common(1)[0][0]) for c in grupos.values()), key=lambda x: (-x[0], x[1]))
    return ", ".join(f"{forma} ({n})" for n, forma in totales[:10])


def procesar_libro(datos):
    """Códigos de cada versículo de un libro: [(id, pares, fragmentos posibles)]."""
    versiculos, de_1909 = datos
    indices = {vid: k for k, (vid, _) in enumerate(de_1909)}
    salida, ultimo = [], 0
    for vid, texto in versiculos:
        ultimo = indices.get(vid, ultimo)
        k = mejor_versiculo(texto, ultimo, de_1909)
        salida.append((vid, *asignar(texto, de_1909[k][1])))
    return salida


def main():
    ruta_biblia, ruta_1909, ruta_hebreo, ruta_griego, ruta_salida = sys.argv[1:]
    archivo = json.load(open(ruta_biblia, encoding="utf-8"))
    libros = leer_1909(ruta_1909)
    usos, usos_1909 = defaultdict(Counter), defaultdict(Counter)
    for versiculos in libros.values():
        for _, fragmentos in versiculos:
            for t, codigos in fragmentos:
                for c in codigos:
                    usos_1909[c][sin_vacias(t)] += 1

    por_libro = defaultdict(list)
    for v in archivo["versiculos"]:
        por_libro[v["libro_id"]].append((v["id"], v["texto"]))
    # Los libros largos primero, para repartir mejor el trabajo entre procesos.
    tareas = sorted(((vs, libros[l]) for l, vs in por_libro.items()), key=lambda t: -len(t[0]))
    with Pool() as procesos:
        resultados = {vid: (pares, total) for r in procesos.imap_unordered(procesar_libro, tareas) for vid, pares, total in r}

    asignados = posibles = con_codigo = 0
    for v in archivo["versiculos"]:
        pares, total = resultados[v["id"]]
        v["palabras_strong"] = [{"palabra": p, "codigo": c} for p, c in pares]
        for p, c in pares:
            usos[c][sin_vacias(p)] += 1
        asignados += len(pares)
        posibles += total
        con_codigo += bool(pares)

    # Las definiciones escritas a mano en la semilla tienen prioridad.
    semilla = Path(__file__).parent.parent / "src/semilla/semilla.json"
    propias = {d["codigo"] for d in json.loads(semilla.read_text(encoding="utf-8"))["diccionario_strong"]}
    diccionario = {**leer_diccionario(ruta_hebreo), **leer_diccionario(ruta_griego)}
    entradas = []
    for codigo in sorted(usos_1909.keys() - propias, key=lambda c: (c[0], int(c[1:]))):
        d = diccionario.get(codigo)
        if not d or not d.get("lemma"):
            continue
        ejemplos, version = resumir(usos[codigo]), archivo["traduccion"]
        if not ejemplos:
            ejemplos, version = resumir(usos_1909[codigo]), "Reina-Valera 1909"
        if not ejemplos:
            continue
        arameo = d.get("derivation", "").startswith("(Aramaic)")
        entradas.append({
            "codigo": codigo,
            "idioma_original": "Griego" if codigo[0] == "G" else "Arameo" if arameo else "Hebreo",
            "palabra_original": d["lemma"].strip(),
            "transliteracion": (d.get("translit") or d.get("xlit") or d["lemma"]).strip(),
            "definicion": f"Se traduce en la {version} como: {ejemplos}.",
        })
    archivo["diccionario_strong"] = entradas
    json.dump(archivo, open(ruta_salida, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print(f"Versículos con códigos: {con_codigo} de {len(archivo['versiculos'])}")
    print(f"Códigos asignados: {asignados}; fragmentos con contenido revisados: {posibles}")
    print(f"Palabras originales: {len(entradas)}")


if __name__ == "__main__":
    main()
