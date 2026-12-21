/**
 * Reads a UMS Table 4 workbook (PPKA template, 23 Sept 2025 layout) from its INPUT sheets
 * (FORM, LEARNING, ASSESSMENT) plus the free-text items on the printed sheet.
 * Cached formula values are ignored on purpose: many files are saved without them,
 * and the checker must recompute everything from the inputs anyway.
 */
import * as XLSX from 'xlsx';

export interface CLO { code: string; statement: string; plo: string; tla: string; loc: string; taxonomy: string; methods: string; task: string; row: number }
export interface Topic {
  n: number; row: number; title: string; subtopics: string; clo: string;
  phys: { L: number; T: number; P: number; O: number }; sync: { L: number; T: number; P: number; O: number };
  asyncMat: number; asyncAct: number; indep: number;
}
export interface Assess {
  n: number; row: number; kind: 'continuous' | 'final'; name: string; learningType: string;
  marks: number[]; // per CLO index 0..4
  f2f: number; sync: number; async: number;
}
export interface Table4 {
  file: string;
  course: { name: string; code: string; credit: number; classification: string; year: string; semester: string; faculty: string; programme: string; lecturers: string[]; prereq: string; transferable: string[]; synopsis: string };
  clos: CLO[];
  topics: Topic[];
  assessments: Assess[];
  text: { resources: string; references: string; addInfo: string; remarks: string };
  sheets: string[];
}

const num = (v: unknown): number => { if (v === null || v === undefined || v === '') return 0; const n = Number(v); return Number.isFinite(n) ? n : 0; };
const str = (v: unknown): string => (v === null || v === undefined ? '' : String(v)).trim();

function cell(ws: XLSX.WorkSheet, addr: string): unknown {
  const c = ws[addr];
  if (!c) return '';
  // a formula cell without a cached value has no v; report empty
  return c.v ?? '';
}

export function parseTable4(buf: ArrayBuffer, file: string): Table4 {
  const wb = XLSX.read(buf, { type: 'array', cellFormula: true });
  const need = ['FORM', 'LEARNING', 'ASSESSMENT'];
  for (const n of need) if (!wb.Sheets[n]) throw new Error(`Sheet "${n}" not found. This does not look like the UMS PPKA Table 4 template.`);
  const F = wb.Sheets.FORM, L = wb.Sheets.LEARNING, A = wb.Sheets.ASSESSMENT;
  const T4 = wb.Sheets['Table 4 - Course Information'];

  const course = {
    name: str(cell(F, 'C4')), code: str(cell(F, 'C5')), credit: num(cell(F, 'C6')), classification: str(cell(F, 'C7')),
    year: str(cell(F, 'C8')), semester: str(cell(F, 'C9')), faculty: str(cell(F, 'C10')), programme: str(cell(F, 'C11')),
    lecturers: [str(cell(F, 'C12')), str(cell(F, 'C13')), str(cell(F, 'C14'))].filter(Boolean),
    prereq: str(cell(F, 'F4')), transferable: [str(cell(F, 'F5')), str(cell(F, 'F6')), str(cell(F, 'F7')), str(cell(F, 'F8'))].filter(Boolean),
    synopsis: str(cell(F, 'F9')),
  };
  const clos: CLO[] = [];
  for (let r = 18; r <= 22; r++) {
    const code = str(cell(F, `B${r}`)); const statement = str(cell(F, `C${r}`));
    if (!code && !statement) continue;
    clos.push({ code: code || `CLO${r - 17}`, statement, plo: str(cell(F, `D${r}`)), tla: str(cell(F, `E${r}`)), loc: str(cell(F, `F${r}`)), taxonomy: str(cell(F, `H${r}`)), methods: str(cell(F, `J${r}`)), task: str(cell(F, `K${r}`)), row: r });
  }
  const topics: Topic[] = [];
  for (let r = 13; r <= 62; r++) {
    const title = str(cell(L, `B${r}`)); const subtopics = str(cell(L, `D${r}`)); const clo = str(cell(L, `I${r}`));
    const h = (c: string) => num(cell(L, `${c}${r}`));
    const t: Topic = { n: topics.length + 1, row: r, title, subtopics, clo, phys: { L: h('J'), T: h('K'), P: h('L'), O: h('M') }, sync: { L: h('N'), T: h('O'), P: h('P'), O: h('Q') }, asyncMat: h('R'), asyncAct: h('S'), indep: h('T') };
    if (!title && !subtopics && !clo && topicSLT(t) === 0) continue;
    topics.push(t);
  }
  const assessments: Assess[] = [];
  const readA = (rows: number[], kind: 'continuous' | 'final') => {
    rows.forEach((r, i) => {
      const name = str(cell(A, `C${r}`));
      const marks = ['E', 'F', 'G', 'H', 'I'].map((c) => num(cell(A, `${c}${r}`)));
      const f2f = num(cell(A, `K${r}`)), sync = num(cell(A, `L${r}`)), asyn = num(cell(A, `M${r}`));
      if (!name && marks.every((m) => !m) && !f2f && !sync && !asyn) return;
      assessments.push({ n: i + 1, row: r, kind, name, learningType: str(cell(A, `D${r}`)), marks, f2f, sync, async: asyn });
    });
  };
  readA([11, 12, 13, 14, 15, 16], 'continuous');
  readA([20, 21, 22, 23, 24], 'final');
  const text = {
    // items 11 to 13 are typed into the merged cells K142:AB143, K144:AB145, K146:AB147 of the printed sheet
    resources: T4 ? str(cell(T4, 'K142')) : '', references: T4 ? str(cell(T4, 'K144')) : '', addInfo: T4 ? str(cell(T4, 'K146')) : '',
    remarks: T4 ? str(cell(T4, 'M12')).replace(/^Remarks:\s*/i, '').trim() : '',
  };
  return { file, course, clos, topics, assessments, text, sheets: wb.SheetNames };
}

export const topicF2FPhys = (t: Topic) => t.phys.L + t.phys.T + t.phys.P + t.phys.O;
export const topicF2FSync = (t: Topic) => t.sync.L + t.sync.T + t.sync.P + t.sync.O;
export const topicNF2F = (t: Topic) => t.asyncMat + t.asyncAct + t.indep;
export const topicSLT = (t: Topic) => topicF2FPhys(t) + topicF2FSync(t) + topicNF2F(t);
/** Template rule (LEARNING!U): Conventional = physical only; Substitute BL = online only; Supportive BL = both. */
export function topicLearningType(t: Topic): 'Conventional' | 'Substitute BL' | 'Supportive BL' | '' {
  const phys = topicF2FPhys(t) > 0; const online = topicF2FSync(t) + t.asyncMat + t.asyncAct > 0;
  return phys && online ? 'Supportive BL' : online ? 'Substitute BL' : phys ? 'Conventional' : '';
}
export const assessTotalMarks = (a: Assess) => a.marks.reduce((p, c) => p + c, 0);
