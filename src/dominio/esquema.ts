/**
 * Formato del archivo JSON de la aplicación (contenido de estudio y respaldos).
 * Es la única fuente de verdad: de aquí salen la validación y los tipos de TypeScript.
 * Los objetos son estrictos: una clave mal escrita produce un error en vez de perderse en silencio.
 */
import { z } from 'zod'
import { CANON_POR_ID } from './canon'
import { analizarId, normalizarStrong, ordenDeId } from './referencias'

z.config(z.locales.es())

export const VERSION_ESQUEMA = '1.0'

const texto = z.string().trim().min(1)
const idLibro = z.string().refine((v) => CANON_POR_ID.has(v), 'Código de libro desconocido (ejemplo válido: «JHN»)')
const idVersiculo = z.string().refine((v) => analizarId(v) !== null, 'Referencia no válida (ejemplo válido: «JHN-3-16»)')
const codigoStrong = z
  .string()
  .transform(normalizarStrong)
  .pipe(z.string().regex(/^[HG][1-9]\d*$/, 'Código Strong no válido (ejemplo: «H1254» o «G25»)'))
const fecha = z.string().refine((v) => /^\d{4}-\d{2}-\d{2}/.test(v) && !Number.isNaN(Date.parse(v)), 'Fecha no válida (AAAA-MM-DD)')
const citas = z.array(idVersiculo)

/** El final de un pasaje debe estar en el mismo libro que el inicio y no ser anterior a él. */
const tramoValido = (t: { inicio: string; fin: string }) =>
  t.inicio.slice(0, 3) === t.fin.slice(0, 3) && ordenDeId(t.inicio) <= ordenDeId(t.fin)
const errorTramo = { path: ['fin'], error: 'El fin del pasaje debe ser del mismo libro y no anterior al inicio' }

// ───────────── Biblia ─────────────

const libro = z.strictObject({
  id: idLibro,
  nombre: texto,
  abreviatura: texto,
  testamento: z.enum(['Antiguo Testamento', 'Nuevo Testamento']),
  total_capitulos: z.int().positive(),
  introduccion_principiante: z
    .strictObject({
      autor: texto,
      fecha_aproximada: texto,
      proposito: texto,
      bosquejo_general: z.array(texto),
    })
    .optional(),
})

/** Sección o perícopa: título y resumen sencillo de un pasaje (nivel Principiante). */
const seccion = z
  .strictObject({ id: texto, inicio: idVersiculo, fin: idVersiculo, titulo: texto, resumen: texto.optional() })
  .refine(tramoValido, errorTramo)

/**
 * Vincula un fragmento literal del texto con un código Strong, en orden de aparición.
 * Si un fragmento traduce varias palabras originales, se repite con cada código.
 */
const palabraStrong = z.strictObject({ palabra: texto, codigo: codigoStrong })

const capasEstudio = z.strictObject({
  principiante: texto.optional(),
  devocional: z.strictObject({ nota: texto, pregunta_reflexion: texto.optional() }).optional(),
  academico: z
    .strictObject({
      contexto_historico: texto.optional(),
      nota_patristica: texto.optional(),
      nota_teologia_historica: texto.optional(),
    })
    .optional(),
})

const versiculo = z
  .strictObject({
    id: idVersiculo,
    libro_id: idLibro,
    capitulo: z.int().positive(),
    versiculo: z.int().positive(),
    texto: texto,
    /** Si falta, se toma la «traduccion» general del archivo. */
    traduccion: texto.optional(),
    palabras_strong: z.array(palabraStrong).optional(),
    capas_estudio: capasEstudio.optional(),
    enlaces_diccionarios: z.array(texto).optional(),
    cadenas_tematicas: z.array(texto).optional(),
  })
  .refine((v) => v.id === `${v.libro_id}-${v.capitulo}-${v.versiculo}`, {
    path: ['id'],
    error: 'El identificador no coincide con el libro, capítulo y versículo',
  })

