/** Consultas que recorren las conexiones entre tablas. Todas se resuelven con índices. */
import type { PromiseExtended, Table } from 'dexie'
import { NIVELES } from '../dominio/esquema'
import { analizarId, calcularOrden, interpretarReferencia, normalizarStrong, ordenDeId } from '../dominio/referencias'
import { extraerPalabras, normalizar } from '../dominio/texto'
import { bd as bdPrincipal, type BibliaBD, type FilaVersiculo } from './bd'

const existe = <T>(valor: T | undefined): valor is T => valor !== undefined
const enOrdenCanonico = (a: string, b: string) => ordenDeId(a) - ordenDeId(b)

export function obtenerCapitulo(libroId: string, capitulo: number, bd: BibliaBD = bdPrincipal): Promise<FilaVersiculo[]> {
  const ref = analizarId(`${libroId}-${capitulo}-1`)
  if (!ref) return Promise.resolve([])
  const { orden } = ref.libro
  return bd.versiculos.where('orden').between(calcularOrden(orden, capitulo, 0), calcularOrden(orden, capitulo + 1, 0)).toArray()
}

/** Lo necesario para mostrar un capítulo: texto, secciones, subrayados y entradas enlazadas. */
export async function obtenerLectura(libroId: string, capitulo: number, bd: BibliaBD = bdPrincipal) {
  const ref = analizarId(`${libroId}-${capitulo}-1`)
  if (!ref) return null
  const inicio = calcularOrden(ref.libro.orden, capitulo, 0)
  const fin = calcularOrden(ref.libro.orden, capitulo + 1, 0)

  return bd.transaction('r', bd.tables, async () => {
    const [libro, versiculos, secciones, categorias] = await Promise.all([
      bd.libros.get(libroId),
      bd.versiculos.where('orden').between(inicio, fin).toArray(),
      bd.secciones.where('libro_id').equals(libroId).sortBy('orden_inicio'),
      bd.categorias_subrayado.toArray(),
    ])
    const [subrayados, entradas] = await Promise.all([
      bd.subrayados.where('versiculo_id').anyOf(versiculos.map((v) => v.id)).toArray(),
      bd.diccionarios.where('id').anyOf([...new Set(versiculos.flatMap((v) => v.enlaces_diccionarios ?? []))]).toArray(),
    ])
    return {
      libro,
      versiculos,
      secciones: secciones.filter((s) => s.orden_inicio < fin && s.orden_fin >= inicio),
      categorias,
      subrayados,
      entradas,
    }
  })
}

export type Lectura = NonNullable<Awaited<ReturnType<typeof obtenerLectura>>>

