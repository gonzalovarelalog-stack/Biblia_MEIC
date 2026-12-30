import { useLiveQuery } from 'dexie-react-hooks'
import type { ReactNode } from 'react'
import { Citas } from '../componentes/Citas'
import { bd } from '../datos/bd'
import { formatearCita } from '../dominio/referencias'

export type Herramienta = 'cronologia' | 'armonia' | 'cadenas' | 'cuaderno'

const EVANGELIOS = [
  ['MAT', 'Mateo'],
  ['MRK', 'Marcos'],
  ['LUK', 'Lucas'],
  ['JHN', 'Juan'],
] as const

interface Props {
  irA: (id: string) => void
  abrirNota: (versiculoId: string) => void
  volver: () => void
}

export function Herramientas({ cual, ...p }: Props & { cual: Herramienta }) {
  return (
    <div className="mx-auto max-w-3xl px-5 py-8 sm:px-8">
      <button type="button" className="enlace mb-4 text-sm" onClick={p.volver}>
        Volver a la lectura
      </button>
      {{ cronologia: <Cronologia {...p} />, armonia: <Armonia {...p} />, cadenas: <Cadenas {...p} />, cuaderno: <Cuaderno {...p} /> }[cual]}
    </div>
  )
}

function Vista({ titulo, vacio, children }: { titulo: string; vacio: string | false; children: ReactNode }) {
  return (
    <>
      <h2 className="mb-6 text-3xl font-bold tracking-tight">{titulo}</h2>
      {vacio ? <p className="tarjeta">{vacio}</p> : children}
    </>
  )
}

function Cronologia({ irA }: Props) {
  const eventos = useLiveQuery(() => bd.cronologia.orderBy('anio_inicio').toArray())
  if (!eventos) return null
  return (
    <Vista titulo="Cronología" vacio={!eventos.length && 'Todavía no hay eventos. Impórtalos en la sección «cronologia» de un archivo JSON.'}>
      <ol className="space-y-6 border-l-2 border-linea pl-5">
        {eventos.map((e) => (
          <li key={e.id}>
            <p className="text-sm text-oro">{e.fecha_aproximada}</p>
            <h3 className="text-lg font-semibold">{e.titulo}</h3>
            <p className="mb-1">{e.descripcion}</p>
            <Citas ids={e.citas_clave ?? []} irA={irA} />
          </li>
        ))}
      </ol>
    </Vista>
  )
}

function Armonia({ irA }: Props) {
  const relatos = useLiveQuery(() => bd.armonia_evangelios.orderBy('orden').toArray())
  if (!relatos) return null
  return (
    <Vista
      titulo="Armonía de los Evangelios"
      vacio={!relatos.length && 'Todavía no hay relatos. Impórtalos en la sección «armonia_evangelios» de un archivo JSON.'}
    >
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-linea">
              <th className="py-2 pr-3">Relato</th>
              {EVANGELIOS.map(([id, nombre]) => (
                <th key={id} className="py-2 pr-3">
                  {nombre}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {relatos.map((r) => (
              <tr key={r.id} className="border-b border-linea align-top">
                <th className="py-2 pr-3 font-medium">{r.titulo}</th>
                {EVANGELIOS.map(([id]) => (
                  <td key={id} className="py-2 pr-3">
                    <Citas ids={r.pasajes.filter((p) => p.inicio.startsWith(id)).map((p) => p.inicio)} irA={irA} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Vista>
  )
}

function Cadenas({ irA }: Props) {
  const cadenas = useLiveQuery(() => bd.cadenas_tematicas.toArray())
  if (!cadenas) return null
  return (
    <Vista titulo="Cadenas Temáticas" vacio={!cadenas.length && 'Todavía no hay cadenas temáticas cargadas.'}>
      <div className="space-y-4">
        {cadenas.map((c) => (
          <section key={c.id} className="tarjeta">
            <h3 className="mb-1 text-lg font-semibold">{c.titulo}</h3>
            {c.descripcion && <p className="mb-2">{c.descripcion}</p>}
            <Citas ids={c.versiculos_ordenados} irA={irA} />
          </section>
        ))}
      </div>
    </Vista>
  )
}

function Cuaderno({ abrirNota }: Props) {
  const notas = useLiveQuery(() => bd.notas.orderBy('fecha_modificacion').reverse().toArray())
  if (!notas) return null
  return (
    <Vista titulo="Cuaderno" vacio={!notas.length && 'Aún no tienes notas. Elige un versículo y abre la pestaña «Notas».'}>
      <div className="space-y-4">
        {notas.map((n) => (
          <article key={n.id} className="tarjeta">
            <h3 className="text-lg font-semibold">{n.titulo || 'Sin título'}</h3>
            <button type="button" className="enlace text-sm" onClick={() => abrirNota(n.versiculo_id)}>
              Abrir en {formatearCita(n.versiculo_id)}
            </button>
            <p className="mt-2 break-words whitespace-pre-line">{n.contenido}</p>
          </article>
        ))}
      </div>
    </Vista>
  )
}
