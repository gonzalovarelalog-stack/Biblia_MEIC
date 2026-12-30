import { Coffee, Moon, Sun } from 'lucide-react'
import { cambiarLetra, cambiarPreferencias, LETRA_MAXIMA, LETRA_MINIMA } from '../datos/usuario'
import type { Preferencias } from '../dominio/esquema'

const TEMAS = [
  ['claro', 'Modo claro', Sun],
  ['sepia', 'Modo sepia', Coffee],
  ['oscuro', 'Modo oscuro', Moon],
] as const

const clase = 'grid min-h-9 min-w-9 place-items-center rounded-md px-2 text-sm aria-pressed:bg-hoja aria-pressed:ring-1 aria-pressed:ring-suave/40'

export function Apariencia({ preferencias: p }: { preferencias: Preferencias }) {
  return (
    <div className="flex gap-2">
      <div role="group" aria-label="Tamaño de letra" className="flex rounded-lg bg-activo p-0.5">
        <button type="button" className={clase} aria-label="Reducir letra" title="Reducir letra" disabled={p.tamano_letra <= LETRA_MINIMA} onClick={() => void cambiarLetra(-2)}>
          A−
        </button>
        <button type="button" className={clase} aria-label="Aumentar letra" title="Aumentar letra" disabled={p.tamano_letra >= LETRA_MAXIMA} onClick={() => void cambiarLetra(2)}>
          A+
        </button>
      </div>
      <div role="group" aria-label="Tema de color" className="flex rounded-lg bg-activo p-0.5">
        {TEMAS.map(([tema, nombre, Icono]) => (
          <button key={tema} type="button" className={clase} aria-label={nombre} title={nombre} aria-pressed={p.tema === tema} onClick={() => void cambiarPreferencias(() => ({ tema }))}>
            <Icono size={16} aria-hidden />
          </button>
        ))}
      </div>
    </div>
  )
}
