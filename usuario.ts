/** Lectura y escritura de los datos personales. */
import type { Preferencias } from '../dominio/esquema'
import { bd as bdPrincipal, type BibliaBD } from './bd'
import { filaNota, filaSubrayado } from './filas'

const PREFERENCIAS_INICIALES: Preferencias = {
  tema: 'claro',
  tamano_letra: 20,
  capas_activas: ['devocional', 'academico'],
  ultima_lectura: 'JHN-3-16',
}

export const LETRA_MINIMA = 14
export const LETRA_MAXIMA = 36

export async function leerPreferencias(bd: BibliaBD = bdPrincipal): Promise<Preferencias> {
  return (await bd.ajustes.get('preferencias')) ?? PREFERENCIAS_INICIALES
}

/** Lee y escribe en una transacción, para que varios clics rápidos no se pisen. */
export function cambiarPreferencias(
  cambio: (actual: Preferencias) => Partial<Preferencias>,
  bd: BibliaBD = bdPrincipal,
): Promise<void> {
  return bd.transaction('rw', bd.ajustes, async () => {
    const actual = await leerPreferencias(bd)
    await bd.ajustes.put({ ...actual, ...cambio(actual), clave: 'preferencias' })
  })
}

export const cambiarLetra = (paso: number) =>
  cambiarPreferencias((p) => ({ tamano_letra: Math.min(LETRA_MAXIMA, Math.max(LETRA_MINIMA, p.tamano_letra + paso)) }))

export interface BorradorNota {
  id?: string
  versiculo_id: string
  titulo: string
  contenido: string
}

export function guardarNota(borrador: BorradorNota, bd: BibliaBD = bdPrincipal): Promise<string> {
  return bd.transaction('rw', bd.notas, async () => {
    const ahora = new Date().toISOString()
    const id = borrador.id ?? `NOTA-${crypto.randomUUID()}`
    const anterior = await bd.notas.get(id)
    await bd.notas.put(filaNota({ ...borrador, id, fecha: anterior?.fecha ?? ahora, fecha_modificacion: ahora }))
    return id
  })
}

export const borrarNota = (id: string, bd: BibliaBD = bdPrincipal): Promise<void> => bd.notas.delete(id)

/** Un color por versículo completo: elegir otro lo cambia y repetir el mismo lo quita. */
export function alternarSubrayado(versiculo_id: string, categoria_id: string, bd: BibliaBD = bdPrincipal): Promise<void> {
  return bd.transaction('rw', bd.subrayados, async () => {
    const completos = (await bd.subrayados.where('versiculo_id').equals(versiculo_id).toArray()).filter(
      (s) => s.inicio === undefined,
    )
    await bd.subrayados.bulkDelete(completos.map((s) => s.id))
    if (!completos.some((s) => s.categoria_id === categoria_id)) {
      await bd.subrayados.put(filaSubrayado({ versiculo_id, categoria_id }))
    }
  })
}
