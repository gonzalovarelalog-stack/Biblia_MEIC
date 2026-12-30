import type { FilaDiccionario, TipoDiccionario } from '../datos/bd'

export const DICCIONARIOS: Record<TipoDiccionario, { titulo: string; corto: string }> = {
  personajes: { titulo: 'Diccionario de Personajes', corto: 'Personajes' },
  lugares: { titulo: 'Diccionario de Lugares', corto: 'Lugares' },
  teologico: { titulo: 'Diccionario Teológico', corto: 'Teológico' },
  cultural: { titulo: 'Diccionario Cultural', corto: 'Cultural' },
}

export const TIPOS = Object.keys(DICCIONARIOS) as TipoDiccionario[]

export const nombreEntrada = (e: FilaDiccionario) => ('nombre' in e ? e.nombre : e.termino)
