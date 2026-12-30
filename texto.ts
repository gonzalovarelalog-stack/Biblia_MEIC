/** Palabras tan frecuentes que solo ocuparían espacio en el índice de búsqueda. */
const PALABRAS_VACIAS = new Set(
  'a al con de del el en la las lo los o para por que se su sus un una y e'.split(' '),
)

/** Minúsculas y sin tildes, pero conservando la ñ ("año" y "ano" son palabras distintas). */
export function normalizar(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/n\u0303/g, 'ñ')
    .replace(/\p{Mn}/gu, '')
    .normalize('NFC')
}

const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Patrón que encuentra cualquiera de los fragmentos como palabras completas, sin distinguir mayúsculas. */
export function patronDePalabras(fragmentos: string[]): RegExp {
  return new RegExp(`(?<![\\p{L}\\p{N}])(${fragmentos.map(escapar).join('|')})(?![\\p{L}\\p{N}])`, 'giu')
}

const esLetra = (c: string | undefined) => c !== undefined && /[\p{L}\p{N}]/u.test(c)

/**
 * Posición de un fragmento como palabra completa a partir de «desde», o -1.
 * Se llama cientos de miles de veces al importar: evita crear una expresión regular por fragmento.
 */
export function buscarFragmento(texto: string, fragmento: string, desde: number): number {
  const donde = texto.toLowerCase()
  const que = fragmento.toLowerCase()
  if (!que) return -1
  for (let i = donde.indexOf(que, desde); i >= 0; i = donde.indexOf(que, i + 1)) {
    if (!esLetra(donde[i - 1]) && !esLetra(donde[i + que.length])) return i
  }
  return -1
}

/** Palabras únicas y normalizadas de uno o varios textos, listas para indexar o buscar. */
export function extraerPalabras(...textos: Array<string | undefined>): string[] {
  const palabras = normalizar(textos.filter(Boolean).join(' ')).match(/[\p{L}\p{N}]+/gu) ?? []
  return [...new Set(palabras)].filter((p) => !PALABRAS_VACIAS.has(p))
}