// ───────────── Strong y diccionarios ─────────────

const strong = z.strictObject({
  codigo: codigoStrong,
  idioma_original: z.enum(['Hebreo', 'Arameo', 'Griego']),
  palabra_original: texto,
  transliteracion: texto,
  definicion: texto,
})

/** Otros nombres o formas con que la entrada aparece en el texto bíblico (Pedro: Simón, Cefas). */
const alias = z.array(texto).optional()
const pariente = z.strictObject({ nombre: texto, personaje_id: texto.optional() })

const personaje = z.strictObject({
  id: texto,
  nombre: texto,
  alias,
  significado_nombre: texto.optional(),
  rol: texto.optional(),
  epoca: texto.optional(),
  biografia: texto,
  genealogia: z
    .strictObject({
      padres: z.array(pariente).optional(),
      hermanos: z.array(pariente).optional(),
      conyuges: z.array(pariente).optional(),
      hijos: z.array(pariente).optional(),
    })
    .optional(),
  citas_clave: citas,
})

const lugar = z.strictObject({
  id: texto,
  nombre: texto,
  alias,
  ubicacion_moderna: texto.optional(),
  coordenadas: z.strictObject({ latitud: z.number().min(-90).max(90), longitud: z.number().min(-180).max(180) }).optional(),
  importancia_historica: texto,
  citas_clave: citas,
})

const conceptoTeologico = z.strictObject({ id: texto, termino: texto, alias, definicion: texto, citas_clave: citas })

const elementoCultural = z.strictObject({
  id: texto,
  termino: texto,
  alias,
  categoria: texto,
  definicion: texto,
  /** Para pesos, medidas y monedas. Ejemplo: «≈ 45 cm». */
  equivalencia: texto.optional(),
  citas_clave: citas,
})

// ───────────── Conexiones ─────────────

const cadenaTematica = z.strictObject({
  id: texto,
  titulo: texto,
  descripcion: texto.optional(),
  versiculos_ordenados: citas,
})

const referenciaCruzada = z.strictObject({ origen_id: idVersiculo, destino_id: idVersiculo, nota: texto.optional() })

/** Un mismo relato y los pasajes donde lo cuenta cada Evangelio. */
const relatoArmonia = z.strictObject({
  id: texto,
  orden: z.int(),
  titulo: texto,
  periodo: texto.optional(),
  pasajes: z.array(z.strictObject({ inicio: idVersiculo, fin: idVersiculo }).refine(tramoValido, errorTramo)).min(1),
})

const eventoCronologia = z.strictObject({
  id: texto,
  titulo: texto,
  /** Año numérico para ordenar; los años a.C. son negativos. */
  anio_inicio: z.int(),
  anio_fin: z.int().optional(),
  fecha_aproximada: texto,
  descripcion: texto,
  citas_clave: citas.optional(),
  enlaces_diccionarios: z.array(texto).optional(),
})

// ───────────── Datos del usuario ─────────────

