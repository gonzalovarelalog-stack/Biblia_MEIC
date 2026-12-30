import { afterEach, beforeEach, expect, test } from 'vitest'
import { BibliaBD } from '../src/datos/bd'
import { buscarTodo, buscarVersiculos, eslabonesVecinos, obtenerCapitulo, obtenerEstudio, obtenerLectura, revisarIntegridad, versiculosConStrong } from '../src/datos/consultas'
import { crearRespaldo, ErrorDeArchivo, importarArchivo, inicializarBaseDatos, leerArchivo, validarArchivo } from '../src/datos/respaldo'
import { CANON } from '../src/dominio/canon'
import { alternarSubrayado, borrarNota, cambiarPreferencias, guardarNota, leerPreferencias } from '../src/datos/usuario'
import { analizarId, formatearCita, interpretarReferencia, normalizarStrong } from '../src/dominio/referencias'
import { extraerPalabras } from '../src/dominio/texto'
import { segmentar } from '../src/lector/segmentar'

let bd: BibliaBD
let n = 0
const cabecera = { version_esquema: '1.0', idioma: 'es' }
const importar = (datos: object, modo?: 'fusionar' | 'reemplazar') => importarArchivo(validarArchivo({ ...cabecera, ...datos }), modo, bd)

beforeEach(async () => {
  bd = new BibliaBD(`prueba-${n++}`)
  await inicializarBaseDatos(bd)
})
afterEach(() => bd.delete())

function detalles(fn: () => unknown): string {
  try {
    fn()
  } catch (e) {
    if (e instanceof ErrorDeArchivo) return e.detalles.join('\n')
  }
  throw new Error('Se esperaba un ErrorDeArchivo')
}

test('canon: 66 libros y 1189 capítulos', () => {
  expect(CANON).toHaveLength(66)
  expect(CANON.reduce((s, l) => s + l.total_capitulos, 0)).toBe(1189)
  expect(CANON.filter((l) => l.testamento === 'Antiguo Testamento').reduce((s, l) => s + l.total_capitulos, 0)).toBe(929)
})

test('referencias, Strong y normalización', () => {
  expect(formatearCita('2SA-5-6')).toBe('2 Samuel 5:6')
  expect(analizarId('JHN-22-1')).toBeNull()
  expect(analizarId('XXX-1-1')).toBeNull()
  expect(normalizarStrong('h01254')).toBe('H1254')
  expect(extraerPalabras('El AÑO de la Salvación, salvación')).toEqual(['año', 'salvacion'])
})

test('el arranque simultáneo no duplica ni falla, y no restaura lo borrado', async () => {
  const otra = new BibliaBD('prueba-simultanea')
  await Promise.all([inicializarBaseDatos(otra), inicializarBaseDatos(otra)])
  expect(await otra.libros.count()).toBe(66)
  await otra.notas.clear()
  await inicializarBaseDatos(otra)
  expect(await otra.notas.count()).toBe(0)
  await otra.delete()
})

test('un versículo reúne todas sus conexiones', async () => {
  const e = (await obtenerEstudio('JHN-3-16', bd))!
  expect(e.libro?.introduccion_principiante?.autor).toBe('Juan el Apóstol')
  expect(e.capas.map((c) => c.nivel)).toEqual(['principiante', 'devocional', 'academico'])
  expect(e.strong[0]?.definicion?.transliteracion).toBe('agapáo')
  expect(e.strong[1]?.definicion).toBeUndefined()
  expect(e.entradas.map((x) => x.id).sort()).toEqual(['LUG-JERUSALEN', 'PER-NICODEMO', 'TEO-GRACIA'])
  expect(e.cadenas.map((c) => c.id)).toEqual(['TEMA-SALVACION'])
  expect(e.subrayados).toHaveLength(1)
  expect(e.notas[0]?.id).toBe('NOTA-001')
})

test('las conexiones funcionan aunque el versículo aún no esté cargado', async () => {
  const e = (await obtenerEstudio('JHN-3-1', bd))!
  expect(e.versiculo).toBeUndefined()
  expect(e.entradas.map((x) => x.id).sort()).toEqual(['CUL-SANEDRIN', 'LUG-JERUSALEN', 'PER-NICODEMO'])
})

