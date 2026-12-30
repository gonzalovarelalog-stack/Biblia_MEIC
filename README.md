# Biblia Estudio Pro

Aplicación personal de estudio bíblico en español (Reina-Valera). Funciona sin conexión: los datos viven en IndexedDB, dentro del navegador.

## Uso

```bash
npm install
```

```bash
npm run dev
```

`npm test` ejecuta las pruebas, `npm run build` genera la versión final en `dist/` y `npm run preview` la sirve. El modo sin conexión solo actúa en la versión final (HTTPS o `localhost`).

## Estructura

```
biblia-estudio-pro/
├─ public/                 Iconos de la aplicación instalable
├─ src/
│  ├─ dominio/             Reglas puras, sin base de datos ni React
│  │  ├─ canon.ts          Los 66 libros
│  │  ├─ referencias.ts    «JHN-3-16» ↔ «Juan 3:16», orden canónico, códigos Strong
│  │  ├─ texto.ts          Normalización del español para búsquedas
│  │  └─ esquema.ts        Formato del JSON: validación y tipos
│  ├─ datos/               Todo el acceso a IndexedDB
│  │  ├─ bd.ts             Tablas e índices de Dexie
│  │  ├─ filas.ts          JSON → filas con campos indexados
│  │  ├─ consultas.ts      Consultas que cruzan tablas
│  │  ├─ usuario.ts        Notas, subrayados y preferencias
│  │  └─ respaldo.ts       Importar, exportar y primer arranque
│  ├─ semilla/semilla.json Contenido inicial
│  ├─ lector/              Navegación, capítulo, capas y subrayado
│  ├─ estudio/             Panel derecho: diccionarios, Strong, notas y referencias
│  ├─ buscador/            Buscador general
│  ├─ herramientas/        Cronología, armonía, cadenas y cuaderno
│  ├─ ajustes/             Apariencia, estado de la base y respaldo JSON
│  ├─ componentes/         Piezas compartidas
│  ├─ App.tsx, main.tsx, estilos.css
└─ tests/datos.test.ts
```

## Tablas y conexiones

| Tabla | Contenido | Se conecta con |
|---|---|---|
| `libros` | 66 libros e introducciones | `versiculos`, `secciones` |
| `secciones` | Bosquejo y resumen por pasaje | versículos por rango |
| `versiculos` | Texto, fragmentos Strong, enlaces | `diccionario_strong`, `diccionarios`, `cadenas_tematicas` |
| `capas_estudio` | Notas por versículo y nivel | `versiculos` |
| `diccionario_strong` | Definiciones hebreas, arameas y griegas | versículos que usan el código |
| `diccionarios` | Personajes, lugares, teológico y cultural | versículos citados |
| `cadenas_tematicas` | Cadenas estilo Thompson | versículos en orden |
| `referencias_cruzadas` | Versículo ↔ versículo | `versiculos` |
| `armonia_evangelios` | Relatos paralelos | pasajes de los Evangelios |
| `cronologia` | Eventos fechados | versículos y diccionarios |
| `categorias_subrayado`, `subrayados` | Colores y marcas | `versiculos` |
| `notas`, `bosquejos` | Notas y sermones | `versiculos` |
| `ajustes` | Tema, letra, capas activas, última lectura | — |

Todas las conexiones usan el identificador `LIBRO-capítulo-versículo` con códigos USFM (`GEN`, `JHN`, `1CO`…). Un vínculo puede apuntar a algo que aún no está cargado; Ajustes lo muestra en «Contenido por cargar».

## Importar contenido

El formato es el de `src/semilla/semilla.json`. Todas las secciones son opcionales, así que cada archivo puede traer solo una parte.

- **Fusionar** añade y actualiza. Los campos que falten en un versículo conservan su valor: se puede importar primero el texto y después Strong o notas. Entre dos versiones de una nota gana la más reciente.
- **Reemplazar** vacía antes las secciones presentes en el archivo, completas. Un archivo con las secciones de un solo libro borraría las de los demás.
- Si un fragmento traduce varias palabras originales, se repite en `palabras_strong` con cada código.

## Texto bíblico completo

La aplicación carga sola, la primera vez, la Reina-Valera 1909 de `public/biblia/rv1909.json` (dominio público, con códigos Strong). Ese archivo se genera con `convertir_rv1909.py` y después `anadir_strong.py`, ambos en `herramientas-datos/`.

Para usar otra Biblia en tu equipo, ponla en `public/contenido/biblia.json`: tiene prioridad y no se sube a Git. Así se genera a partir de tu PDF de la Reina-Valera 2009:

```bash
pip install pymupdf
```

```bash
python3 herramientas-datos/extraer_rv2009.py tu-archivo.pdf public/contenido/biblia.json
```

Los códigos Strong se añaden después, alineando el texto con la Reina-Valera 1909 (dominio público, de [open-bibles](https://github.com/seven1m/open-bibles)). Las palabras originales vienen de [Open Scriptures](https://github.com/openscriptures/strongs) (CC BY-SA):

```bash
python3 herramientas-datos/anadir_strong.py public/contenido/biblia.json spa-rv1909.usfx.xml strongs-hebrew-dictionary.js strongs-greek-dictionary.js public/contenido/biblia.json
```

La asignación es automática: unos pocos versículos quedan sin códigos y puede haber alguno equivocado. Las «definiciones» generadas son las traducciones más frecuentes de cada palabra, no un artículo de diccionario.

Cada versículo guarda el nombre de su traducción. Importar otra sustituye el texto, y conserva notas, subrayados y capas porque van unidos a la referencia.

## Publicación en GitHub Pages

`.github/workflows/pages.yml` prueba, compila y publica la aplicación con cada cambio en `main`. Actívalo una vez en **Settings → Pages → Source → GitHub Actions**. La página publicada incluye solo la Reina-Valera 1909. Para usar otra, impórtala una vez en cada dispositivo desde «Importar / Exportar JSON».

## Derechos de autor

La Reina-Valera 1909 es de dominio público. Las palabras hebreas y griegas del diccionario (`diccionario_strong` en `rv1909.json`) proceden de Open Scriptures y se comparten bajo la misma licencia, [CC BY-SA](https://creativecommons.org/licenses/by-sa/3.0/).

La Reina-Valera 2009 es © Intellectual Reserve, Inc. y la Reina-Valera 1960 es © Sociedades Bíblicas Unidas; ambas tienen todos los derechos reservados. `public/contenido/` está excluido de Git. Usa el texto solo de forma personal y no publiques la aplicación con él sin permiso.
