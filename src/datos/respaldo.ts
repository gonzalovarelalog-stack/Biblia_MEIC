import type { Table } from 'dexie'
import { CANON } from '../dominio/canon'
import { esquemaArchivo, VERSION_ESQUEMA, type ArchivoBiblia, type CapasEstudio } from '../dominio/esquema'
import { formatearCita } from '../dominio/referencias'
import { buscarFragmento } from '../dominio/texto'
import { bd as bdPrincipal, type BibliaBD } from './bd'
import {
  filaArmonia,
  filaBosquejo,
  filaCadena,
  filaLibro,
  filaNota,
  filaReferencia,
  filasCapas,
  filasDiccionarios,
  filaSeccion,
  filaStrong,
  filaSubrayado,
  filaVersiculo,
} from './filas'

/**
 * fusionar: añade y actualiza sin borrar nada.
 * reemplazar: vacía antes las secciones presentes en el archivo; las ausentes no se tocan.
 */
export type ModoImportacion = 'fusionar' | 'reemplazar'

export interface ResultadoImportacion {
  registros: number
  /** Notas y bosquejos locales más recientes que los del archivo, que se conservaron. */
  conservados: number
  advertencias: string[]
}

export class ErrorDeArchivo extends Error {
  constructor(readonly detalles: string[]) {
    super('El archivo no se pudo importar.')
    this.name = 'ErrorDeArchivo'
  }
}

/** Valida el contenido de un archivo JSON. Lanza ErrorDeArchivo con mensajes en español. */
export function leerArchivo(contenido: string): ArchivoBiblia {
  let datos: unknown
  try {
    datos = JSON.parse(contenido.replace(/^\uFEFF/, ''))
  } catch {
    throw new ErrorDeArchivo(['El archivo no contiene JSON válido.'])
  }
  return validarArchivo(datos)
}

export function validarArchivo(datos: unknown): ArchivoBiblia {
  const resultado = esquemaArchivo.safeParse(datos)
  if (resultado.success) return resultado.data
  throw new ErrorDeArchivo(
    resultado.error.issues.map((i) => `${i.path.length ? i.path.join(' › ') : 'Archivo'}: ${i.message}`),
  )
}

/** Fragmentos con código Strong que no aparecen, en orden, dentro del texto del versículo. */
function buscarFragmentosPerdidos(archivo: ArchivoBiblia): string[] {
  const advertencias: string[] = []
  for (const v of archivo.versiculos ?? []) {
    let desde = 0
    let anterior = ''
    for (const { palabra } of v.palabras_strong ?? []) {
      if (palabra === anterior) continue // mismo fragmento con varios códigos
      const posicion = buscarFragmento(v.texto, palabra, desde)
      if (posicion < 0) advertencias.push(`${formatearCita(v.id)}: «${palabra}» no aparece en el texto en ese orden.`)
      else desde = posicion + palabra.length
      anterior = palabra
    }
  }
  return advertencias
}

