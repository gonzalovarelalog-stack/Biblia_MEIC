export const numero = new Intl.NumberFormat('es')

export function ListaBreve({ elementos, maximo = 30 }: { elementos: string[]; maximo?: number }) {
  if (elementos.length === 0) return null
  return (
    <ul className="mt-1 list-disc pl-5">
      {elementos.slice(0, maximo).map((e, i) => (
        <li key={i}>{e}</li>
      ))}
      {elementos.length > maximo && <li>y {numero.format(elementos.length - maximo)} más</li>}
    </ul>
  )
}
