import { useLiveQuery } from 'dexie-react-hooks'
import { bd } from '../datos/bd'
import { revisarIntegridad } from '../datos/consultas'
import type { Preferencias } from '../dominio/esquema'
import { formatearCita } from '../dominio/referencias'
import { Apariencia } from './Apariencia'
import { ListaBreve, numero } from './ListaBreve'

const TABLAS = [
  ['versiculos', 'Versículos'],
  ['capas_estudio', 'Notas de estudio'],
  ['diccionario_strong', 'Definiciones Strong'],
  ['diccionarios', 'Entradas de diccionario'],
  ['cadenas_tematicas', 'Cadenas temáticas'],
  ['notas', 'Mis notas'],
  ['subrayados', 'Mis subrayados'],
] as const

export function Ajustes({ preferencias }: { preferencias: Preferencias }) {
  const conteos = useLiveQuery(() => Promise.all(TABLAS.map(([tabla]) => bd.table(tabla).count())))
  const pendientes = useLiveQuery(() => revisarIntegridad())
  return (
    <div className="space-y-6 text-sm">
      <section>
        <h3 className="rotulo mb-2">Apariencia</h3>
        <Apariencia preferencias={preferencias} />
        <p className="mt-2" style={{ fontSize: preferencias.tamano_letra }}>
          Así se verá el texto bíblico.
        </p>
      </section>
      <section>
        <h3 className="rotulo">Contenido en este dispositivo</h3>
        <dl className="mt-1 divide-y divide-linea">
          {TABLAS.map(([tabla, etiqueta], i) => (
            <div key={tabla} className="flex justify-between py-1.5">
              <dt>{etiqueta}</dt>
              <dd className="tabular-nums">{conteos ? numero.format(conteos[i]!) : '…'}</dd>
            </div>
          ))}
        </dl>
      </section>
      {pendientes && Object.values(pendientes).some((l) => l.length > 0) && (
        <section>
          <h3 className="rotulo">Contenido por cargar</h3>
          <p className="text-suave">Elementos citados en tus datos que aún no existen en la base.</p>
          {(
            [
              ['Definiciones Strong', pendientes.strong],
              ['Entradas de diccionario', pendientes.diccionarios],
              ['Cadenas temáticas', pendientes.cadenas],
              ['Categorías de subrayado', pendientes.categorias],
              ['Versículos', pendientes.versiculos.map(formatearCita)],
            ] as const
          ).map(
            ([titulo, elementos]) =>
              elementos.length > 0 && (
                <details key={titulo} className="mt-1">
                  <summary className="py-1">
                    {titulo}: {numero.format(elementos.length)}
                  </summary>
                  <ListaBreve elementos={elementos} />
                </details>
              ),
          )}
        </section>
      )}
      <section>
        <h3 className="rotulo">Fuentes de los códigos Strong</h3>
        <p className="mt-1 text-suave">
          Asignación automática a partir de la Reina-Valera 1909 (dominio público). Palabras hebreas y griegas: Open
          Scriptures, licencia CC BY-SA.
        </p>
      </section>
    </div>
  )
}
