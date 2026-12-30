interface Descargas {
  save(archivo: { filename: string; data: Blob }): Promise<unknown>
}
declare global {
  interface Window {
    /** Solo existe en la vista previa alojada en claude.ai, que bloquea las descargas normales. */
    claude?: { use(nombre: 'downloads'): Promise<Descargas | null> }
  }
}

/** Ofrece guardar un archivo. Devuelve false si la persona lo rechaza o la vista no lo permite. */
export async function descargar(nombre: string, contenido: string): Promise<boolean> {
  const datos = new Blob([contenido], { type: 'application/json' })
  if (window.claude) {
    try {
      const descargas = await window.claude.use('downloads')
      if (!descargas) return false
      await descargas.save({ filename: nombre, data: datos })
      return true
    } catch (error) {
      console.warn(error)
      return false
    }
  }
  const url = URL.createObjectURL(datos)
  const enlace = document.createElement('a')
  enlace.href = url
  enlace.download = nombre
  enlace.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return true
}
