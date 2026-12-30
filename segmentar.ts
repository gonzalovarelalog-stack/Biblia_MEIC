import { buscarFragmento, patronDePalabras } from '../dominio/texto'

export interface Segmento {
  texto: string
  /** Códigos Strong del fragmento. */
  codigos?: string[]
  /** Entrada de diccionario que se abre al pulsar el fragmento. */
  entradaId?: string
}

/** Divide el texto en fragmentos con Strong, nombres de diccionario y texto simple. */
export function segmentar(
  texto: string,
  palabrasStrong: ReadonlyArray<{ palabra: string; codigo: string }>,
  entradas: ReadonlyArray<{ id: string; nombres: string[] }>,
): Segmento[] {
  const idPorNombre = new Map(entradas.flatMap((e) => e.nombres.map((n) => [n.toLowerCase(), e.id] as const)))
  const nombres = [...idPorNombre.keys()].sort((a, b) => b.length - a.length)
  const patron = nombres.length ? patronDePalabras(nombres) : null

  const segmentos: Segmento[] = []
  const agregarSimple = (tramo: string) => {
    // Al dividir con un grupo de captura, los nombres quedan en las posiciones impares.
    for (const [i, parte] of (patron ? tramo.split(patron) : [tramo]).entries()) {
      if (parte) segmentos.push(i % 2 ? { texto: parte, entradaId: idPorNombre.get(parte.toLowerCase()) } : { texto: parte })
    }
  }

  let desde = 0
  let ultimo = null as { palabra: string; segmento: Segmento } | null
  for (const { palabra, codigo } of palabrasStrong) {
    // Otro código para el mismo fragmento. Si el código se repite, es otra aparición («santo, santo»).
    if (ultimo?.palabra === palabra && !ultimo.segmento.codigos!.includes(codigo)) {
      ultimo.segmento.codigos!.push(codigo)
      continue
    }
    const posicion = buscarFragmento(texto, palabra, desde)
    if (posicion < 0) continue
    agregarSimple(texto.slice(desde, posicion))
    const segmento: Segmento = { texto: texto.slice(posicion, posicion + palabra.length), codigos: [codigo] }
    segmentos.push(segmento)
    ultimo = { palabra, segmento }
    desde = posicion + palabra.length
  }
  agregarSimple(texto.slice(desde))
  return segmentos
}
