import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowLeft, Pencil, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Citas } from '../componentes/Citas'
import { bd, type FilaDiccionario, type FilaNota, type FilaStrong, type TipoDiccionario } from '../datos/bd'
import { obtenerEstudio, versiculosConStrong, type EstudioVersiculo } from '../datos/consultas'
import { borrarNota, guardarNota } from '../datos/usuario'
import { formatearCita } from '../dominio/referencias'
import { DICCIONARIOS, nombreEntrada, TIPOS } from './entradas'

export type Pestana = 'diccionarios' | 'strong' | 'notas' | 'referencias'

/** Qué muestra el panel: lo del versículo o, si se pulsó algo concreto, esa entrada o código. */
export interface EstadoPanel {
  pestana: Pestana
  entradaId?: string
  codigo?: string
}

const PESTANAS: Array<[Pestana, string]> = [
  ['diccionarios', 'Diccionarios'],
  ['strong', 'Strong'],
  ['notas', 'Notas'],
  ['referencias', 'Referencias'],
]

interface Props {
  versiculoId: string
  estado: EstadoPanel
  cambiar: (estado: EstadoPanel) => void
  irA: (id: string) => void
}

export function PanelEstudio({ versiculoId, estado, cambiar, irA }: Props) {
  const lectura = useLiveQuery(async () => ({ id: versiculoId, datos: await obtenerEstudio(versiculoId) }), [versiculoId])
  const estudio = lectura?.id === versiculoId ? lectura.datos : null

  return (
    <div className="p-4 text-sm leading-relaxed">
      <div role="group" aria-label="Secciones del panel de estudio" className="grid grid-cols-4 rounded-lg bg-linea/60 p-1">
        {PESTANAS.map(([id, nombre]) => (
          <button
            key={id}
            type="button"
            aria-pressed={estado.pestana === id}
            onClick={() => cambiar({ pestana: id })}
            className="min-h-9 rounded-md px-0.5 text-xs text-suave aria-pressed:bg-hoja aria-pressed:ring-1 aria-pressed:ring-suave/40 aria-pressed:font-medium aria-pressed:text-tinta"
          >
            {nombre}
          </button>
        ))}
      </div>
      {estudio && (
        <div className="mt-5">
          {estado.pestana === 'diccionarios' && <Diccionarios estudio={estudio} estado={estado} cambiar={cambiar} irA={irA} />}
          {estado.pestana === 'strong' && <Strong estudio={estudio} estado={estado} cambiar={cambiar} irA={irA} />}
          {estado.pestana === 'notas' && <Notas key={versiculoId} versiculoId={versiculoId} notas={estudio.notas} />}
          {estado.pestana === 'referencias' && <Referencias versiculoId={versiculoId} estudio={estudio} irA={irA} />}
        </div>
      )}
    </div>
  )
}

function Titulo({ children }: { children: ReactNode }) {
  return <h2 className="mb-3 text-base font-semibold">{children}</h2>
}

function Volver({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className="enlace mb-3 inline-flex items-center gap-1" onClick={onClick}>
      <ArrowLeft size={14} aria-hidden /> {children}
    </button>
  )
}

function Dato({ nombre, children }: { nombre: string; children: ReactNode }) {
  if (!children) return null
  return (
    <div className="mt-2.5">
      <dt className="font-semibold">{nombre}</dt>
      <dd>{children}</dd>
    </div>
  )
}

// ───────────── Diccionarios ─────────────

