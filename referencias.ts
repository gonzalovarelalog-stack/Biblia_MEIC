import { CANON, CANON_POR_ID, type LibroCanon } from './canon'
import { normalizar } from './texto'

export interface Referencia {
  libro: LibroCanon
  capitulo: number
  versiculo: number
}

/** Interpreta un identificador como "JHN-3-16". Devuelve null si no es una referencia válida. */
export function analizarId(id: string): Referencia | null {
  const partes = /^([1-3A-Z][A-Z]{2})-([1-9]\d{0,2})-([1-9]\d{0,2})$/.exec(id)
  if (!partes) return null
  const libro = CANON_POR_ID.get(partes[1]!)
  const capitulo = Number(partes[2])
  if (!libro || capitulo > libro.total_capitulos) return null
  return { libro, capitulo, versiculo: Number(partes[3]) }
}

/**
 * Número único y creciente en orden canónico: LLCCCVVV (libro, capítulo, versículo).
 * Permite leer capítulos y pasajes completos con una sola consulta por rango.
 */
export function calcularOrden(ordenLibro: number, capitulo: number, versiculo: number): number {
  return ordenLibro * 1_000_000 + capitulo * 1_000 + versiculo
}

export function ordenDeId(id: string): number {
  const ref = analizarId(id)
  if (!ref) throw new Error(`Referencia bíblica no válida: «${id}».`)
  return calcularOrden(ref.libro.orden, ref.capitulo, ref.versiculo)
}

/** "JHN-3-16" → "Juan 3:16" */
export function formatearCita(id: string): string {
  const ref = analizarId(id)
  return ref ? `${ref.libro.nombre} ${ref.capitulo}:${ref.versiculo}` : id
}

/** "h01254" → "H1254". Si no parece un código Strong, lo devuelve sin cambios. */
export function normalizarStrong(codigo: string): string {
  const partes = /^\s*([HG])0*([1-9]\d*)\s*$/i.exec(codigo)
  return partes ? `${partes[1]!.toUpperCase()}${partes[2]}` : codigo
}

const compactar = (s: string) => normalizar(s).replace(/[\s.]/g, '')

/** Interpreta lo que escribe una persona: "Juan 3:16", "jn 3.16", "1 Co 13", "Salmos". */
export function interpretarReferencia(entrada: string): string | null {
  const partes = /^\s*([1-3]?\s*[^\d\s:][^\d:]*?)\s*(?:(\d+)(?:\s*[:.,\s]\s*(\d+))?)?\s*$/.exec(entrada)
  if (!partes) return null
  const nombre = compactar(partes[1]!)
  const libro =
    CANON.find((l) => compactar(l.nombre) === nombre || compactar(l.abreviatura) === nombre) ??
    // Un comienzo de nombre solo cuenta si va con capítulo; suelto, es una palabra por buscar.
    (partes[2] && nombre.length >= 2 ? CANON.find((l) => compactar(l.nombre).startsWith(nombre)) : undefined)
  if (!libro) return null
  const id = `${libro.id}-${Number(partes[2] ?? 1)}-${Number(partes[3] ?? 1)}`
  return analizarId(id) ? id : null
}
