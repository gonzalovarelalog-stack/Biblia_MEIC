import { formatearCita } from '../dominio/referencias'

export function Citas({ ids, irA, actual }: { ids: string[]; irA: (id: string) => void; actual?: string }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1">
      {ids.map((id) => (
        <li key={id}>
          <button
            type="button"
            className="enlace aria-[current]:font-semibold aria-[current]:no-underline"
            aria-current={id === actual || undefined}
            onClick={() => irA(id)}
          >
            {formatearCita(id)}
          </button>
        </li>
      ))}
    </ul>
  )
}