function Diccionarios({ estudio, estado, cambiar, irA }: Omit<Props, 'versiculoId'> & { estudio: EstudioVersiculo }) {
  const [tipo, setTipo] = useState<TipoDiccionario | 'versiculo'>('versiculo')
  const consulta = useLiveQuery(
    async () => ({
      clave: `${tipo}|${estado.entradaId}`,
      entrada: estado.entradaId ? await bd.diccionarios.get(estado.entradaId) : undefined,
      lista: tipo === 'versiculo' ? null : await bd.diccionarios.where('tipo').equals(tipo).sortBy('nombre_orden'),
    }),
    [tipo, estado.entradaId],
  )
  if (consulta?.clave !== `${tipo}|${estado.entradaId}`) return null

  if (consulta.entrada) {
    return (
      <>
        <Volver onClick={() => cambiar({ pestana: 'diccionarios' })}>Volver a los diccionarios</Volver>
        <Titulo>{DICCIONARIOS[consulta.entrada.tipo].titulo}</Titulo>
        <TarjetaEntrada entrada={consulta.entrada} irA={irA} />
      </>
    )
  }
  const entradas = consulta.lista ?? estudio.entradas
  return (
    <>
      <label className="sr-only" htmlFor="tipo-diccionario">
        Mostrar
      </label>
      <select id="tipo-diccionario" className="campo mb-5" value={tipo} onChange={(e) => setTipo(e.target.value as typeof tipo)}>
        <option value="versiculo">Relacionado con este versículo</option>
        {TIPOS.map((t) => (
          <option key={t} value={t}>
            Todo: {DICCIONARIOS[t].corto}
          </option>
        ))}
      </select>
      {entradas.length === 0 && <p className="text-suave">No hay entradas cargadas.</p>}
      {TIPOS.map((t) => {
        const propias = entradas.filter((e) => e.tipo === t)
        return (
          propias.length > 0 && (
            <section key={t} className="mb-6">
              <Titulo>{DICCIONARIOS[t].titulo}</Titulo>
              <div className="space-y-3">
                {propias.map((e) => (
                  <TarjetaEntrada key={e.id} entrada={e} irA={irA} />
                ))}
              </div>
            </section>
          )
        )
      })}
    </>
  )
}

function TarjetaEntrada({ entrada: e, irA }: { entrada: FilaDiccionario; irA: Props['irA'] }) {
  return (
    <article className="tarjeta">
      <h3 className="text-base font-semibold">{nombreEntrada(e)}</h3>
      <dl>
        {e.tipo === 'personajes' && (
          <>
            <Dato nombre="Significado">{e.significado_nombre}</Dato>
            <Dato nombre="Rol">{e.rol}</Dato>
            <Dato nombre="Época">{e.epoca}</Dato>
            <Dato nombre="Biografía">{e.biografia}</Dato>
            {(
              [
                ['Padres', e.genealogia?.padres],
                ['Hermanos', e.genealogia?.hermanos],
                ['Cónyuges', e.genealogia?.conyuges],
                ['Hijos', e.genealogia?.hijos],
              ] as const
            ).map(([nombre, lista]) => (
              <Dato key={nombre} nombre={nombre}>
                {lista?.map((p) => p.nombre).join(', ')}
              </Dato>
            ))}
          </>
        )}
        {e.tipo === 'lugares' && (
          <>
            <Dato nombre="Ubicación actual">{e.ubicacion_moderna}</Dato>
            <Dato nombre="Coordenadas">{e.coordenadas && `${e.coordenadas.latitud}, ${e.coordenadas.longitud}`}</Dato>
            <Dato nombre="Historia">{e.importancia_historica}</Dato>
          </>
        )}
        {e.tipo === 'teologico' && <Dato nombre="Definición">{e.definicion}</Dato>}
        {e.tipo === 'cultural' && (
          <>
            <Dato nombre="Categoría">{e.categoria}</Dato>
            <Dato nombre="Definición">{e.definicion}</Dato>
            <Dato nombre="Equivalencia">{e.equivalencia}</Dato>
          </>
        )}
        {e.citas_clave.length > 0 && (
          <Dato nombre="Pasajes clave">
            <Citas ids={e.citas_clave} irA={irA} />
          </Dato>
        )}
      </dl>
    </article>
  )
}

// ───────────── Strong ─────────────

