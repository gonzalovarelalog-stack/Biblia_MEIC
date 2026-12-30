import { useLiveQuery } from 'dexie-react-hooks'
import { BookOpen, BookOpenText, Download, GraduationCap, Menu, Settings } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Ajustes } from './ajustes/Ajustes'
import { Apariencia } from './ajustes/Apariencia'
import { Respaldo } from './ajustes/Respaldo'
import { Buscador } from './buscador/Buscador'
import { Dialogo } from './componentes/Dialogo'
import { bd } from './datos/bd'
import { cargarBibliaIncluida, inicializarBaseDatos } from './datos/respaldo'
import { cambiarPreferencias, leerPreferencias } from './datos/usuario'
import { PanelEstudio, type EstadoPanel } from './estudio/PanelEstudio'
import { Herramientas, type Herramienta } from './herramientas/Herramientas'
import { Lector } from './lector/Lector'
import { Navegacion } from './lector/Navegacion'

export function App() {
  const [estado, setEstado] = useState<'cargando' | 'lista' | 'error'>('cargando')
  useEffect(() => {
    inicializarBaseDatos()
      // Sin la Biblia completa la aplicación sigue siendo útil: un fallo aquí no impide abrirla.
      .then(() => cargarBibliaIncluida().catch(console.error))
      .then(
      () => setEstado('lista'),
      (error) => {
        console.error(error)
        setEstado('error')
      },
    )
  }, [])

  if (estado === 'lista') return <Aplicacion />
  return (
    <main className="p-8">
      {estado === 'cargando' ? (
        <p role="status">Preparando tu Biblia. La primera vez puede tardar unos segundos…</p>
      ) : (
        <p role="alert" className="max-w-prose text-error">
          No se pudo abrir la base de datos de este dispositivo. Comprueba que el navegador permita guardar datos (el modo
          privado puede impedirlo) y vuelve a cargar la página.
        </p>
      )}
    </main>
  )
}

/** En pantallas pequeñas se ve una sola columna, elegida en la barra inferior. */
type Columna = 'navegar' | 'leer' | 'estudiar'

const COLUMNAS = [
  ['navegar', 'Navegar', Menu],
  ['leer', 'Leer', BookOpenText],
  ['estudiar', 'Estudiar', GraduationCap],
] as const

function Aplicacion() {
  const preferencias = useLiveQuery(() => leerPreferencias())
  const lectura = preferencias?.ultima_lectura
  const traduccion = useLiveQuery(async () => lectura && (await bd.versiculos.get(lectura))?.traduccion, [lectura])
  const [panel, setPanel] = useState<EstadoPanel>({ pestana: 'diccionarios' })
  const [herramienta, setHerramienta] = useState<Herramienta | null>(null)
  const [columna, setColumna] = useState<Columna>('leer')
  const [dialogo, setDialogo] = useState<'respaldo' | 'ajustes' | null>(null)

  const tema = preferencias?.tema
  useEffect(() => {
    if (tema) document.documentElement.dataset.tema = tema
  }, [tema])

  if (!preferencias) return null

  function irA(id: string) {
    void cambiarPreferencias(() => ({ ultima_lectura: id }))
    setPanel((p) => ({ pestana: p.pestana }))
    setHerramienta(null)
    setColumna('leer')
  }
  function abrirPanel(nuevo: EstadoPanel) {
    setPanel(nuevo)
    setColumna('estudiar')
  }
  const visible = (c: Columna) => (columna === c ? 'block' : 'hidden lg:block')

  return (
    <div className="flex h-dvh flex-col">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-linea px-4 py-3">
        <h1 className="flex items-center gap-2 text-lg font-semibold">
          <BookOpen size={22} aria-hidden className="text-oro" /> Biblia Estudio Pro
          {traduccion && (
            <span className="hidden rounded-full bg-oro-claro px-2 py-0.5 text-xs font-medium text-oro sm:inline">{traduccion}</span>
          )}
        </h1>
        <div className="order-last w-full lg:order-none lg:mx-auto lg:w-auto lg:max-w-md lg:flex-1">
          <Buscador irA={irA} abrirPanel={abrirPanel} />
        </div>
        <div className="ml-auto flex gap-2 lg:ml-0">
          <div className="hidden sm:block">
            <Apariencia preferencias={preferencias} />
          </div>
          <button type="button" className="boton" onClick={() => setDialogo('respaldo')} aria-label="Importar / Exportar JSON" title="Importar / Exportar JSON">
            <Download size={16} aria-hidden /> <span className="hidden xl:inline">Importar / Exportar JSON</span>
          </button>
          <button type="button" className="boton" onClick={() => setDialogo('ajustes')} aria-label="Ajustes" title="Ajustes">
            <Settings size={16} aria-hidden /> <span className="hidden xl:inline">Ajustes</span>
          </button>
        </div>
      </header>

      <div className="grid min-h-0 flex-1 lg:grid-cols-[14rem_minmax(0,1fr)_20rem] xl:grid-cols-[15rem_minmax(0,1fr)_22rem]">
        <nav aria-label="Navegación bíblica" className={`${visible('navegar')} overflow-y-auto border-r border-linea bg-lateral`}>
          <Navegacion
            versiculoId={preferencias.ultima_lectura}
            capasActivas={preferencias.capas_activas}
            herramienta={herramienta}
            irA={irA}
            abrirHerramienta={(h) => {
              setHerramienta(h)
              setColumna('leer')
            }}
          />
        </nav>
        <main className={`${visible('leer')} min-w-0 overflow-y-auto`}>
          {herramienta ? (
            <Herramientas
              cual={herramienta}
              irA={irA}
              volver={() => setHerramienta(null)}
              abrirNota={(id) => {
                irA(id)
                abrirPanel({ pestana: 'notas' })
              }}
            />
          ) : (
            <Lector preferencias={preferencias} irA={irA} abrirPanel={abrirPanel} abrirRespaldo={() => setDialogo('respaldo')} />
          )}
        </main>
        <aside aria-label="Panel de estudio" className={`${visible('estudiar')} overflow-y-auto border-l border-linea bg-panel`}>
          <PanelEstudio versiculoId={preferencias.ultima_lectura} estado={panel} cambiar={setPanel} irA={irA} />
        </aside>
      </div>

      <nav aria-label="Vistas" className="grid grid-cols-3 border-t border-linea bg-hoja pb-[env(safe-area-inset-bottom)] lg:hidden">
        {COLUMNAS.map(([id, nombre, Icono]) => (
          <button
            key={id}
            type="button"
            aria-current={columna === id || undefined}
            onClick={() => setColumna(id)}
            className="flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs text-suave aria-[current]:font-semibold aria-[current]:text-marino"
          >
            <Icono size={20} aria-hidden /> {nombre}
          </button>
        ))}
      </nav>

      {dialogo === 'respaldo' && (
        <Dialogo titulo="Importar / Exportar JSON" alCerrar={() => setDialogo(null)}>
          <Respaldo />
        </Dialogo>
      )}
      {dialogo === 'ajustes' && (
        <Dialogo titulo="Ajustes" alCerrar={() => setDialogo(null)}>
          <Ajustes preferencias={preferencias} />
        </Dialogo>
      )}
    </div>
  )
}
