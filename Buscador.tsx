import { useLiveQuery } from 'dexie-react-hooks'
import { Search } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { buscarTodo } from '../datos/consultas'
import { formatearCita } from '../dominio/referencias'
import { DICCIONARIOS, nombreEntrada } from '../estudio/entradas'
import type { EstadoPanel } from '../estudio/PanelEstudio'

const esMac = /Mac|iPhone|iPad/.test(navigator.userAgent)

export function Buscador({ irA, abrirPanel }: { irA: (id: string) => void; abrirPanel: (e: EstadoPanel) => void }) {
  const [consulta, setConsulta] = useState('')
  const [abierto, setAbierto] = useState(false)
  const campo = useRef<HTMLInputElement>(null)
  const lista = useRef<HTMLDivElement>(null)
  const respuesta = useLiveQuery(async () => ({ consulta, datos: await buscarTodo(consulta) }), [consulta])
  const datos = respuesta?.consulta === consulta ? respuesta.datos : null

  useEffect(() => {
    const atajo = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        campo.current?.focus()
        campo.current?.select()
      }
    }
    addEventListener('keydown', atajo)
    return () => removeEventListener('keydown', atajo)
  }, [])

  const elegir = (accion: () => void) => () => {
    accion()
    setConsulta('')
    setAbierto(false)
  }
  const vacio = datos && !datos.referencia && !datos.strong && !datos.cadenas.length && !datos.entradas.length && !datos.total

  return (
    <div
      className="relative w-full"
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setAbierto(false)}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          setAbierto(false)
          campo.current?.focus()
        }
      }}
    >
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault()
          lista.current?.querySelector('button')?.click()
        }}
      >
        <Search size={16} aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-suave" />
        <input
          ref={campo}
          type="search"
          aria-label="Buscar versículo, tema o código Strong"
          placeholder="Buscar versículo, tema o código Strong…"
          className="campo min-h-10 pr-16 pl-9"
          value={consulta}
          onFocus={() => setAbierto(true)}
          onChange={(e) => {
            setConsulta(e.target.value)
            setAbierto(true)
          }}
        />
        {!consulta && (
          <kbd className="pointer-events-none absolute top-1/2 right-2 hidden -translate-y-1/2 rounded bg-activo px-1.5 py-0.5 font-sans text-xs text-suave sm:block">
            {esMac ? '⌘ K' : 'Ctrl K'}
          </kbd>
        )}
      </form>
      {abierto && datos && (
        <div
          ref={lista}
          // Evita que Safari cierre la lista antes de registrar el clic.
          onMouseDown={(e) => e.preventDefault()}
          className="absolute inset-x-0 top-full z-30 mt-1 max-h-[70dvh] overflow-y-auto rounded-xl border border-linea bg-hoja p-2 text-sm shadow-lg"
        >
          {vacio && <p className="p-2 text-suave">Sin resultados en el contenido cargado.</p>}
          {datos.referencia && (
            <Opcion onClick={elegir(() => irA(datos.referencia!))}>
              Ir a <strong>{formatearCita(datos.referencia)}</strong>
            </Opcion>
          )}
          {datos.strong && (
            <Opcion onClick={elegir(() => abrirPanel({ pestana: 'strong', codigo: datos.strong!.codigo }))}>
              <strong>{datos.strong.codigo}</strong> {datos.strong.definicion?.transliteracion ?? 'Definición por cargar'}
            </Opcion>
          )}
          {datos.cadenas.map((c) => (
            <Opcion key={c.id} onClick={elegir(() => c.versiculos_ordenados[0] && irA(c.versiculos_ordenados[0]))}>
              <span className="text-suave">Tema:</span> <strong>{c.titulo}</strong>
            </Opcion>
          ))}
          {datos.entradas.map((e) => (
            <Opcion key={e.id} onClick={elegir(() => abrirPanel({ pestana: 'diccionarios', entradaId: e.id }))}>
              <span className="text-suave">{DICCIONARIOS[e.tipo].corto}:</span> <strong>{nombreEntrada(e)}</strong>
            </Opcion>
          ))}
          {datos.total > 0 && (
            <p className="px-2 pt-2 pb-1 text-suave">
              {datos.total} {datos.total === 1 ? 'versículo' : 'versículos'}
              {datos.total > datos.versiculos.length && ` (se muestran ${datos.versiculos.length})`}
            </p>
          )}
          {datos.versiculos.map((v) => (
            <Opcion key={v.id} onClick={elegir(() => irA(v.id))}>
              <strong>{formatearCita(v.id)}</strong> {v.texto}
            </Opcion>
          ))}
        </div>
      )}
    </div>
  )
}

function Opcion({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="block min-h-10 w-full rounded-lg px-2 py-2 text-left hover:bg-activo focus-visible:bg-activo">
      {children}
    </button>
  )
}
