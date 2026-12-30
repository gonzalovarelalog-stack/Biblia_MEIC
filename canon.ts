/** Canon protestante de 66 libros. Los identificadores siguen el estándar USFM. */
export type Testamento = 'Antiguo Testamento' | 'Nuevo Testamento'

export interface LibroCanon {
  id: string
  /** Posición canónica, de 1 a 66. */
  orden: number
  nombre: string
  abreviatura: string
  testamento: Testamento
  total_capitulos: number
}

const FILAS: ReadonlyArray<readonly [id: string, nombre: string, abreviatura: string, capitulos: number]> = [
  ['GEN', 'Génesis', 'Gn.', 50],
  ['EXO', 'Éxodo', 'Éx.', 40],
  ['LEV', 'Levítico', 'Lv.', 27],
  ['NUM', 'Números', 'Nm.', 36],
  ['DEU', 'Deuteronomio', 'Dt.', 34],
  ['JOS', 'Josué', 'Jos.', 24],
  ['JDG', 'Jueces', 'Jue.', 21],
  ['RUT', 'Rut', 'Rt.', 4],
  ['1SA', '1 Samuel', '1 S.', 31],
  ['2SA', '2 Samuel', '2 S.', 24],
  ['1KI', '1 Reyes', '1 R.', 22],
  ['2KI', '2 Reyes', '2 R.', 25],
  ['1CH', '1 Crónicas', '1 Cr.', 29],
  ['2CH', '2 Crónicas', '2 Cr.', 36],
  ['EZR', 'Esdras', 'Esd.', 10],
  ['NEH', 'Nehemías', 'Neh.', 13],
  ['EST', 'Ester', 'Est.', 10],
  ['JOB', 'Job', 'Job', 42],
  ['PSA', 'Salmos', 'Sal.', 150],
  ['PRO', 'Proverbios', 'Pr.', 31],
  ['ECC', 'Eclesiastés', 'Ec.', 12],
  ['SNG', 'Cantares', 'Cnt.', 8],
  ['ISA', 'Isaías', 'Is.', 66],
  ['JER', 'Jeremías', 'Jer.', 52],
  ['LAM', 'Lamentaciones', 'Lm.', 5],
  ['EZK', 'Ezequiel', 'Ez.', 48],
  ['DAN', 'Daniel', 'Dn.', 12],
  ['HOS', 'Oseas', 'Os.', 14],
  ['JOL', 'Joel', 'Jl.', 3],
  ['AMO', 'Amós', 'Am.', 9],
  ['OBA', 'Abdías', 'Abd.', 1],
  ['JON', 'Jonás', 'Jon.', 4],
  ['MIC', 'Miqueas', 'Mi.', 7],
  ['NAM', 'Nahúm', 'Nah.', 3],
  ['HAB', 'Habacuc', 'Hab.', 3],
  ['ZEP', 'Sofonías', 'Sof.', 3],
  ['HAG', 'Hageo', 'Hag.', 2],
  ['ZEC', 'Zacarías', 'Zac.', 14],
  ['MAL', 'Malaquías', 'Mal.', 4],
  ['MAT', 'Mateo', 'Mt.', 28],
  ['MRK', 'Marcos', 'Mr.', 16],
  ['LUK', 'Lucas', 'Lc.', 24],
  ['JHN', 'Juan', 'Jn.', 21],
  ['ACT', 'Hechos', 'Hch.', 28],
  ['ROM', 'Romanos', 'Ro.', 16],
  ['1CO', '1 Corintios', '1 Co.', 16],
  ['2CO', '2 Corintios', '2 Co.', 13],
  ['GAL', 'Gálatas', 'Gá.', 6],
  ['EPH', 'Efesios', 'Ef.', 6],
  ['PHP', 'Filipenses', 'Fil.', 4],
  ['COL', 'Colosenses', 'Col.', 4],
  ['1TH', '1 Tesalonicenses', '1 Ts.', 5],
  ['2TH', '2 Tesalonicenses', '2 Ts.', 3],
  ['1TI', '1 Timoteo', '1 Ti.', 6],
  ['2TI', '2 Timoteo', '2 Ti.', 4],
  ['TIT', 'Tito', 'Tit.', 3],
  ['PHM', 'Filemón', 'Flm.', 1],
  ['HEB', 'Hebreos', 'He.', 13],
  ['JAS', 'Santiago', 'Stg.', 5],
  ['1PE', '1 Pedro', '1 P.', 5],
  ['2PE', '2 Pedro', '2 P.', 3],
  ['1JN', '1 Juan', '1 Jn.', 5],
  ['2JN', '2 Juan', '2 Jn.', 1],
  ['3JN', '3 Juan', '3 Jn.', 1],
  ['JUD', 'Judas', 'Jud.', 1],
  ['REV', 'Apocalipsis', 'Ap.', 22],
]

const ORDEN_MATEO = 40

export const CANON: readonly LibroCanon[] = FILAS.map(([id, nombre, abreviatura, total_capitulos], i) => ({
  id,
  orden: i + 1,
  nombre,
  abreviatura,
  testamento: i + 1 < ORDEN_MATEO ? 'Antiguo Testamento' : 'Nuevo Testamento',
  total_capitulos,
}))

export const CANON_POR_ID: ReadonlyMap<string, LibroCanon> = new Map(CANON.map((l) => [l.id, l]))