/** Importa un archivo ya validado. Todo ocurre en una transacción: o entra completo o no cambia nada. */
export async function importarArchivo(
  archivo: ArchivoBiblia,
  modo: ModoImportacion = 'fusionar',
  bd: BibliaBD = bdPrincipal,
): Promise<ResultadoImportacion> {
  const resultado: ResultadoImportacion = {
    registros: 0,
    conservados: 0,
    advertencias: buscarFragmentosPerdidos(archivo),
  }
  const usuario = archivo.usuario ?? archivo.usuario_demo

  async function guardar<F>(tabla: Table<F, string>, filas: F[] | undefined) {
    if (!filas) return
    if (modo === 'reemplazar') await tabla.clear()
    await tabla.bulkPut(filas)
    resultado.registros += filas.length
  }

  /** Al fusionar gana la versión modificada más recientemente. */
  async function guardarMasReciente<F extends { id: string; fecha_modificacion: string }>(
    tabla: Table<F, string>,
    filas: F[] | undefined,
  ) {
    if (!filas) return
    if (modo === 'reemplazar') return guardar(tabla, filas)
    const locales = await tabla.bulkGet(filas.map((f) => f.id))
    const vigentes = filas.filter((f, i) => {
      const local = locales[i]
      return !local || Date.parse(local.fecha_modificacion) <= Date.parse(f.fecha_modificacion)
    })
    resultado.conservados += filas.length - vigentes.length
    await guardar(tabla, vigentes)
  }

  await bd.transaction('rw', bd.tables, async () => {
    if (archivo.libros) {
      // La navegación depende de los 66 libros, así que nunca se borran: solo se actualizan.
      const locales = await bd.libros.bulkGet(archivo.libros.map((l) => l.id))
      await bd.libros.bulkPut(archivo.libros.map((l, i) => filaLibro({ ...locales[i], ...l })))
      resultado.registros += archivo.libros.length
    }
    await guardar(bd.secciones, archivo.secciones?.map(filaSeccion))

    if (archivo.versiculos) {
      if (modo === 'reemplazar') await Promise.all([bd.versiculos.clear(), bd.capas_estudio.clear()])
      // Los campos ausentes conservan su valor: importar solo el texto no borra Strong ni enlaces.
      const locales = await bd.versiculos.bulkGet(archivo.versiculos.map((v) => v.id))
      const capas = archivo.versiculos.flatMap((v) => filasCapas(v.id, v.capas_estudio ?? {}))
      await bd.versiculos.bulkPut(
        archivo.versiculos.map(({ capas_estudio: _, ...v }, i) =>
          filaVersiculo({ ...locales[i], ...(archivo.traduccion && { traduccion: archivo.traduccion }), ...v }),
        ),
      )
      await bd.capas_estudio.bulkPut(capas)
      resultado.registros += archivo.versiculos.length
    }

    await guardar(bd.diccionario_strong, archivo.diccionario_strong?.map(filaStrong))

    if (archivo.diccionarios) {
      if (modo === 'reemplazar') {
        const tipos = Object.keys(archivo.diccionarios)
        await bd.diccionarios.where('tipo').anyOf(tipos).delete()
      }
      const filas = filasDiccionarios(archivo.diccionarios)
      await bd.diccionarios.bulkPut(filas)
      resultado.registros += filas.length
    }

    await guardar(bd.cadenas_tematicas, archivo.cadenas_tematicas?.map(filaCadena))
    await guardar(bd.referencias_cruzadas, archivo.referencias_cruzadas?.map(filaReferencia))
    await guardar(bd.armonia_evangelios, archivo.armonia_evangelios?.map(filaArmonia))
    await guardar(bd.cronologia, archivo.cronologia)

    if (usuario) {
      await guardar(bd.categorias_subrayado, usuario.categorias_subrayado)
      await guardar(bd.subrayados, usuario.subrayados?.map(filaSubrayado))
      await guardarMasReciente(bd.notas, usuario.notas?.map(filaNota))
      await guardarMasReciente(bd.bosquejos, usuario.bosquejos?.map(filaBosquejo))
      if (usuario.preferencias) await bd.ajustes.put({ clave: 'preferencias', ...usuario.preferencias })
    }
  })

  return resultado
}

// ───────────── Exportación ─────────────

/** usuario: subrayados, notas, bosquejos y preferencias. completo: además, todo el contenido de estudio. */
export type AlcanceRespaldo = 'usuario' | 'completo'

function sin<T extends object, C extends PropertyKey>(objeto: T, ...claves: C[]): T extends unknown ? Omit<T, C> : never {
  return Object.fromEntries(Object.entries(objeto).filter(([k]) => !claves.includes(k as C))) as never
}

/**
 * Genera el mismo formato que se importa, sin campos derivados y con orden estable,
 * para que cada commit en GitHub muestre solo lo que cambió.
 */