const categoriaSubrayado = z.strictObject({
  id: texto,
  nombre: texto,
  color_hex: z.string().regex(/^#[0-9a-f]{6}$/i, 'Color no válido (ejemplo: «#FDE047»)'),
})

/** Sin inicio ni fin se subraya el versículo completo; con ellos, solo ese tramo de caracteres. */
const subrayado = z
  .strictObject({
    versiculo_id: idVersiculo,
    categoria_id: texto,
    inicio: z.int().nonnegative().optional(),
    fin: z.int().positive().optional(),
  })
  .refine((s) => (s.inicio === undefined) === (s.fin === undefined) && (s.fin ?? 1) > (s.inicio ?? 0), {
    error: 'El tramo subrayado necesita «inicio» y «fin», y el fin debe ser mayor que el inicio',
  })

const nota = z.strictObject({
  id: texto,
  versiculo_id: idVersiculo,
  titulo: z.string(),
  contenido: z.string(),
  fecha: fecha,
  fecha_modificacion: fecha.optional(),
})

/** Bosquejo o sermón (nivel Enseñanza). */
const bosquejo = z.strictObject({
  id: texto,
  titulo: z.string(),
  pasajes: citas,
  introduccion: z.string().optional(),
  puntos: z.array(z.strictObject({ titulo: z.string(), contenido: z.string(), citas: citas.optional() })),
  conclusion: z.string().optional(),
  fecha: fecha,
  fecha_modificacion: fecha.optional(),
})

export const NIVELES = ['principiante', 'devocional', 'ensenanza', 'academico'] as const

const preferencias = z.strictObject({
  tema: z.enum(['claro', 'oscuro', 'sepia']),
  tamano_letra: z.int().min(12).max(40),
  capas_activas: z.array(z.enum(NIVELES)),
  ultima_lectura: idVersiculo,
})

const usuario = z.strictObject({
  categorias_subrayado: z.array(categoriaSubrayado).optional(),
  subrayados: z.array(subrayado).optional(),
  notas: z.array(nota).optional(),
  bosquejos: z.array(bosquejo).optional(),
  preferencias: preferencias.optional(),
})

// ───────────── Archivo completo ─────────────

/** Todas las secciones son opcionales: se puede importar solo una parte del contenido. */
export const esquemaArchivo = z
  .strictObject({
    version_esquema: z.literal(VERSION_ESQUEMA, `Versión de esquema no compatible (se esperaba «${VERSION_ESQUEMA}»)`),
    idioma: z.literal('es', 'El archivo debe estar en español (idioma «es»)'),
    traduccion: texto.optional(),
    exportado_en: z.string().optional(),
    libros: z.array(libro).optional(),
    secciones: z.array(seccion).optional(),
    versiculos: z.array(versiculo).optional(),
    diccionario_strong: z.array(strong).optional(),
    diccionarios: z
      .strictObject({
        personajes: z.array(personaje).optional(),
        lugares: z.array(lugar).optional(),
        teologico: z.array(conceptoTeologico).optional(),
        cultural: z.array(elementoCultural).optional(),
      })
      .optional(),
    cadenas_tematicas: z.array(cadenaTematica).optional(),
    referencias_cruzadas: z.array(referenciaCruzada).optional(),
    armonia_evangelios: z.array(relatoArmonia).optional(),
    cronologia: z.array(eventoCronologia).optional(),
    usuario: usuario.optional(),
    /** Nombre alternativo de «usuario», usado por el archivo de demostración. */
    usuario_demo: usuario.optional(),
  })
  .refine((a) => !(a.usuario && a.usuario_demo), {
    path: ['usuario_demo'],
    error: 'Usa «usuario» o «usuario_demo», pero no ambos',
  })

export type ArchivoBiblia = z.infer<typeof esquemaArchivo>
export type Libro = z.infer<typeof libro>
export type Seccion = z.infer<typeof seccion>
export type Versiculo = z.infer<typeof versiculo>
export type CapasEstudio = z.infer<typeof capasEstudio>
export type EntradaStrong = z.infer<typeof strong>
export type Personaje = z.infer<typeof personaje>
export type Lugar = z.infer<typeof lugar>
export type ConceptoTeologico = z.infer<typeof conceptoTeologico>
export type ElementoCultural = z.infer<typeof elementoCultural>
export type CadenaTematica = z.infer<typeof cadenaTematica>
export type ReferenciaCruzada = z.infer<typeof referenciaCruzada>
export type RelatoArmonia = z.infer<typeof relatoArmonia>
export type EventoCronologia = z.infer<typeof eventoCronologia>
export type CategoriaSubrayado = z.infer<typeof categoriaSubrayado>
export type Subrayado = z.infer<typeof subrayado>
export type Nota = z.infer<typeof nota>
export type Bosquejo = z.infer<typeof bosquejo>
export type Preferencias = z.infer<typeof preferencias>
export type NivelEstudio = (typeof NIVELES)[number]
