"""Extrae el texto bíblico del PDF de la Reina-Valera 2009 y lo guarda en el formato JSON de la aplicación.

Uso: python3 extraer_rv2009.py entrada.pdf salida.json
Requiere: pip install pymupdf

Conserva los versículos y los encabezados originales de los salmos («Salmo de David…»).
Descarta notas al pie, llamadas, resúmenes de capítulo, ayudas y apéndices de la edición.
"""
import json
import re
import sys
from collections import Counter
from typing import NamedTuple

import pymupdf

LIBROS = (
    "GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN HOS "
    "JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT "
    "PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV"
).split()
PRIMERA_PAGINA = 7
CAPITULO = re.compile(r"^(?:CAPÍTULO|SALMO)\s+(\d+)$")
NUMERO = re.compile(r"^(\d{1,3})(?!\d)\s*")
# Sin esto, las líneas con mucho espaciado salen como «J e h o v á».
OPCIONES = pymupdf.TEXTFLAGS_DICT | pymupdf.TEXT_INHIBIT_SPACES
GUION_FINAL = "\x01"  # guion visible a final de línea: puede ser de corte o de nombre compuesto


class Linea(NamedTuple):
    derecha: bool
    y: float
    x: float
    texto: str
    cursiva: bool
    capitular: str
    clase: str  # texto, encabezado (letra pequeña de los salmos) o ayuda (subtítulos hebreos)


def leer_linea(linea):
    x, y = linea["bbox"][:2]
    texto, pequeno, capitular = "", "", ""
    cursiva, ayuda = True, False
    for s in linea["spans"]:
        fuente, tam, t = s["font"], s["size"], s["text"]
        if "Heb" in fuente:
            ayuda = True
        elif "BoldItal" in fuente or "Light" in fuente:
            continue
        elif tam > 24:
            capitular += t.strip()
            cursiva = False
        elif 9.6 < tam < 10.7 or (11 < tam < 13 and t.strip() in ("¡", "¿")):
            texto += t
            cursiva = cursiva and ("Italic" in fuente or not t.strip())
        elif 7.5 < tam < 8.5:
            pequeno += t
    if ayuda:
        return Linea(x > 190, y, x, "", False, "", "ayuda")
    if texto.strip() or capitular:
        return Linea(x > 190, y, x, texto, cursiva, capitular, "texto")
    if pequeno.strip():
        return Linea(x > 190, y, x, pequeno, False, "", "encabezado")
    return None


def zonas_de(pagina):
    """Divide la página por los títulos de libro. Devuelve [(empieza_libro, líneas en orden de lectura)]."""
    lineas, titulos, notas = [], [], [10_000]
    for bloque in pagina.get_text("dict", flags=OPCIONES)["blocks"]:
        for cruda in bloque.get("lines", []):
            y = cruda["bbox"][1]
            contenido = "".join(s["text"] for s in cruda["spans"])
            if any(19 < s["size"] < 24 and s["text"].strip() and "Roman" in s["font"] for s in cruda["spans"]):
                titulos.append(y)
            # Las notas al pie empiezan por tabulador o por el número de capítulo en negrita.
            if cruda["spans"][0]["size"] < 9.5 and "\t" in contenido:
                notas.append(y)
            linea = leer_linea(cruda)
            if linea and y > 30:  # más arriba solo está el encabezado de página
                lineas.append(linea)
    lineas = [l for l in lineas if l.clase != "encabezado" or l.y < min(notas) - 2]
    # Los trozos de una misma línea comparten altura: se agrupan de izquierda a derecha.
    lineas.sort(key=lambda l: (l.derecha, round(l.y / 3), l.x))
    cortes = []
    for y in sorted(titulos):  # un título de dos renglones cuenta como uno
        if not cortes or y - cortes[-1] > 45:
            cortes.append(y)
    limites = [0, *cortes, 10_000]
    return [(i > 0, [l for l in lineas if limites[i] <= l.y < limites[i + 1]]) for i in range(len(limites) - 1)]


def unir(partes):
    texto = ""
    for parte in partes:
        parte = re.sub(r"[\s\u2002-\u200a\u202f]+", " ", parte.replace("\u200b", "")).strip()
        if texto.endswith("\xad"):
            texto = texto[:-1] + parte
        elif texto.endswith("-"):
            texto = texto[:-1] + GUION_FINAL + parte
        else:
            texto = f"{texto} {parte}".strip()
    texto = re.sub(r"\s+([,.;:?!)])", r"\1", texto.replace("\xad", ""))
    texto = re.sub(r":(?=[^\W\d])", ": ", texto)
    return re.sub(r"([¿¡(])\s+", r"\1", texto)