/** Reúne todo lo que la aplicación sabe sobre un versículo. */
export async function obtenerEstudio(versiculoId: string, bd: BibliaBD = bdPrincipal) {
  const ref = analizarId(versiculoId)
  if (!ref) return null
  const orden = ordenDeId(versiculoId)

  return bd.transaction('r', bd.tables, async () => {
    const [versiculo, libro, secciones, capas, entradasQueCitan, cadenasOrdenadas, salientes, entrantes, relatos] =
      await Promise.all([
        bd.versiculos.get(versiculoId),
        bd.libros.get(ref.libro.id),
        bd.secciones.where('libro_id').equals(ref.libro.id).toArray(),
        bd.capas_estudio.where('versiculo_id').equals(versiculoId).toArray(),
        bd.diccionarios.where('citas_clave').equals(versiculoId).toArray(),
        bd.cadenas_tematicas.where('versiculos_ordenados').equals(versiculoId).toArray(),
        bd.referencias_cruzadas.where('origen_id').equals(versiculoId).toArray(),
        bd.referencias_cruzadas.where('destino_id').equals(versiculoId).toArray(),
        bd.armonia_evangelios.where('libros').equals(ref.libro.id).toArray(),
      ])
    const [definiciones, entradasEnlazadas, cadenasEnlazadas, eventos, subrayados, notas, bosquejos] = await Promise.all([
      bd.diccionario_strong.bulkGet(versiculo?.codigos_strong ?? []),
      bd.diccionarios.bulkGet(versiculo?.enlaces_diccionarios ?? []),
      bd.cadenas_tematicas.bulkGet(versiculo?.cadenas_tematicas ?? []),
      bd.cronologia.where('citas_clave').equals(versiculoId).toArray(),
      bd.subrayados.where('versiculo_id').equals(versiculoId).toArray(),
      bd.notas.where('versiculo_id').equals(versiculoId).toArray(),
      bd.bosquejos.where('pasajes').equals(versiculoId).toArray(),
    ])
    const definicionPorCodigo = new Map(definiciones.filter(existe).map((d) => [d.codigo, d]))
    const unirPorId = <T extends { id: string }>(...listas: T[][]) => [...new Map(listas.flat().map((x) => [x.id, x])).values()]

    return {
      versiculo,
      libro,
      secciones: secciones.filter((s) => s.orden_inicio <= orden && orden <= s.orden_fin),
      capas: capas.sort((a, b) => NIVELES.indexOf(a.nivel) - NIVELES.indexOf(b.nivel)),
      /** Cada fragmento con su definición; undefined si el código aún no está en el diccionario. */
      strong: (versiculo?.palabras_strong ?? []).map((p) => ({ ...p, definicion: definicionPorCodigo.get(p.codigo) })),
      /** Enlazadas desde el versículo o que lo citan. */
      entradas: unirPorId(entradasEnlazadas.filter(existe), entradasQueCitan),
      cadenas: unirPorId(cadenasEnlazadas.filter(existe), cadenasOrdenadas),
      referencias: [...new Set([...salientes.map((r) => r.destino_id), ...entrantes.map((r) => r.origen_id)])].sort(enOrdenCanonico),
      armonia: relatos.filter((r) => r.pasajes.some((p) => ordenDeId(p.inicio) <= orden && orden <= ordenDeId(p.fin))),
      eventos,
      subrayados,
      notas,
      bosquejos,
    }
  })
}

export type EstudioVersiculo = NonNullable<Awaited<ReturnType<typeof obtenerEstudio>>>

/** Concordancia: todos los versículos donde aparece un código Strong. */
export function versiculosConStrong(codigo: string, bd: BibliaBD = bdPrincipal): Promise<FilaVersiculo[]> {
  return bd.versiculos.where('codigos_strong').equals(normalizarStrong(codigo)).sortBy('orden')
}

/** Recorrido de una cadena temática, al estilo Thompson: eslabón anterior y siguiente. */
export async function eslabonesVecinos(cadenaId: string, versiculoId: string, bd: BibliaBD = bdPrincipal) {
  const eslabones = (await bd.cadenas_tematicas.get(cadenaId))?.versiculos_ordenados ?? []
  const i = eslabones.indexOf(versiculoId)
  return i < 0 ? {} : { anterior: eslabones[i - 1], siguiente: eslabones[i + 1] }
}

/**
 * Versículos que contienen todas las palabras (o prefijos) de la consulta, sin importar tildes
 * ni mayúsculas. El total permite avisar cuando hay más resultados que los mostrados.
 */
export async function buscarVersiculos(consulta: string, limite = 100, bd: BibliaBD = bdPrincipal) {
  const palabras = extraerPalabras(consulta)
  if (palabras.length === 0) return { total: 0, versiculos: [] }
  const grupos = await Promise.all(
    palabras.map((p) => bd.versiculos.where('palabras').startsWith(p).primaryKeys().then((ids) => new Set(ids))),
  )
  const [menor, ...resto] = grupos.sort((a, b) => a.size - b.size)
  const ids = [...menor!].filter((id) => resto.every((g) => g.has(id))).sort(enOrdenCanonico)
  const versiculos = (await bd.versiculos.bulkGet(ids.slice(0, limite))).filter(existe)
  return { total: ids.length, versiculos }
}