test('secciones, armonía, cronología y referencias cruzadas', async () => {
  await importar({
    secciones: [{ id: 'S1', inicio: 'JHN-3-1', fin: 'JHN-3-21', titulo: 'Jesús y Nicodemo' }, { id: 'S2', inicio: 'JHN-3-22', fin: 'JHN-3-36', titulo: 'Otra' }],
    armonia_evangelios: [{ id: 'A1', orden: 1, titulo: 'Nicodemo', pasajes: [{ inicio: 'JHN-3-1', fin: 'JHN-3-21' }] }],
    cronologia: [{ id: 'E1', titulo: 'Diálogo', anio_inicio: 30, fecha_aproximada: 'c. 30 d.C.', descripcion: 'Texto', citas_clave: ['JHN-3-16'] }],
    referencias_cruzadas: [{ origen_id: 'ROM-5-8', destino_id: 'JHN-3-16' }, { origen_id: 'JHN-3-16', destino_id: '1JN-4-9' }],
  })
  const e = (await obtenerEstudio('JHN-3-16', bd))!
  expect(e.secciones.map((s) => s.id)).toContain('S1')
  expect(e.secciones.map((s) => s.id)).not.toContain('S2')
  expect(e.armonia).toHaveLength(1)
  expect(e.eventos).toHaveLength(1)
  expect(e.referencias).toEqual(['ROM-5-8', '1JN-4-9'])
})

test('concordancia, cadena, capítulo y búsqueda', async () => {
  expect((await versiculosConStrong('h01254', bd)).map((v) => v.id)).toEqual(['GEN-1-1'])
  expect(await eslabonesVecinos('TEMA-SALVACION', 'JHN-3-16', bd)).toEqual({ anterior: 'ISA-53-5', siguiente: 'ROM-10-9' })
  expect(await obtenerCapitulo('JHN', 3, bd)).toHaveLength(1)
  expect(await obtenerCapitulo('JHN', 2, bd)).toHaveLength(0)
  expect((await buscarVersiculos('DIOS', 100, bd)).versiculos.map((v) => v.id)).toEqual(['GEN-1-1', 'JHN-3-16'])
  expect((await buscarVersiculos('unigenito eter', 100, bd)).total).toBe(1)
  expect((await buscarVersiculos('cielos mundo', 100, bd)).total).toBe(0)
  expect(await buscarVersiculos('  ', 100, bd)).toEqual({ total: 0, versiculos: [] })
})

test('integridad: informa de los vínculos pendientes', async () => {
  const r = await revisarIntegridad(bd)
  expect(r.strong).toHaveLength(9)
  expect(r.diccionarios.sort()).toEqual(['PER-DIOS', 'PER-JESUS', 'TEO-CREACION'])
  expect(r.cadenas.sort()).toEqual(['TEMA-AMOR-DIOS', 'TEMA-CREACION', 'TEMA-SOBERANIA-DIOS'])
  expect(r.categorias).toEqual([])
  expect(r.versiculos[0]).toBe('2SA-5-6')
})

test('respaldo completo: exportar, borrar y restaurar devuelve lo mismo', async () => {
  await importar({
    usuario: {
      preferencias: { tema: 'sepia', tamano_letra: 20, capas_activas: ['devocional'], ultima_lectura: 'JHN-3-16' },
      bosquejos: [{ id: 'B1', titulo: 'Sermón', pasajes: ['JHN-3-16'], puntos: [{ titulo: 'Uno', contenido: 'x' }], fecha: '2026-12-30' }],
      subrayados: [{ versiculo_id: 'JHN-3-16', categoria_id: 'COL-PROMESA', inicio: 0, fin: 6 }],
    },
  })
  const antes = await crearRespaldo('completo', bd)
  await bd.transaction('rw', bd.tables, () => Promise.all(bd.tables.map((t) => t.clear())))
  await importarArchivo(leerArchivo(JSON.stringify(antes)), 'reemplazar', bd)
  const despues = await crearRespaldo('completo', bd)
  expect({ ...despues, exportado_en: '' }).toEqual({ ...antes, exportado_en: '' })
})

