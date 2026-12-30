import Dexie, { type Table } from 'dexie'
import type {
  Bosquejo,
  CadenaTematica,
  CapasEstudio,
  CategoriaSubrayado,
  ConceptoTeologico,
  ElementoCultural,
  EntradaStrong,
  EventoCronologia,
  Libro,
  Lugar,
  Nota,
  Personaje,
  Preferencias,
  ReferenciaCruzada,
  RelatoArmonia,
  Seccion,
  Subrayado,
  Versiculo,
} from '../dominio/esquema'

/*
 * Cada fila es el registro del JSON más unos pocos campos derivados que solo existen para
 * indexar (orden, palabras…). Se calculan al guardar, en filas.ts, y no se exportan.
 */

export interface FilaLibro extends Libro {
  orden: number
}

export interface FilaSeccion extends Seccion {
  libro_id: string
  orden_inicio: number
  orden_fin: number
}

/** Texto y vínculos. Las capas viven en otra tabla para que leer un capítulo sea ligero. */
export interface FilaVersiculo extends Omit<Versiculo, 'capas_estudio'> {
  orden: number
  codigos_strong: string[]
  palabras: string[]
}

export type NivelCapa = keyof CapasEstudio

/** Una fila por versículo y nivel: activar una capa lee solo las notas de ese nivel. */
export type FilaCapa = {
  [N in NivelCapa]: {
    /** «versiculo_id|nivel» */
    id: string
    versiculo_id: string
    nivel: N
    contenido: NonNullable<CapasEstudio[N]>
    palabras: string[]
  }
}[NivelCapa]

export interface FilaStrong extends EntradaStrong {
  palabras: string[]
}

interface CamposEntrada {
  /** Nombre normalizado, para listar alfabéticamente. */
  nombre_orden: string
  palabras: string[]
}

/** Los 4 diccionarios comparten tabla; «tipo» distingue la forma de cada entrada. */
export type FilaDiccionario =
  | (Personaje & CamposEntrada & { tipo: 'personajes' })
  | (Lugar & CamposEntrada & { tipo: 'lugares' })
  | (ConceptoTeologico & CamposEntrada & { tipo: 'teologico' })
  | (ElementoCultural & CamposEntrada & { tipo: 'cultural' })

export type TipoDiccionario = FilaDiccionario['tipo']

export interface FilaCadena extends CadenaTematica {
  palabras: string[]
}

export interface FilaReferencia extends ReferenciaCruzada {
  /** «origen|destino» */
  id: string
}

export interface FilaArmonia extends RelatoArmonia {
  libros: string[]
}

export interface FilaSubrayado extends Subrayado {
  /** Se deriva del contenido, así que importar dos veces no duplica subrayados. */
  id: string
}

export interface FilaNota extends Nota {
  fecha_modificacion: string
  palabras: string[]
}

export interface FilaBosquejo extends Bosquejo {
  fecha_modificacion: string
  palabras: string[]
}

export interface FilaPreferencias extends Preferencias {
  clave: 'preferencias'
}

export class BibliaBD extends Dexie {
  // Contenido de estudio
  libros!: Table<FilaLibro, string>
  secciones!: Table<FilaSeccion, string>
  versiculos!: Table<FilaVersiculo, string>
  capas_estudio!: Table<FilaCapa, string>
  diccionario_strong!: Table<FilaStrong, string>
  diccionarios!: Table<FilaDiccionario, string>
  cadenas_tematicas!: Table<FilaCadena, string>
  referencias_cruzadas!: Table<FilaReferencia, string>
  armonia_evangelios!: Table<FilaArmonia, string>
  cronologia!: Table<EventoCronologia, string>
  // Datos del usuario
  categorias_subrayado!: Table<CategoriaSubrayado, string>
  subrayados!: Table<FilaSubrayado, string>
  notas!: Table<FilaNota, string>
  bosquejos!: Table<FilaBosquejo, string>
  ajustes!: Table<FilaPreferencias, string>

  constructor(nombre = 'biblia-estudio-pro') {
    super(nombre)

    /*
     * Sintaxis de Dexie: el primer campo es la clave primaria; & = único; * = índice múltiple
     * (una entrada por elemento del arreglo); [a+b] = índice compuesto. Solo se declaran los
     * campos indexados. Para cambiar índices en el futuro se añade version(2), nunca se edita esta.
     */
    this.version(1).stores({
      libros: 'id, &orden, testamento',
      secciones: 'id, libro_id, orden_inicio',
      versiculos: 'id, &orden, libro_id, *codigos_strong, *enlaces_diccionarios, *cadenas_tematicas, *palabras',
      capas_estudio: 'id, versiculo_id, nivel, *palabras',
      diccionario_strong: 'codigo, idioma_original, *palabras',
      diccionarios: 'id, tipo, [tipo+nombre_orden], *citas_clave, *palabras',
      cadenas_tematicas: 'id, *versiculos_ordenados, *palabras',
      referencias_cruzadas: 'id, origen_id, destino_id',
      armonia_evangelios: 'id, orden, *libros',
      cronologia: 'id, anio_inicio, *citas_clave, *enlaces_diccionarios',

      categorias_subrayado: 'id',
      subrayados: 'id, versiculo_id, categoria_id',
      notas: 'id, versiculo_id, fecha_modificacion, *palabras',
      bosquejos: 'id, fecha_modificacion, *pasajes, *palabras',
      ajustes: 'clave',
    })
  }
}

export const bd = new BibliaBD()