/** Buscador general: reconoce referencias, códigos Strong, temas, entradas de diccionario y texto. */
export async function buscarTodo(consulta: string, limite = 30, bd: BibliaBD = bdPrincipal) {
  const codigo = /^\s*[hg]\d+\s*$/i.test(consulta) ? normalizarStrong(consulta) : null
  const inicio = normalizar(consulta).trim()
  const [primera, ...otras] = extraerPalabras(consulta)
  if (!inicio) return null

  const [texto, strong, conStrong, cadenas, entradas] = await Promise.all([
    codigo ? { total: 0, versiculos: [] } : buscarVersiculos(consulta, limite, bd),
    codigo ? bd.diccionario_strong.get(codigo) : undefined,
    codigo ? versiculosConStrong(codigo, bd) : [],
    primera ? bd.cadenas_tematicas.where('palabras').startsWith(primera).distinct().toArray() : [],
    bd.diccionarios.filter((e) => e.nombre_orden.startsWith(inicio)).limit(8).toArray(),
  ])
  return {
    referencia: interpretarReferencia(consulta),
    strong: codigo && (strong || conStrong.length > 0) ? { codigo, definicion: strong } : null,
    cadenas: cadenas.filter((c) => otras.every((o) => c.palabras.some((p) => p.startsWith(o)))),
    entradas,
    total: codigo ? conStrong.length : texto.total,
    versiculos: codigo ? conStrong.slice(0, limite) : texto.versiculos,
  }
}

/** Vínculos que apuntan a registros todavía no cargados. Es información útil, no un error. */
export async function revisarIntegridad(bd: BibliaBD = bdPrincipal) {
  /*
   * Todas las lecturas se lanzan a la vez y el cálculo se hace al final. Encadenar aquí muchos
   * await dentro de la transacción hace que falle con PrematureCommitError bajo useLiveQuery.
   */
  const usadas = (tabla: Table, indice: string) => tabla.orderBy(indice).uniqueKeys() as PromiseExtended<string[]>
  const [citas, enlaces, strong, cadenas, categorias, existentes] = await bd.transaction('r', bd.tables, () =>
    Promise.all([
      Promise.all([
        usadas(bd.diccionarios, 'citas_clave'),
        usadas(bd.cadenas_tematicas, 'versiculos_ordenados'),
        usadas(bd.cronologia, 'citas_clave'),
        usadas(bd.referencias_cruzadas, 'origen_id'),
        usadas(bd.referencias_cruzadas, 'destino_id'),
        usadas(bd.subrayados, 'versiculo_id'),
        usadas(bd.notas, 'versiculo_id'),
        usadas(bd.bosquejos, 'pasajes'),
      ]),
      Promise.all([usadas(bd.versiculos, 'enlaces_diccionarios'), usadas(bd.cronologia, 'enlaces_diccionarios')]),
      usadas(bd.versiculos, 'codigos_strong'),
      usadas(bd.versiculos, 'cadenas_tematicas'),
      usadas(bd.subrayados, 'categoria_id'),
      Promise.all([
        bd.diccionario_strong.toCollection().primaryKeys(),
        bd.diccionarios.toCollection().primaryKeys(),
        bd.cadenas_tematicas.toCollection().primaryKeys(),
        bd.categorias_subrayado.toCollection().primaryKeys(),
        bd.versiculos.toCollection().primaryKeys(),
      ]),
    ]),
  )
  const faltantes = (ids: string[], presentes: string[]) => {
    const conjunto = new Set(presentes)
    return [...new Set(ids)].filter((id) => !conjunto.has(id))
  }
  return {
    strong: faltantes(strong, existentes[0]),
    diccionarios: faltantes(enlaces.flat(), existentes[1]),
    cadenas: faltantes(cadenas, existentes[2]),
    categorias: faltantes(categorias, existentes[3]),
    versiculos: faltantes(citas.flat(), existentes[4]).sort(enOrdenCanonico),
  }
}