function Strong({ estudio, estado, cambiar, irA }: Omit<Props, 'versiculoId'> & { estudio: EstudioVersiculo }) {
  const { codigo } = estado
  if (codigo) {
    return (
      <>
        <Volver onClick={() => cambiar({ pestana: 'strong' })}>Palabras del versículo</Volver>
        <DetalleStrong key={codigo} codigo={codigo} irA={irA} />
      </>
    )
  }
  return (
    <>
      <Titulo>Palabras originales</Titulo>
      {estudio.strong.length === 0 && <p className="text-suave">Este versículo no tiene códigos Strong cargados.</p>}
      <ul className="space-y-2">
        {estudio.strong.map((p, i) => (
          <li key={i}>
            <button type="button" className="tarjeta w-full py-3 text-left hover:border-marino" onClick={() => cambiar({ pestana: 'strong', codigo: p.codigo })}>
              <span className="font-semibold">{p.palabra}</span> <span className="text-marino">{p.codigo}</span>
              <span className="block text-suave">{p.definicion?.transliteracion ?? 'Definición por cargar'}</span>
            </button>
          </li>
        ))}
      </ul>
    </>
  )
}

function PalabraOriginal({ definicion }: { definicion: FilaStrong }) {
  return (
    <bdi lang={definicion.idioma_original === 'Griego' ? 'grc' : definicion.idioma_original === 'Hebreo' ? 'he' : 'arc'}>
      {definicion.palabra_original}
    </bdi>
  )
}

function DetalleStrong({ codigo, irA }: { codigo: string; irA: Props['irA'] }) {
  const datos = useLiveQuery(
    () => Promise.all([bd.diccionario_strong.get(codigo), versiculosConStrong(codigo)] as const),
    [codigo],
  )
  if (!datos) return null
  const [definicion, versiculos] = datos
  const MAXIMO = 60
  return (
    <article className="tarjeta">
      <h2 className="text-base font-semibold">
        {codigo}
        {definicion && (
          <>
            {' · '}
            {definicion.transliteracion} (<PalabraOriginal definicion={definicion} />)
          </>
        )}
      </h2>
      <dl>
        <Dato nombre="Idioma">{definicion?.idioma_original}</Dato>
        <Dato nombre="Definición">{definicion?.definicion ?? 'Todavía no está cargada. Puedes añadirla importando un archivo JSON.'}</Dato>
        <Dato nombre="Concordancia">
          <p className="mb-1">
            En {versiculos.length} {versiculos.length === 1 ? 'versículo cargado' : 'versículos cargados'}
            {versiculos.length > MAXIMO && ` (se muestran ${MAXIMO})`}
          </p>
          <Citas ids={versiculos.slice(0, MAXIMO).map((v) => v.id)} irA={irA} />
        </Dato>
      </dl>
    </article>
  )
}

// ───────────── Notas ─────────────

function Notas({ versiculoId, notas }: { versiculoId: string; notas: FilaNota[] }) {
  const [editando, setEditando] = useState<string | 'nueva' | null>(null)
  return (
    <>
      <Titulo>Mis notas de {formatearCita(versiculoId)}</Titulo>
      <div className="space-y-3">
        {notas.map((n) =>
          editando === n.id ? (
            <EditorNota key={n.id} versiculoId={versiculoId} nota={n} alTerminar={() => setEditando(null)} />
          ) : (
            <TarjetaNota key={n.id} nota={n} editar={() => setEditando(n.id)} />
          ),
        )}
        {editando === 'nueva' ? (
          <EditorNota versiculoId={versiculoId} alTerminar={() => setEditando(null)} />
        ) : (
          <button type="button" className="boton" onClick={() => setEditando('nueva')}>
            <Plus size={16} aria-hidden /> Añadir nota
          </button>
        )}
      </div>
    </>
  )
}

function TarjetaNota({ nota, editar }: { nota: FilaNota; editar: () => void }) {
  const [confirmar, setConfirmar] = useState(false)
  return (
    <article className="tarjeta">
      <h3 className="font-semibold">{nota.titulo || 'Sin título'}</h3>
      <p className="mt-1 break-words whitespace-pre-line">{nota.contenido}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {confirmar ? (
          <>
            <button type="button" className="boton text-error" onClick={() => void borrarNota(nota.id)}>
              Eliminar definitivamente
            </button>
            <button type="button" className="boton" onClick={() => setConfirmar(false)}>
              Cancelar
            </button>
          </>
        ) : (
          <>
            <button type="button" className="boton" onClick={editar}>
              <Pencil size={14} aria-hidden /> Editar
            </button>
            <button type="button" className="boton" onClick={() => setConfirmar(true)}>
              <Trash2 size={14} aria-hidden /> Eliminar
            </button>
          </>
        )}
      </div>
    </article>
  )
}

