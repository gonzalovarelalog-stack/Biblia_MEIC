/** Conversión de registros JSON a filas de la base de datos (añade los campos derivados). */
import { CANON_POR_ID } from '../dominio/canon'
import type {
  ArchivoBiblia,
  Bosquejo,
  CadenaTematica,
  CapasEstudio,
  EntradaStrong,
  Libro,
  Nota,
  ReferenciaCruzada,
  RelatoArmonia,
  Seccion,
  Subrayado,
  Versiculo,
} from '../dominio/esquema'
import { analizarId, ordenDeId } from '../dominio/referencias'
import { extraerPalabras, normalizar } from '../dominio/texto'
import type {
  FilaArmonia,
  FilaBosquejo,
  FilaCadena,
  FilaCapa,
  FilaDiccionario,
  FilaLibro,
  FilaNota,
  FilaReferencia,
  FilaSeccion,
  FilaStrong,
  FilaSubrayado,
  FilaVersiculo,
} from './bd'

const libroDe = (versiculoId: string) => analizarId(versiculoId)!.libro.id
const unicos = <T>(valores: T[]) => [...new Set(valores)]

export const filaLibro = (l: Libro): FilaLibro => ({ ...l, orden: CANON_POR_ID.get(l.id)!.orden })

export const filaSeccion = (s: Seccion): FilaSeccion => ({
  ...s,
  libro_id: libroDe(s.inicio),
  orden_inicio: ordenDeId(s.inicio),
  orden_fin: ordenDeId(s.fin),
})

export function filaVersiculo(v: Omit<Versiculo, 'capas_estudio'>): FilaVersiculo {
  return {
    ...v,
    orden: ordenDeId(v.id),
    codigos_strong: unicos((v.palabras_strong ?? []).map((p) => p.codigo)),
    palabras: extraerPalabras(v.texto),
  }
}

export function filasCapas(versiculo_id: string, capas: CapasEstudio): FilaCapa[] {
  const comunes = (nivel: keyof CapasEstudio, ...textos: Array<string | undefined>) => ({
    id: `${versiculo_id}|${nivel}`,
    versiculo_id,
    palabras: extraerPalabras(...textos),
  })
  const { principiante, devocional, academico } = capas
  const filas: FilaCapa[] = []
  if (principiante) {
    filas.push({ ...comunes('principiante', principiante), nivel: 'principiante', contenido: principiante })
  }
  if (devocional) {
    filas.push({ ...comunes('devocional', ...Object.values(devocional)), nivel: 'devocional', contenido: devocional })
  }
  if (academico) {
    filas.push({ ...comunes('academico', ...Object.values(academico)), nivel: 'academico', contenido: academico })
  }
  return filas
}

export const filaStrong = (s: EntradaStrong): FilaStrong => ({
  ...s,
  palabras: extraerPalabras(s.transliteracion, s.definicion),
})

export function filasDiccionarios(d: NonNullable<ArchivoBiblia['diccionarios']>): FilaDiccionario[] {
  const comunes = (nombre: string, alias: string[] | undefined, cuerpo: string) => ({
    nombre_orden: normalizar(nombre),
    palabras: extraerPalabras(nombre, ...(alias ?? []), cuerpo),
  })
  return [
    ...(d.personajes ?? []).map((e) => ({ ...e, ...comunes(e.nombre, e.alias, e.biografia), tipo: 'personajes' as const })),
    ...(d.lugares ?? []).map((e) => ({ ...e, ...comunes(e.nombre, e.alias, e.importancia_historica), tipo: 'lugares' as const })),
    ...(d.teologico ?? []).map((e) => ({ ...e, ...comunes(e.termino, e.alias, e.definicion), tipo: 'teologico' as const })),
    ...(d.cultural ?? []).map((e) => ({ ...e, ...comunes(e.termino, e.alias, e.definicion), tipo: 'cultural' as const })),
  ]
}

export const filaCadena = (c: CadenaTematica): FilaCadena => ({ ...c, palabras: extraerPalabras(c.titulo, c.descripcion) })

export const filaReferencia = (r: ReferenciaCruzada): FilaReferencia => ({ ...r, id: `${r.origen_id}|${r.destino_id}` })

export const filaArmonia = (r: RelatoArmonia): FilaArmonia => ({
  ...r,
  libros: unicos(r.pasajes.map((p) => libroDe(p.inicio))),
})

export const filaSubrayado = (s: Subrayado): FilaSubrayado => ({
  ...s,
  id: `${s.versiculo_id}|${s.categoria_id}|${s.inicio === undefined ? 'completo' : `${s.inicio}-${s.fin}`}`,
})

export const filaNota = (n: Nota): FilaNota => ({
  ...n,
  fecha_modificacion: n.fecha_modificacion ?? n.fecha,
  palabras: extraerPalabras(n.titulo, n.contenido),
})

export const filaBosquejo = (b: Bosquejo): FilaBosquejo => ({
  ...b,
  fecha_modificacion: b.fecha_modificacion ?? b.fecha,
  palabras: extraerPalabras(b.titulo, b.introduccion, b.conclusion, ...b.puntos.flatMap((p) => [p.titulo, p.contenido])),
})
