import { useState, type ChangeEvent } from 'react'
import { crearRespaldo, ErrorDeArchivo, importarArchivo, leerArchivo, type AlcanceRespaldo, type ModoImportacion } from '../datos/respaldo'
import type { ArchivoBiblia } from '../dominio/esquema'
import { descargar } from './descargar'
import { ListaBreve, numero } from './ListaBreve'

type Mensaje = { tipo: 'exito' | 'error'; titulo: string; detalles: string[] }

export function Respaldo() {
  const [porImportar, setPorImportar] = useState<{ nombre: string; archivo: ArchivoBiblia } | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [mensaje, setMensaje] = useState<Mensaje | null>(null)

  async function ejecutar(accion: () => Promise<Mensaje | null>) {
    setOcupado(true)
    setMensaje(null)
    try {
      setMensaje(await accion())
    } catch (error) {
      if (!(error instanceof ErrorDeArchivo)) console.error(error)
      setMensaje(
        error instanceof ErrorDeArchivo
          ? { tipo: 'error', titulo: `${error.message} No se cambió ningún dato.`, detalles: error.detalles }
          : { tipo: 'error', titulo: 'No se pudo completar la operación. No se cambió ningún dato.', detalles: [] },
      )
    } finally {
      setOcupado(false)
    }
  }

  const exportar = (alcance: AlcanceRespaldo) =>
    ejecutar(async () => {
      const nombre = `biblia-estudio-pro-${alcance}.json`
      const guardado = await descargar(nombre, JSON.stringify(await crearRespaldo(alcance), null, 2))
      return guardado
        ? { tipo: 'exito', titulo: `Respaldo creado: ${nombre}`, detalles: [] }
        : { tipo: 'error', titulo: 'No se guardó el respaldo. Puedes volver a intentarlo.', detalles: [] }
    })

  function elegirArchivo(evento: ChangeEvent<HTMLInputElement>) {
    const seleccionado = evento.target.files?.[0]
    evento.target.value = '' // permite volver a elegir el mismo archivo
    if (!seleccionado) return
    setPorImportar(null)
    void ejecutar(async () => {
      setPorImportar({ nombre: seleccionado.name, archivo: leerArchivo(await seleccionado.text()) })
      return null
    })
  }

  const importar = (archivo: ArchivoBiblia, modo: ModoImportacion) =>
    ejecutar(async () => {
      const r = await importarArchivo(archivo, modo)
      setPorImportar(null)
      const conservados = r.conservados ? ` Se conservaron ${r.conservados} notas o bosquejos más recientes.` : ''
      return { tipo: 'exito', titulo: `Importación terminada: ${numero.format(r.registros)} registros.${conservados}`, detalles: r.advertencias }
    })

  return (
    <div className="space-y-6 text-sm">
      <section>
        <h3 className="rotulo">Exportar</h3>
        <p className="mt-1 mb-3 text-suave">Guarda el archivo en tu repositorio privado de GitHub.</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="boton boton-principal" disabled={ocupado} onClick={() => exportar('usuario')}>
            Exportar mis datos
          </button>
          <button type="button" className="boton" disabled={ocupado} onClick={() => exportar('completo')}>
            Exportar todo
          </button>
        </div>
      </section>
      <section>
        <h3 className="rotulo">Importar</h3>
        <p className="mt-1 mb-3 text-suave">Texto bíblico, contenido de estudio o un respaldo anterior.</p>
        <label className="boton cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-marino">
          Elegir archivo JSON
          <input type="file" accept=".json,application/json" className="sr-only" disabled={ocupado} onChange={elegirArchivo} />
        </label>
        {porImportar && (
          <div className="tarjeta mt-4">
            <p className="font-medium break-words">{porImportar.nombre}</p>
            <p className="mt-2">
              <strong>Fusionar</strong> añade y actualiza sin borrar. <strong>Reemplazar</strong> borra antes lo que tengas en
              las secciones incluidas en el archivo.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className="boton boton-principal" disabled={ocupado} onClick={() => importar(porImportar.archivo, 'fusionar')}>
                Fusionar
              </button>
              <button type="button" className="boton" disabled={ocupado} onClick={() => importar(porImportar.archivo, 'reemplazar')}>
                Reemplazar
              </button>
              <button type="button" className="boton" disabled={ocupado} onClick={() => setPorImportar(null)}>
                Cancelar
              </button>
            </div>
          </div>
        )}
      </section>
      <div aria-live="polite">
        {ocupado && <p>Procesando…</p>}
        {mensaje && (
          <div className={`break-words ${mensaje.tipo === 'error' ? 'text-error' : ''}`}>
            <p className="font-medium">{mensaje.titulo}</p>
            <ListaBreve elementos={mensaje.detalles} />
          </div>
        )}
      </div>
    </div>
  )
}