export async function crearRespaldo(alcance: AlcanceRespaldo, bd: BibliaBD = bdPrincipal): Promise<ArchivoBiblia> {
  return bd.transaction('r', bd.tables, async () => {
    const preferencias = await bd.ajustes.get('preferencias')
    const usuario: NonNullable<ArchivoBiblia['usuario']> = {
      categorias_subrayado: await bd.categorias_subrayado.toArray(),
      subrayados: (await bd.subrayados.toArray()).map((f) => sin(f, 'id')),
      notas: (await bd.notas.toArray()).map((f) => sin(f, 'palabras')),
      bosquejos: (await bd.bosquejos.toArray()).map((f) => sin(f, 'palabras')),
      ...(preferencias && { preferencias: sin(preferencias, 'clave') }),
    }
    const cabecera = {
      version_esquema: VERSION_ESQUEMA,
      idioma: 'es',
      exportado_en: new Date().toISOString(),
    } as const
    if (alcance === 'usuario') return { ...cabecera, usuario }

    const capasPorVersiculo = new Map<string, CapasEstudio>()
    await bd.capas_estudio.each((c) => {
      capasPorVersiculo.set(c.versiculo_id, { ...capasPorVersiculo.get(c.versiculo_id), [c.nivel]: c.contenido })
    })
    const entradas = await bd.diccionarios.toArray()
    const deTipo = <T extends (typeof entradas)[number]['tipo']>(tipo: T) =>
      entradas
        .filter((e): e is Extract<typeof e, { tipo: T }> => e.tipo === tipo)
        .map((e) => sin(e, 'tipo', 'nombre_orden', 'palabras'))

    return {
      ...cabecera,
      libros: (await bd.libros.orderBy('orden').toArray()).map((f) => sin(f, 'orden')),
      secciones: (await bd.secciones.orderBy('orden_inicio').toArray()).map((f) =>
        sin(f, 'libro_id', 'orden_inicio', 'orden_fin'),
      ),
      versiculos: (await bd.versiculos.orderBy('orden').toArray()).map((f) => {
        const capas_estudio = capasPorVersiculo.get(f.id)
        return { ...sin(f, 'orden', 'codigos_strong', 'palabras'), ...(capas_estudio && { capas_estudio }) }
      }),
      diccionario_strong: (await bd.diccionario_strong.toArray()).map((f) => sin(f, 'palabras')),
      diccionarios: {
        personajes: deTipo('personajes'),
        lugares: deTipo('lugares'),
        teologico: deTipo('teologico'),
        cultural: deTipo('cultural'),
      },
      cadenas_tematicas: (await bd.cadenas_tematicas.toArray()).map((f) => sin(f, 'palabras')),
      referencias_cruzadas: (await bd.referencias_cruzadas.toArray()).map((f) => sin(f, 'id')),
      armonia_evangelios: (await bd.armonia_evangelios.orderBy('orden').toArray()).map((f) => sin(f, 'libros')),
      cronologia: await bd.cronologia.orderBy('anio_inicio').toArray(),
      usuario,
    }
  })
}

// ───────────── Primer arranque ─────────────

/** En orden de preferencia: la Biblia propia, que no se sube a GitHub, y la de dominio público. */
const RUTAS_BIBLIA = ['./contenido/biblia.json', './biblia/rv1909.json']
/** Con menos registros que estos se entiende que el contenido completo aún no está cargado. */
const MINIMO_COMPLETO = 1000

/**
 * Importa la primera vez la Biblia que acompaña a la aplicación. Si la persona ya importó otra, no la toca.
 * Que no haya ningún archivo es normal: entonces se importa el texto desde la pantalla.
 */
export async function cargarBibliaIncluida(bd: BibliaBD = bdPrincipal): Promise<void> {
  // También se revisa Strong, para completar las instalaciones que solo tenían el texto.
  const [versiculos, strong] = await Promise.all([bd.versiculos.count(), bd.diccionario_strong.count()])
  if (versiculos >= MINIMO_COMPLETO && strong >= MINIMO_COMPLETO) return
  for (const ruta of RUTAS_BIBLIA) {
    const respuesta = await fetch(ruta).catch(() => null)
    // Algunos servidores responden con la página principal cuando falta un archivo.
    if (!respuesta?.ok || !respuesta.headers.get('content-type')?.includes('json')) continue
    await importarArchivo(leerArchivo(await respuesta.text()), 'fusionar', bd)
    return
  }
}

/** Carga los 66 libros y el contenido inicial solo si la base de datos está vacía. */
export async function inicializarBaseDatos(bd: BibliaBD = bdPrincipal): Promise<void> {
  if ((await bd.libros.count()) > 0) return
  const semilla = validarArchivo((await import('../semilla/semilla.json')).default)
  await bd.transaction('rw', bd.tables, async () => {
    // Se comprueba de nuevo dentro de la transacción por si otra pestaña se adelantó.
    if ((await bd.libros.count()) > 0) return
    await bd.libros.bulkAdd([...CANON])
    await importarArchivo(semilla, 'fusionar', bd)
  })
}
