import { BookOpen, CalendarDays, Link2, NotebookPen, type LucideIcon } from 'lucide-react'
import { cambiarPreferencias } from '../datos/usuario'
import { CANON } from '../dominio/canon'
import { NIVELES, type NivelEstudio } from '../dominio/esquema'
import { analizarId } from '../dominio/referencias'
import type { Herramienta } from '../herramientas/Herramientas'
import { CAPAS } from './capas'

const HERRAMIENTAS: Array<[Herramienta, string, LucideIcon]> = [
  ['cronologia', 'Cronología', CalendarDays],
  ['armonia', 'Armonía de Evangelios', BookOpen],
  ['cadenas', 'Cadenas Temáticas', Link2],
  ['cuaderno', 'Cuaderno', NotebookPen],
]

interface Props {
  versiculoId: string
  capasActivas: NivelEstudio[]
  herramienta: Herramienta | null
  irA: (id: string) => void
  abrirHerramienta: (h: Herramienta) => void
}

export function Navegacion({ versiculoId, capasActivas, herramienta, irA, abrirHerramienta }: Props) {
  const { libro, capitulo } = analizarId(versiculoId)!
  return (
    <div className="space-y-7 p-4 text-sm">
      <section>
        <h2 className="rotulo mb-2">Navegación</h2>
        <label className="sr-only" htmlFor="libro">
          Libro
        </label>
        <select id="libro" className="campo" value={libro.id} onChange={(e) => irA(`${e.target.value}-1-1`)}>
          {(['Antiguo Testamento', 'Nuevo Testamento'] as const).map((t) => (
            <optgroup key={t} label={t}>
              {CANON.filter((l) => l.testamento === t).map((l) => (
                <option key={l.id} value={l.id}>
                  {l.nombre}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <h3 className="mt-3 mb-1 text-suave">Capítulo</h3>
        <div className="grid max-h-52 grid-cols-5 gap-1 overflow-y-auto">
          {Array.from({ length: libro.total_capitulos }, (_, i) => i + 1).map((n) => (
            <button
              key={n}
              type="button"
              aria-label={`Capítulo ${n}`}
              aria-current={n === capitulo || undefined}
              onClick={() => irA(`${libro.id}-${n}-1`)}
              className="min-h-9 rounded-md tabular-nums hover:bg-activo aria-[current]:bg-activo aria-[current]:font-semibold aria-[current]:text-marino"
            >
              {n}
            </button>
          ))}
        </div>
      </section>

      <section>
        <h2 className="rotulo mb-2">Capas de Estudio</h2>
        <div className="space-y-2">
          {NIVELES.map((nivel) => {
            const { nombre, icono: Icono, ayuda } = CAPAS[nivel]
            return (
              <button
                key={nivel}
                type="button"
                title={ayuda}
                aria-pressed={capasActivas.includes(nivel)}
                onClick={() => void alternarCapa(nivel)}
                className="flex min-h-10 w-full items-center gap-2.5 rounded-lg border border-linea bg-hoja px-3 hover:border-suave aria-pressed:border-oro aria-pressed:bg-oro-claro/60 aria-pressed:font-medium"
              >
                <Icono size={17} aria-hidden className="text-oro" /> {nombre}
              </button>
            )
          })}
        </div>
      </section>

      <section>
        <h2 className="rotulo mb-1">Herramientas</h2>
        {HERRAMIENTAS.map(([id, nombre, Icono]) => (
          <button
            key={id}
            type="button"
            aria-current={herramienta === id || undefined}
            onClick={() => abrirHerramienta(id)}
            className="flex min-h-10 w-full items-center gap-2.5 rounded-lg px-2 text-left hover:bg-activo aria-[current]:bg-activo aria-[current]:font-medium"
          >
            <Icono size={17} aria-hidden className="text-suave" /> {nombre}
          </button>
        ))}
      </section>
    </div>
  )
}

export const alternarCapa = (nivel: NivelEstudio) =>
  cambiarPreferencias(({ capas_activas: c }) => ({
    capas_activas: c.includes(nivel) ? c.filter((x) => x !== nivel) : [...c, nivel],
  }))
