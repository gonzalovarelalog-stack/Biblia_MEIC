import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import { Citas } from '../componentes/Citas'
import { obtenerEstudio, obtenerLectura, type Lectura } from '../datos/consultas'
import { alternarSubrayado } from '../datos/usuario'
import { CANON } from '../dominio/canon'
import type { NivelEstudio, Preferencias } from '../dominio/esquema'
import { analizarId, formatearCita } from '../dominio/referencias'
import { nombreEntrada } from '../estudio/entradas'
import type { EstadoPanel } from '../estudio/PanelEstudio'
import { CAPAS } from './capas'
import { alternarCapa } from './Navegacion'
import { segmentar } from './segmentar'

interface Props {
  preferencias: Preferencias
  irA: (id: string) => void
  abrirPanel: (estado: EstadoPanel) => void
  abrirRespaldo: () => void
}

export function Lector({ preferencias, irA, abrirPanel, abrirRespaldo }: Props) {
  const seleccion = preferencias.ultima_lectura
  const { libro, capitulo } = analizarId(seleccion)!
  const clave = `${libro.id}-${capitulo}`
  const consulta = useLiveQuery(async () => ({ clave, datos: await obtenerLectura(libro.id, capitulo) }), [clave])
  const lectura = consulta?.clave === clave ? consulta.datos : null
  const activa = (n: NivelEstudio) => preferencias.capas_activas.includes(n)

  const seleccionado = useRef<HTMLDivElement>(null)
  const cargado = lectura !== null
  useEffect(() => {
    if (cargado) seleccionado.current?.scrollIntoView({ block: 'nearest' })
  }, [cargado, seleccion])

  if (!lectura) return null
  const { versiculos, secciones } = lectura
  const intro = lectura.libro?.introduccion_principiante
  const incompleto = versiculos.some((v, i) => v.versiculo !== i + 1)
  const anterior = capitulo > 1 ? { id: libro.id, capitulo: capitulo - 1 } : vecino(libro.orden - 1, 'ultimo')
  const siguiente = capitulo < libro.total_capitulos ? { id: libro.id, capitulo: capitulo + 1 } : vecino(libro.orden + 1, 'primero')

  return (
    <article className="mx-auto max-w-3xl px-5 py-8 sm:px-8">
      <h2 className="text-3xl font-bold tracking-tight">
        {libro.nombre} {capitulo}
      </h2>
      <p className="mt-1 text-suave">{[libro.testamento, ...new Set(versiculos.flatMap((v) => v.traduccion ?? []))].join(' · ')}</p>

      {activa('principiante') && intro && (
        <details className="tarjeta mt-5 text-sm leading-relaxed" open={capitulo === 1}>
          <summary className="font-semibold">Introducción a {libro.nombre}</summary>
          <p className="mt-2">
            <strong>Autor:</strong> {intro.autor}. <strong>Fecha:</strong> {intro.fecha_aproximada}
          </p>
          <p className="mt-2">{intro.proposito}</p>
          <ul className="mt-2">
            {intro.bosquejo_general.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        </details>
      )}

      {versiculos.length === 0 ? (
        <div className="tarjeta mt-6">
          <p className="font-medium">Este capítulo todavía no tiene texto cargado.</p>
          <p className="mt-1 text-sm text-suave">Importa un archivo JSON con sus versículos para leerlo sin conexión.</p>
          <button type="button" className="boton boton-principal mt-4" onClick={abrirRespaldo}>
            Importar texto
          </button>
        </div>
      ) : (
        <div className="mt-6 space-y-2" style={{ fontSize: preferencias.tamano_letra }}>
          {versiculos.map((v, i) => {
            const previo = versiculos[i - 1]?.orden ?? 0
            const titulos = secciones.filter((s) => s.orden_inicio <= v.orden && v.orden <= s.orden_fin && previo < s.orden_inicio)
            // Una sección que viene del capítulo anterior repite su título en el primer versículo.
            const visibles = i === 0 ? secciones.filter((s) => s.orden_inicio <= v.orden && v.orden <= s.orden_fin) : titulos
            return (
              <div key={v.id}>
                {visibles.map((s) => (
                  <div key={s.id} className="mt-6 mb-3">
                    <h3 className="text-xl font-semibold">{s.titulo}</h3>
                    {activa('principiante') && s.resumen && <p className="mt-1 text-base text-suave">{s.resumen}</p>}
                  </div>
                ))}
                {v.id === seleccion ? (
                  <div ref={seleccionado} className="scroll-my-24">
                    <Seleccionado versiculo={v} lectura={lectura} activa={activa} irA={irA} abrirPanel={abrirPanel} />
                  </div>
                ) : (
                  <Texto versiculo={v} lectura={lectura} mostrarStrong={false} abrirPanel={abrirPanel} seleccionar={() => irA(v.id)} />
                )}
              </div>
            )
          })}
          {incompleto && (
            <p className="pt-4 text-sm text-suave">
              Faltan versículos de este capítulo.{' '}
              <button type="button" className="enlace" onClick={abrirRespaldo}>
                Importar texto
              </button>
            </p>
          )}
        </div>
      )}

      <nav aria-label="Cambiar de capítulo" className="mt-10 flex justify-between gap-3">
        {anterior ? (
          <button type="button" className="boton" onClick={() => irA(`${anterior.id}-${anterior.capitulo}-1`)}>
            <ChevronLeft size={16} aria-hidden /> {nombreDe(anterior)}
          </button>
        ) : (
          <span />
        )}
        {siguiente && (
          <button type="button" className="boton" onClick={() => irA(`${siguiente.id}-${siguiente.capitulo}-1`)}>
            {nombreDe(siguiente)} <ChevronRight size={16} aria-hidden />
          </button>
        )}
      </nav>
    </article>
  )
}

function vecino(orden: number, extremo: 'primero' | 'ultimo') {
  const libro = CANON[orden - 1]
  return libro && { id: libro.id, capitulo: extremo === 'primero' ? 1 : libro.total_capitulos }
}

const nombreDe = (c: { id: string; capitulo: number }) => `${CANON.find((l) => l.id === c.id)!.nombre} ${c.capitulo}`

type FilaV = Lectura['versiculos'][number]

function Texto(p: {
  versiculo: FilaV
  lectura: Lectura
  mostrarStrong: boolean
  abrirPanel: Props['abrirPanel']
  seleccionar?: () => void
}) {
  const { versiculo: v, lectura } = p
  const enlazadas = lectura.entradas
    .filter((e) => v.enlaces_diccionarios?.includes(e.id))
    .map((e) => ({ id: e.id, nombres: [nombreEntrada(e), ...(e.alias ?? [])] }))
  const marca = lectura.subrayados.find((s) => s.versiculo_id === v.id && s.inicio === undefined)
  const color = lectura.categorias.find((c) => c.id === marca?.categoria_id)?.color_hex
  const fondo = color ? { backgroundColor: `color-mix(in srgb, ${color} 45%, transparent)` } : undefined

  return (
    <p
      onClick={p.seleccionar}
      className={`${p.mostrarStrong ? 'leading-[2.5]' : 'leading-relaxed'} ${p.seleccionar ? 'cursor-pointer rounded-lg px-3 py-1 hover:bg-activo/50' : ''}`}
    >
      {p.seleccionar ? (
        <button type="button" aria-label={`Estudiar ${formatearCita(v.id)}`} className="mr-2 text-[0.8em] text-suave tabular-nums">
          {v.versiculo}
        </button>
      ) : (
        <span className="mr-2 text-[0.8em] font-semibold text-oro tabular-nums">{v.versiculo}</span>
      )}
      <span className="box-decoration-clone rounded-sm" style={fondo}>
        {segmentar(v.texto, p.mostrarStrong ? (v.palabras_strong ?? []) : [], enlazadas).map((s, i) => {
          if (s.codigos) {
            return (
              <span key={i} className="inline-flex flex-col items-center align-baseline leading-tight">
                {s.texto}
                <span className="flex gap-1">
                  {s.codigos.map((codigo) => (
                    <button
                      key={codigo}
                      type="button"
                      aria-label={`${s.texto}: código Strong ${codigo}`}
                      onClick={() => p.abrirPanel({ pestana: 'strong', codigo })}
                      className="rounded bg-activo px-1 py-0.5 text-[11px] leading-none font-medium text-marino hover:bg-marino hover:text-sobre-marino"
                    >
                      {codigo}
                    </button>
                  ))}
                </span>
              </span>
            )
          }
          if (s.entradaId) {
            const { entradaId } = s
            return (
              <button
                key={i}
                type="button"
                className="underline decoration-oro decoration-dotted underline-offset-4"
                onClick={(e) => {
                  e.stopPropagation()
                  p.abrirPanel({ pestana: 'diccionarios', entradaId })
                }}
              >
                {s.texto}
              </button>
            )
          }
          return s.texto
        })}
      </span>
    </p>
  )
}

function Seleccionado(p: {
  versiculo: FilaV
  lectura: Lectura
  activa: (n: NivelEstudio) => boolean
  irA: Props['irA']
  abrirPanel: Props['abrirPanel']
}) {
  const { id } = p.versiculo
  const consulta = useLiveQuery(async () => ({ id, datos: await obtenerEstudio(id) }), [id])
  const estudio = consulta?.id === id ? consulta.datos : null
  const marca = p.lectura.subrayados.find((s) => s.versiculo_id === id && s.inicio === undefined)

  return (
    <div className="rounded-xl border border-borde-seleccion bg-seleccion p-4">
      <Texto versiculo={p.versiculo} lectura={p.lectura} mostrarStrong={p.activa('academico')} abrirPanel={p.abrirPanel} />

      {p.lectura.categorias.length > 0 && (
        <div role="group" aria-label="Subrayar" className="mt-3 flex flex-wrap items-center gap-2 text-xs">
          {p.lectura.categorias.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={marca?.categoria_id === c.id}
              onClick={() => void alternarSubrayado(id, c.id)}
              className="flex min-h-8 items-center gap-1.5 rounded-full border border-linea bg-hoja px-2.5 aria-pressed:border-tinta aria-pressed:font-semibold"
            >
              <span aria-hidden className="size-3 rounded-full" style={{ backgroundColor: c.color_hex }} />
              {c.nombre}
            </button>
          ))}
        </div>
      )}

      {estudio?.capas
        .filter((c) => p.activa(c.nivel))
        .map((c) => (
          <Nota key={c.id} nivel={c.nivel}>
            {c.nivel === 'principiante' && <p>{c.contenido}</p>}
            {c.nivel === 'devocional' && (
              <>
                <p>{c.contenido.nota}</p>
                {c.contenido.pregunta_reflexion && <p className="font-medium">{c.contenido.pregunta_reflexion}</p>}
              </>
            )}
            {c.nivel === 'academico' && (
              <>
                {c.contenido.contexto_historico && <p>{c.contenido.contexto_historico}</p>}
                {c.contenido.nota_patristica && <p>{c.contenido.nota_patristica}</p>}
                {c.contenido.nota_teologia_historica && <p>{c.contenido.nota_teologia_historica}</p>}
              </>
            )}
          </Nota>
        ))}

      {p.activa('ensenanza') && estudio && (estudio.cadenas.length > 0 || estudio.referencias.length > 0) && (
        <Nota nivel="ensenanza">
          {estudio.cadenas.map((c) => (
            <div key={c.id}>
              <p className="font-medium">{c.titulo}</p>
              <Citas ids={c.versiculos_ordenados} irA={p.irA} actual={id} />
            </div>
          ))}
          {estudio.referencias.length > 0 && (
            <div>
              <p className="font-medium">Referencias cruzadas</p>
              <Citas ids={estudio.referencias} irA={p.irA} />
            </div>
          )}
        </Nota>
      )}
    </div>
  )
}

function Nota({ nivel, children }: { nivel: NivelEstudio; children: ReactNode }) {
  const { nombre, icono: Icono } = CAPAS[nivel]
  return (
    <section className="mt-3 rounded-lg border border-linea bg-hoja p-4 text-sm leading-relaxed">
      <div className="mb-1 flex items-center justify-between">
        <h4 className="flex items-center gap-2 font-semibold text-oro">
          <Icono size={16} aria-hidden /> {nombre}
        </h4>
        <button
          type="button"
          aria-label={`Ocultar capa ${nombre}`}
          title="Ocultar capa"
          className="-my-1 grid size-8 place-items-center rounded-md text-suave hover:bg-activo"
          onClick={() => void alternarCapa(nivel)}
        >
          <X size={16} aria-hidden />
        </button>
      </div>
      <div className="space-y-2">{children}</div>
    </section>
  )
}