test('cada versículo recuerda su traducción', async () => {
  expect((await bd.versiculos.get('GEN-1-1'))?.traduccion).toBe('Reina-Valera 1960')
  const base = { id: 'GEN-1-1', libro_id: 'GEN', capitulo: 1, versiculo: 1, texto: 'x' }
  await importar({ traduccion: 'Reina-Valera 2009', versiculos: [base] })
  expect((await bd.versiculos.get('GEN-1-1'))?.traduccion).toBe('Reina-Valera 2009')
  await importar({ versiculos: [base] })
  expect((await bd.versiculos.get('GEN-1-1'))?.traduccion).toBe('Reina-Valera 2009')
})

test('importar solo texto conserva Strong, enlaces y capas', async () => {
  await importar({ versiculos: [{ id: 'GEN-1-1', libro_id: 'GEN', capitulo: 1, versiculo: 1, texto: 'Texto corregido.' }] })
  const e = (await obtenerEstudio('GEN-1-1', bd))!
  expect(e.versiculo?.texto).toBe('Texto corregido.')
  expect(e.strong).toHaveLength(5)
  expect(e.capas).toHaveLength(3)
  expect((await buscarVersiculos('cielos', 100, bd)).total).toBe(0)
})

test('reemplazar solo afecta a las secciones presentes', async () => {
  await importar({ usuario: { notas: [] }, diccionarios: { lugares: [] } }, 'reemplazar')
  expect(await bd.notas.count()).toBe(0)
  expect(await bd.subrayados.count()).toBe(1)
  expect(await bd.versiculos.count()).toBe(2)
  expect(await bd.diccionarios.orderBy('tipo').uniqueKeys()).toEqual(['cultural', 'personajes', 'teologico'])
})

test('al fusionar se conserva la nota local más reciente', async () => {
  const nota = { id: 'NOTA-001', versiculo_id: 'JHN-3-16', titulo: 't', fecha: '2026-01-01' }
  const r = await importar({ usuario: { notas: [{ ...nota, contenido: 'antigua' }] } })
  expect(r.conservados).toBe(1)
  await importar({ usuario: { notas: [{ ...nota, contenido: 'nueva', fecha_modificacion: '2027-01-01' }] } })
  expect((await bd.notas.get('NOTA-001'))?.contenido).toBe('nueva')
})

test('importar dos veces no duplica', async () => {
  const antes = await crearRespaldo('completo', bd)
  await importarArchivo(antes, 'fusionar', bd)
  expect(await bd.subrayados.count()).toBe(1)
})

test('errores de archivo claros y en español', () => {
  expect(detalles(() => leerArchivo('{'))).toContain('JSON válido')
  expect(detalles(() => validarArchivo({ ...cabecera, version_esquema: '9' }))).toContain('no compatible')
  expect(detalles(() => validarArchivo({ ...cabecera, versiculoss: [] }))).toContain('versiculoss')
  const mal = detalles(() => validarArchivo({ ...cabecera, versiculos: [{ id: 'JHN-3-17', libro_id: 'JHN', capitulo: 3, versiculo: 16, texto: 'x' }, { id: 'ZZZ-1-1' }] }))
  expect(mal).toContain('versiculos › 0 › id: El identificador no coincide')
  expect(mal).toContain('versiculos › 1 › id: Referencia no válida')
  expect(mal).not.toMatch(/Invalid|expected|received/)
  expect(detalles(() => validarArchivo({ ...cabecera, secciones: [{ id: 's', inicio: 'JHN-3-9', fin: 'JHN-3-1', titulo: 't' }] }))).toContain('fin del pasaje')
})

test('advierte si un fragmento Strong no está en el texto', async () => {
  const r = await importar({
    versiculos: [{ id: 'GEN-1-2', libro_id: 'GEN', capitulo: 1, versiculo: 2, texto: 'Y la tierra', palabras_strong: [{ palabra: 'cielo', codigo: 'H8064' }] }],
  })
  expect(r.advertencias).toEqual(['Génesis 1:2: «cielo» no aparece en el texto en ese orden.'])
})