def resolver_guiones(textos):
    """Decide si cada guion de fin de línea era un corte de palabra o parte de un nombre compuesto."""
    todo = " ".join(textos.values())
    palabras = Counter(re.findall(r"[^\W\d_]+", todo))
    compuestas = Counter(re.findall(r"[^\W\d_]+(?:-[^\W\d_]+)+", todo))
    dudas = []

    def decidir(m):
        junta, con_guion = m[1] + m[2], f"{m[1]}-{m[2]}"
        if palabras[junta] or palabras[junta.lower()]:
            return junta
        if not compuestas[con_guion]:
            dudas.append(con_guion)
        # Un nombre propio seguido de guion es compuesto; una palabra común, cortada.
        return con_guion if compuestas[con_guion] or m[1][0].isupper() else junta

    patron = re.compile(rf"([^\W\d_]+){GUION_FINAL}([^\W\d_]+)")
    return {k: patron.sub(decidir, t).replace(GUION_FINAL, "-") for k, t in textos.items()}, dudas


def extraer(ruta):
    doc = pymupdf.open(ruta)
    versiculos, capitulares, encabezados, avisos = {}, {}, {}, []
    libro, capitulo, numero, en_resumen = -1, 0, 0, False
    for n in range(PRIMERA_PAGINA, len(doc)):
        if (libro, capitulo, numero) == (len(LIBROS) - 1, 22, 21):
            break  # fin de Apocalipsis: siguen los apéndices
        for empieza_libro, lineas in zonas_de(doc[n]):
            if empieza_libro:
                libro, capitulo, numero, en_resumen = libro + 1, 1, 0, True
            if libro < 0:
                continue
            for linea in lineas:
                texto = linea.texto
                if linea.clase == "ayuda":
                    en_resumen = True
                    continue
                if linea.clase == "encabezado":
                    if LIBROS[libro] == "PSA" and numero == 0:
                        encabezados.setdefault(capitulo, []).append(texto)
                    continue
                m = CAPITULO.match(texto.strip())
                if m:
                    esperado = capitulo + (0 if numero == 0 else 1)
                    if int(m[1]) != esperado:
                        avisos.append(f"{LIBROS[libro]}: capítulo {m[1]} (se esperaba {esperado}), página {n + 1}")
                    capitulo, numero, en_resumen = int(m[1]), 0, True
                    continue
                if en_resumen and linea.cursiva:
                    continue
                en_resumen = False
                m = NUMERO.match(texto)
                if m:
                    leido = int(m[1])
                    if leido < numero and str(numero + 1).endswith(m[1]):
                        leido = numero + 1  # Hebreos 11:19 está impreso como «1 9»
                    if leido != numero + 1:
                        avisos.append(f"{LIBROS[libro]} {capitulo}: versículo {m[1]} después del {numero}, página {n + 1}")
                    numero = leido
                    texto = texto[m.end():]
                elif numero == 0:
                    numero = 1  # el primer versículo no lleva número
                clave = (LIBROS[libro], capitulo, numero)
                if linea.capitular:
                    capitulares[clave] = linea.capitular
                # En 1 Crónicas 1 el versículo 2 empieza a mitad de renglón.
                interior = re.search(rf"\s{numero + 1}\s+(?=\w)", texto)
                if interior:
                    versiculos.setdefault(clave, []).append(texto[: interior.start()])
                    numero += 1
                    clave, texto = (LIBROS[libro], capitulo, numero), texto[interior.end():]
                versiculos.setdefault(clave, []).append(texto)

    for clave, letra in capitulares.items():  # la primera palabra viene en mayúsculas
        partes = [p for p in versiculos[clave] if p.strip()]
        signo = partes.pop(0).strip() if partes[0].strip() in ("¡", "¿") else ""
        inicio = re.sub(r"\w+", lambda m: m[0].capitalize(), letra + partes[0].lstrip(), count=1)
        versiculos[clave] = [signo + inicio, *partes[1:]]
    textos, dudas = resolver_guiones({k: unir(p) for k, p in versiculos.items()})
    return textos, {k: unir(p).replace(GUION_FINAL, "") for k, p in encabezados.items()}, avisos, dudas


def main():
    textos, encabezados, avisos, dudas = extraer(sys.argv[1])
    ultimo = {}
    for libro, cap, ver in textos:
        ultimo[libro, cap] = ver
    archivo = {
        "version_esquema": "1.0",
        "idioma": "es",
        "traduccion": "Reina-Valera 2009",
        "secciones": [
            {"id": f"SEC-PSA-{c}", "inicio": f"PSA-{c}-1", "fin": f"PSA-{c}-{ultimo['PSA', c]}", "titulo": t}
            for c, t in encabezados.items()
        ],
        "versiculos": [
            {"id": f"{l}-{c}-{v}", "libro_id": l, "capitulo": c, "versiculo": v, "texto": t}
            for (l, c, v), t in textos.items()
        ],
    }
    with open(sys.argv[2], "w", encoding="utf-8") as f:
        json.dump(archivo, f, ensure_ascii=False, separators=(",", ":"))
    print(f"{len(textos)} versículos, {len(ultimo)} capítulos, {len(encabezados)} encabezados de salmos")
    print(f"Avisos: {avisos or 'ninguno'}")
    print(f"Guiones por revisar ({len(dudas)}): {', '.join(sorted(set(dudas)))}")


if __name__ == "__main__":
    main()