function EditorNota({ versiculoId, nota, alTerminar }: { versiculoId: string; nota?: FilaNota; alTerminar: () => void }) {
  const [titulo, setTitulo] = useState(nota?.titulo ?? '')
  const [contenido, setContenido] = useState(nota?.contenido ?? '')
  const [fallo, setFallo] = useState(false)
  const cambiada = titulo !== (nota?.titulo ?? '') || contenido !== (nota?.contenido ?? '')

  // Avisa antes de cerrar la página con texto sin guardar.
  useEffect(() => {
    if (!cambiada) return
    const avisar = (e: BeforeUnloadEvent) => e.preventDefault()
    addEventListener('beforeunload', avisar)
    return () => removeEventListener('beforeunload', avisar)
  }, [cambiada])

  return (
    <form
      className="tarjeta space-y-3"
      onSubmit={(e) => {
        e.preventDefault()
        guardarNota({ id: nota?.id, versiculo_id: versiculoId, titulo: titulo.trim(), contenido: contenido.trim() }).then(alTerminar, () =>
          setFallo(true),
        )
      }}
    >
      <label className="block">
        <span className="font-medium">Título</span>
        <input className="campo mt-1" value={titulo} onChange={(e) => setTitulo(e.target.value)} autoFocus />
      </label>
      <label className="block">
        <span className="font-medium">Nota</span>
        <textarea className="campo mt-1" rows={7} value={contenido} onChange={(e) => setContenido(e.target.value)} />
      </label>
      {fallo && (
        <p role="alert" className="text-error">
          No se pudo guardar la nota. Copia el texto y vuelve a intentarlo.
        </p>
      )}
      <div className="flex gap-2">
        <button type="submit" className="boton boton-principal" disabled={!titulo.trim() && !contenido.trim()}>
          Guardar nota
        </button>
        <button type="button" className="boton" onClick={alTerminar}>
          Cancelar
        </button>
      </div>
    </form>
  )
}

// ───────────── Referencias ─────────────

function Referencias({ versiculoId, estudio, irA }: { versiculoId: string; estudio: EstudioVersiculo; irA: Props['irA'] }) {
  const { cadenas, referencias, armonia, eventos } = estudio
  if (!cadenas.length && !referencias.length && !armonia.length && !eventos.length) {
    return <p className="text-suave">Este versículo no tiene referencias cargadas.</p>
  }
  return (
    <div className="space-y-4">
      {cadenas.map((c) => (
        <article key={c.id} className="tarjeta">
          <p className="text-suave">Cadena temática</p>
          <h3 className="mb-1 font-semibold">{c.titulo}</h3>
          <Citas ids={c.versiculos_ordenados} irA={irA} actual={versiculoId} />
        </article>
      ))}
      {referencias.length > 0 && (
        <article className="tarjeta">
          <h3 className="mb-1 font-semibold">Referencias cruzadas</h3>
          <Citas ids={referencias} irA={irA} />
        </article>
      )}
      {armonia.map((r) => (
        <article key={r.id} className="tarjeta">
          <p className="text-suave">Armonía de los Evangelios</p>
          <h3 className="mb-1 font-semibold">{r.titulo}</h3>
          <Citas ids={r.pasajes.map((p) => p.inicio)} irA={irA} />
        </article>
      ))}
      {eventos.map((e) => (
        <article key={e.id} className="tarjeta">
          <p className="text-suave">Cronología: {e.fecha_aproximada}</p>
          <h3 className="font-semibold">{e.titulo}</h3>
          <p>{e.descripcion}</p>
        </article>
      ))}
    </div>
  )
}