test('interpreta referencias escritas a mano', () => {
  const casos: Array<[string, string | null]> = [
    ['Juan 3:16', 'JHN-3-16'], ['jn 3.16', 'JHN-3-16'], ['1 Co. 13', '1CO-13-1'], ['1juan 4 9', '1JN-4-9'], ['génesis', 'GEN-1-1'],
    ['exo 20', 'EXO-20-1'], ['Juan 99', null], ['amor', null], ['principio', null], ['G25', null], ['', null],
  ]
  for (const [entrada, id] of casos) expect([entrada, interpretarReferencia(entrada)]).toEqual([entrada, id])
})

test('buscador general', async () => {
  expect((await buscarTodo('g25', 30, bd))).toMatchObject({ strong: { codigo: 'G25' }, total: 1 })
  expect((await buscarTodo('G9999', 30, bd))).toMatchObject({ strong: null, total: 0 })
  expect((await buscarTodo('salvación', 30, bd))?.cadenas).toHaveLength(1)
  expect((await buscarTodo('nico', 30, bd))?.entradas[0]?.id).toBe('PER-NICODEMO')
  expect((await buscarTodo('jn 3:16', 30, bd))?.referencia).toBe('JHN-3-16')
  expect(await buscarTodo(' ', 30, bd)).toBeNull()
})

test('lectura de un capítulo', async () => {
  const l = (await obtenerLectura('JHN', 3, bd))!
  expect(l.versiculos).toHaveLength(1)
  expect(l.secciones[0]?.titulo).toBe('Jesús y Nicodemo')
  expect(l.entradas).toHaveLength(3)
  expect((await obtenerLectura('JHN', 4, bd))!.secciones).toEqual([])
})

test('segmentos del texto: Strong, varios códigos y diccionario', () => {
  const texto = 'Nicodemo amó la vida eterna'
  const s = segmentar(texto, [{ palabra: 'Amó', codigo: 'G25' }, { palabra: 'vida eterna', codigo: 'G2222' }, { palabra: 'vida eterna', codigo: 'G166' }], [{ id: 'P', nombres: ['Nicodemo'] }, { id: 'X', nombres: ['Nico'] }])
  expect(s.map((x) => x.texto).join('')).toBe(texto)
  expect(s.filter((x) => x.codigos).map((x) => x.codigos)).toEqual([['G25'], ['G2222', 'G166']])
  expect(s[0]).toEqual({ texto: 'Nicodemo', entradaId: 'P' })
})

test('segmentos: solo palabras completas y repeticiones', () => {
  const s = segmentar('Lucas vio luz. Santo, santo', [{ palabra: 'luz', codigo: 'H216' }, { palabra: 'santo', codigo: 'H6918' }, { palabra: 'santo', codigo: 'H6918' }], [])
  expect(s.filter((x) => x.codigos).map((x) => [x.texto, x.codigos])).toEqual([['luz', ['H216']], ['Santo', ['H6918']], ['santo', ['H6918']]])
  expect(segmentar('traluz', [{ palabra: 'luz', codigo: 'H216' }], [])).toEqual([{ texto: 'traluz' }])
})

test('notas, subrayados y preferencias', async () => {
  const id = await guardarNota({ versiculo_id: 'GEN-1-1', titulo: 'A', contenido: 'uno' }, bd)
  const fecha = (await bd.notas.get(id))!.fecha
  await guardarNota({ id, versiculo_id: 'GEN-1-1', titulo: 'A', contenido: 'dos' }, bd)
  expect(await bd.notas.get(id)).toMatchObject({ contenido: 'dos', fecha })
  await borrarNota(id, bd)
  expect(await bd.notas.get(id)).toBeUndefined()

  await alternarSubrayado('JHN-3-16', 'COL-PROMESA', bd)
  expect((await bd.subrayados.toArray()).map((s) => s.categoria_id)).toEqual(['COL-PROMESA'])
  await alternarSubrayado('JHN-3-16', 'COL-PROMESA', bd)
  expect(await bd.subrayados.count()).toBe(0)

  await Promise.all([1, 2, 3].map(() => cambiarPreferencias((p) => ({ tamano_letra: p.tamano_letra + 1 }), bd)))
  expect((await leerPreferencias(bd)).tamano_letra).toBe(23)
})
