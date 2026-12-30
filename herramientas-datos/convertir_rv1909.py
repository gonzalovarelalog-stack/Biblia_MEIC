"""Convierte la Reina-Valera 1909 (dominio público) del formato USFX al JSON de la aplicación, sin códigos Strong.

Uso: python3 convertir_rv1909.py spa-rv1909.usfx.xml salida.json
Los códigos se añaden después con anadir_strong.py, usando el mismo XML.
Fuente: github.com/seven1m/open-bibles
"""
import html
import json
import re
import sys
from collections import Counter

VERSICULO = re.compile(r'<v id="(\d+)" ?/>(.*?)(?=<v id=|<c id=|</book>)', re.S)

# Mayúsculas de la fuente que no siguen la regla general.
ARREGLOS = {
    "JDG-2-1": ("Y El ángel", "Y el ángel"),
    "PRO-10-1": ("EL hijo", "El hijo"),
    "LUK-1-5": ("HUBO", "Hubo"),
    "LUK-17-1": ("Y Á SUS", "Y á sus"),
}


def limpiar(marcado):
    texto = html.unescape(re.sub(r"<[^>]+>", "", marcado))
    texto = re.sub(r"\s+", " ", texto).strip()
    texto = re.sub(r"\s+([,.;:?!)])", r"\1", texto)
    return re.sub(r"([¿¡(])\s+", r"\1", texto)


def quitar_capitular(texto, habituales):
    """«EN el principio» → «En el principio»; «Y JEHOVÁ dijo» → «Y Jehová dijo»."""
    m = re.match(r"([¿¡(]*)([A-ZÁÉÍÓÚÑÜÂÊÎÔÛ]+)( [A-ZÁÉÍÓÚÑÜÂÊÎÔÛ]{2,})?(?!\w)", texto)
    if not m or (len(m[2]) == 1 and not m[3]):
        return texto
    segunda = (m[3] or "").lower().strip()
    if segunda:  # la forma más frecuente en el resto del texto indica si es nombre propio
        segunda = " " + max((segunda.capitalize(), segunda), key=lambda p: habituales[p])
    return m[1] + m[2].capitalize() + segunda + texto[m.end():]


def main():
    crudo = open(sys.argv[1], encoding="utf-8-sig").read()
    versiculos, secciones = [], []
    # Solo palabras que no abren frase, para que la mayúscula inicial no engañe.
    habituales = Counter(re.findall(r"(?<=[\w,;] )\w+", limpiar(crudo)))
    for libro, contenido in re.findall(r'<book id="(\w+)">(.*?</book>)', crudo, re.S):
        partes = re.split(r'<c id="(\d+)" ?/>', contenido)
        for cap, cuerpo in zip(map(int, partes[1::2]), partes[2::2]):
            if not cuerpo.endswith("</book>"):
                cuerpo += "</book>"
            numero, encabezado = 0, ""
            for numero, marcado in ((int(n), m) for n, m in VERSICULO.findall(cuerpo)):
                if numero == 1:
                    # En los salmos, el encabezado original es un párrafo dentro del versículo 1.
                    titulo, corte, resto = marcado.partition("</p>")
                    if libro == "PSA" and corte and limpiar(resto):
                        encabezado = limpiar(titulo)
                        marcado = resto
                texto = limpiar(marcado)
                if libro == "PSA" and cap == 119 and numero % 8 == 1:
                    # Cada estrofa empieza con el nombre de una letra hebrea: «BETH. ¿Con qué limpiará…».
                    letra, texto = re.match(r"(\w+)\.? (.*)", texto).groups()
                    secciones.append((f"SEC-PSA-119-{numero}", numero, letra.capitalize(), numero + 7, cap))
                    texto = quitar_capitular(texto, habituales)
                if numero == 1:
                    texto = quitar_capitular(texto, habituales)
                texto = texto.replace(*ARREGLOS.get(f"{libro}-{cap}-{numero}", ("", "")))
                versiculos.append({"id": f"{libro}-{cap}-{numero}", "libro_id": libro, "capitulo": cap, "versiculo": numero, "texto": texto})
            if encabezado:
                secciones.append((f"SEC-PSA-{cap}", 1, encabezado, numero, cap))
    archivo = {
        "version_esquema": "1.0",
        "idioma": "es",
        "traduccion": "Reina-Valera 1909",
        "secciones": [
            {"id": i, "inicio": f"PSA-{c}-{a}", "fin": f"PSA-{c}-{b}", "titulo": t} for i, a, t, b, c in secciones
        ],
        "versiculos": versiculos,
    }
    with open(sys.argv[2], "w", encoding="utf-8") as f:
        json.dump(archivo, f, ensure_ascii=False, separators=(",", ":"))
    print(f"{len(versiculos)} versículos, {len(secciones)} encabezados en los salmos")


if __name__ == "__main__":
    main()
