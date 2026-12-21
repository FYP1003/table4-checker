import { assessTotalMarks, topicF2FPhys, topicF2FSync, topicLearningType, topicSLT, type Table4, type Topic } from './parse';
import type { Rules } from './rules';

export type Level = 'pass' | 'warn' | 'fail' | 'info';
export interface Finding { id: string; section: string; level: Level; title: string; detail: string; where?: string; rule?: string }

export interface CloRow { code: string; topics: number; tlSLT: number; assessSLT: number; totalSLT: number; pctSLT: number; marks: number; diff: number }
export interface Computed {
  credit: number; totalSLTTarget: number;
  tl: { phys: number; sync: number; asyncMat: number; asyncAct: number; indep: number; total: number; target: number; indepTarget: number };
  sbl: { materials: number; activities: number; assessment: number; minMat: number; minAct: number; minAssess: number; onlineTotal: number; onlineTarget: number };
  assess: { continuousMarks: number; finalMarks: number; totalMarks: number; sltTarget: number; sltTotal: number; f2f: number; online: number; indep: number };
  grandTotal: number; capRows: CloRow[];
  topicTable: { n: number; title: string; clo: string; phys: number; sync: number; asyncMat: number; asyncAct: number; indep: number; slt: number; type: string }[];
  assessTable: { kind: string; name: string; type: string; marks: number[]; total: number; sltTotal: number; f2f: number; sync: number; async: number; indep: number }[];
  pct: { f2fPhys: number; onlineIndep: number; practical: number };
}

const r2 = (x: number) => Math.round(x * 100) / 100;
const r1 = (x: number) => Math.round(x * 10) / 10;

export function compute(t: Table4, R: Rules): Computed {
  const credit = t.course.credit;
  const base = credit * R.hoursPerCredit;
  const tl = { phys: 0, sync: 0, asyncMat: 0, asyncAct: 0, indep: 0, total: 0, target: base * R.tlShare, indepTarget: credit * 14 * R.tlShare };
  let sblMat = 0, sblAct = 0;
  const topicTable = t.topics.map((x) => {
    const phys = topicF2FPhys(x), sync = topicF2FSync(x);
    tl.phys += phys; tl.sync += sync; tl.asyncMat += x.asyncMat; tl.asyncAct += x.asyncAct; tl.indep += x.indep;
    const type = topicLearningType(x);
    if (type === 'Substitute BL') { sblMat += sync + x.asyncMat; sblAct += x.asyncAct; }
    return { n: x.n, title: x.title, clo: x.clo, phys, sync, asyncMat: x.asyncMat, asyncAct: x.asyncAct, indep: x.indep, slt: topicSLT(x), type };
  });
  tl.total = tl.phys + tl.sync + tl.asyncMat + tl.asyncAct + tl.indep;

  const assess = { continuousMarks: 0, finalMarks: 0, totalMarks: 0, sltTarget: base * R.assessShare, sltTotal: 0, f2f: 0, online: 0, indep: 0 };
  let sblAssess = 0;
  const assessTable = t.assessments.map((a) => {
    const total = assessTotalMarks(a);
    const sltTotal = base * R.assessShare * total / 100;      // template: $D$5*40*0.3*J/100
    const indep = sltTotal - a.f2f - a.sync - a.async;         // template: N = O - K - L - M
    if (a.kind === 'continuous') assess.continuousMarks += total; else assess.finalMarks += total;
    assess.sltTotal += sltTotal; assess.f2f += a.f2f; assess.online += a.sync + a.async; assess.indep += indep;
    if (a.learningType === 'Substitute BL') sblAssess += a.sync + a.async;
    return { kind: a.kind, name: a.name, type: a.learningType, marks: a.marks, total, sltTotal, f2f: a.f2f, sync: a.sync, async: a.async, indep };
  });
  assess.totalMarks = assess.continuousMarks + assess.finalMarks;

  const sbl = { materials: sblMat, activities: sblAct, assessment: sblAssess, minMat: base * R.sblSplit[0] * R.sblShare, minAct: base * R.sblSplit[1] * R.sblShare, minAssess: base * R.sblSplit[2] * R.sblShare, onlineTotal: sblMat + sblAct + sblAssess, onlineTarget: base * R.sblShare };
  const grandTotal = tl.total + assess.sltTotal;

  // CAP, as the template's CAP sheet computes it
  const capRows: CloRow[] = t.clos.map((c, i) => {
    const tlSLT = t.topics.filter((x) => x.clo === c.code).reduce((p, x) => p + topicSLT(x), 0);
    const marks = t.assessments.reduce((p, a) => p + (a.marks[i] || 0), 0);
    const assessSLT = base * R.assessShare * marks / 100;      // ASSESSMENT!E27 etc.
    return { code: c.code, topics: t.topics.filter((x) => x.clo === c.code).length, tlSLT, assessSLT, totalSLT: tlSLT + assessSLT, pctSLT: 0, marks, diff: 0 };
  });
  const sumU = capRows.reduce((p, r) => p + r.totalSLT, 0);
  for (const r of capRows) { r.pctSLT = sumU ? r.totalSLT / sumU * 100 : 0; r.diff = Math.abs(r.marks - r.pctSLT); }

  const f2fPhysAll = tl.phys + assess.f2f;
  const pct = { f2fPhys: grandTotal ? f2fPhysAll / grandTotal * 100 : 0, onlineIndep: grandTotal ? (grandTotal - f2fPhysAll) / grandTotal * 100 : 0, practical: grandTotal ? t.topics.reduce((p, x) => p + x.phys.P + x.sync.P, 0) / grandTotal * 100 : 0 };
  return { credit, totalSLTTarget: base, tl, sbl, assess, grandTotal, capRows, topicTable, assessTable, pct };
}

export function runChecks(t: Table4, R: Rules): { findings: Finding[]; computed: Computed } {
  const C = compute(t, R);
  const F: Finding[] = [];
  const add = (section: string, level: Level, title: string, detail: string, where?: string, rule?: string) => F.push({ id: `${section}-${F.length}`, section, level, title, detail, where, rule });
  const eq = (a: number, b: number) => Math.abs(a - b) <= R.slt_tolerance;
  const c = t.course;

  // --- 1. Course information
  add('Course information', c.name ? 'pass' : 'fail', 'Course name', c.name || 'Empty in FORM!C4', 'FORM!C4');
  add('Course information', /^[A-Z]{2}\d{5}$/.test(c.code) ? 'pass' : c.code ? 'warn' : 'fail', 'Course code', c.code || 'Empty', 'FORM!C5', 'UMS course codes are two letters and five digits');
  add('Course information', c.credit > 0 ? 'pass' : 'fail', 'Credit hours', c.credit ? `${c.credit} credit${c.credit === 1 ? '' : 's'} = ${C.totalSLTTarget} h SLT` : 'Missing or not a number', 'FORM!C6');
  add('Course information', c.classification ? 'pass' : 'fail', 'Course classification', c.classification || 'Empty', 'FORM!C7');
  add('Course information', c.year && c.semester ? 'pass' : 'fail', 'Year and semester offered', `Year ${c.year || '?'}, Semester ${c.semester || '?'}`, 'FORM!C8:C9');
  add('Course information', c.lecturers.length ? 'pass' : 'fail', 'Academic staff', c.lecturers.join('; ') || 'None listed', 'FORM!C12:C14');
  add('Course information', c.prereq ? 'pass' : 'warn', 'Pre-requisite / co-requisite', c.prereq || 'Empty: write "None" rather than leaving it blank', 'FORM!F4');
  add('Course information', c.synopsis.length > 80 ? 'pass' : c.synopsis ? 'warn' : 'fail', 'Synopsis', c.synopsis ? `${c.synopsis.split(/\s+/).length} words` : 'Empty', 'FORM!F9', 'Synopsis should state content, teaching strategies and measurable outcomes (narrative review)');
  add('Course information', c.transferable.length >= R.minTransferable ? 'pass' : 'warn', 'Transferable skills', c.transferable.join('; ') || 'None', 'FORM!F5:F8', `At least ${R.minTransferable}`);
  add('Course information', t.text.remarks ? 'pass' : 'warn', 'Semester remarks', t.text.remarks || 'Remarks cell is empty: state "Semester lazim" or "N/A" so the offering is unambiguous', "Table 4!M12");

  // --- 2. CLOs
  add('CLO', t.clos.length ? 'pass' : 'fail', 'Number of CLOs', `${t.clos.length}`, 'FORM!B18:B22');
  t.clos.forEach((clo) => {
    const drafty = /\b(old|new)\s*[-:]/i.test(clo.statement);
    if (drafty) add('CLO', 'fail', `${clo.code} statement contains draft markers`, 'Statement still carries "Old -" / "New -" text. Keep one final statement.', `FORM!C${clo.row}`);
    if (!clo.statement) add('CLO', 'fail', `${clo.code} statement empty`, '', `FORM!C${clo.row}`);
    if (!/^PLO\s?\d+$/i.test(clo.plo)) add('CLO', 'fail', `${clo.code} PLO`, `"${clo.plo || ''}" is not a single PLO code (expected e.g. "PLO 3")`, `FORM!D${clo.row}`);
    if (!/^C[1-5][A-F]?$/.test(clo.loc)) add('CLO', 'fail', `${clo.code} learning outcome cluster`, `"${clo.loc || ''}" is not an MQF cluster code (C1, C2, C3A to C3F, C4A, C4B, C5)`, `FORM!F${clo.row}`);
    if (!/^(CT[1-6]|AT[1-5]|PT[1-7])$/.test(clo.taxonomy)) add('CLO', 'fail', `${clo.code} taxonomy level`, `"${clo.taxonomy || ''}" is not a template taxonomy code (CT1 to CT6, AT1 to AT5, PT1 to PT7)`, `FORM!H${clo.row}`);
    const verb = clo.statement.replace(/^(old|new)\s*[-:]\s*/i, '').split(/\s+/)[0] || '';
    const levelVerbs: Record<string, RegExp> = { CT1: /^(define|list|name|recall|identify|state|describe)$/i, CT2: /^(explain|describe|summari[sz]e|interpret|classify|discuss|outline)$/i, CT3: /^(apply|use|demonstrate|compute|calculate|implement|solve|conduct|perform)$/i, CT4: /^(analy[sz]e|differentiate|compare|organi[sz]e|examine|distinguish|relate|categori[sz]e)$/i, CT5: /^(evaluate|justify|assess|critique|judge|appraise|recommend)$/i, CT6: /^(design|develop|create|formulate|construct|propose|plan|produce|compose)$/i };
    if (clo.taxonomy in levelVerbs && verb && !levelVerbs[clo.taxonomy].test(verb)) {
      add('CLO', 'warn', `${clo.code} verb vs taxonomy`, `Statement starts with "${verb}" but the taxonomy level is ${clo.taxonomy}. Check that the verb matches the level (narrative review).`, `FORM!C${clo.row}`);
    }
    const topicsN = t.topics.filter((x) => x.clo === clo.code).length;
    if (!topicsN) add('CLO', 'fail', `${clo.code} has no topics`, 'No topic in LEARNING is mapped to this CLO', 'LEARNING!I13:I62');
    const assessed = t.assessments.filter((a) => (a.marks[t.clos.indexOf(clo)] || 0) > 0);
    if (!assessed.length) add('CLO', 'fail', `${clo.code} is not assessed`, 'No assessment carries marks for this CLO', 'ASSESSMENT!E11:I24');
    else {
      // methods listed in FORM vs assessments that carry marks
      const listed = clo.methods.toLowerCase();
      const missing = assessed.filter((a) => { const key = a.name.toLowerCase().split(/[:(]/)[0].trim(); return key && !listed.includes(key.slice(0, Math.min(12, key.length))); });
      if (listed && missing.length) add('CLO', 'warn', `${clo.code} assessment methods list`, `FORM lists "${clo.methods}" but marks for this CLO also come from: ${missing.map((a) => a.name).join('; ')}. Align the list with the assessment plan.`, `FORM!J${clo.row}`);
    }
  });
  const plos = t.clos.map((x) => x.plo.toUpperCase().replace(/\s+/g, ' '));
  const dupPlo = plos.filter((p, i) => p && plos.indexOf(p) !== i);
  if (dupPlo.length) add('CLO', 'info', 'Several CLOs map to the same PLO', [...new Set(dupPlo)].join(', ') + '. Allowed, but confirm this is intended.', 'FORM!D18:D22');

  // --- 3. Topics and SLT
  t.topics.forEach((x) => {
    if (!x.title) add('Topics', 'fail', `Topic ${x.n}: no title`, '', `LEARNING!B${x.row}`);
    if (!x.subtopics) add('Topics', 'warn', `Topic ${x.n}: no subtopics`, x.title, `LEARNING!D${x.row}`);
    if (!x.clo) add('Topics', 'fail', `Topic ${x.n}: no CLO`, x.title, `LEARNING!I${x.row}`);
    else if (!t.clos.some((cl) => cl.code === x.clo)) add('Topics', 'fail', `Topic ${x.n}: CLO "${x.clo}" does not exist`, x.title, `LEARNING!I${x.row}`);
    if (topicSLT(x) === 0) add('Topics', 'fail', `Topic ${x.n}: no SLT hours`, x.title, `LEARNING!J${x.row}:T${x.row}`);
  });
  const noIndep = t.topics.filter((x) => x.indep === 0 && topicSLT(x) > 0);
  if (noIndep.length) add('Topics', 'warn', `${noIndep.length} topic${noIndep.length > 1 ? 's' : ''} without independent learning hours`, `Topics ${noIndep.map((x) => x.n).join(', ')}. Most topics carry NF2F independent learning time; confirm this is intended.`, 'LEARNING!T13:T62');
  const titles = t.topics.map((x) => x.title.trim().toLowerCase()).filter(Boolean);
  const dupT = [...new Set(titles.filter((s, i) => titles.indexOf(s) !== i))];
  if (dupT.length) add('Topics', 'fail', 'Duplicate topic titles', dupT.join('; '), 'LEARNING!B13:B62');
  add('Topics', 'info', 'Topics', `${t.topics.length} topics; ${t.clos.map((cl) => `${cl.code}: ${t.topics.filter((x) => x.clo === cl.code).length}`).join(', ')}`);

  const tl = C.tl;
  add('SLT', eq(tl.total, tl.target) ? 'pass' : 'fail', 'Teaching and learning SLT', `${r2(tl.total)} h entered; template requires ${r2(tl.target)} h (${c.credit} × ${R.hoursPerCredit} × ${R.tlShare}). Difference ${r2(tl.total - tl.target)} h.`, 'LEARNING!V70 vs V72', `credit × ${R.hoursPerCredit} × ${R.tlShare}`);
  add('SLT', Math.abs(tl.indep - tl.indepTarget) <= 0.5 ? 'pass' : 'warn', 'Independent learning SLT', `${r2(tl.indep)} h entered; template recommends ${r2(tl.indepTarget)} h (credit × 14 × ${R.tlShare}).`, 'LEARNING!V66 vs V73', 'template recommendation, not a hard limit');
  add('SLT', eq(C.assess.totalMarks, 100) ? 'pass' : 'fail', 'Assessment marks total', `${C.assess.totalMarks} marks (continuous ${C.assess.continuousMarks} + final ${C.assess.finalMarks}); must be 100.`, 'ASSESSMENT!J26');
  add('SLT', eq(C.assess.sltTotal, C.assess.sltTarget) ? 'pass' : 'fail', 'Assessment SLT', `${r2(C.assess.sltTotal)} h (template computes ${R.assessShare} × ${C.totalSLTTarget} × marks/100); required ${r2(C.assess.sltTarget)} h.`, 'ASSESSMENT!O33 vs O35');
  C.assessTable.forEach((a, i) => { if (a.indep < -R.slt_tolerance) add('SLT', 'fail', `${a.name || (a.kind + ' ' + (i + 1))}: assessment hours exceed its SLT`, `F2F ${a.f2f} + online ${a.sync + a.async} = ${r2(a.f2f + a.sync + a.async)} h but its SLT is ${r2(a.sltTotal)} h (${a.total} marks). Independent learning would be negative.`, `ASSESSMENT!K:N row ${t.assessments[i].row}`); });
  add('SLT', eq(C.grandTotal, C.totalSLTTarget) ? 'pass' : 'fail', 'Grand total SLT', `${r2(C.grandTotal)} h = ${r2(C.grandTotal / R.hoursPerCredit)} credits; required ${C.totalSLTTarget} h for ${c.credit} credits.`, 'SLT SUMMARY!G79:G80');

  // --- 4. Online / PTG
  const s = C.sbl;
  add('Online (PTG)', s.materials >= s.minMat - R.slt_tolerance ? 'pass' : 'fail', 'Substitute BL: learning materials', `${r2(s.materials)} h; minimum ${r2(s.minMat)} h (credit × ${R.hoursPerCredit} × ${R.sblSplit[0]} × ${R.sblShare}).`, 'LEARNING!AA63 vs V74');
  add('Online (PTG)', s.activities >= s.minAct - R.slt_tolerance ? 'pass' : 'fail', 'Substitute BL: learning activities', `${r2(s.activities)} h; minimum ${r2(s.minAct)} h.`, 'LEARNING!AB63 vs V75');
  add('Online (PTG)', s.assessment >= s.minAssess - R.slt_tolerance ? 'pass' : 'fail', 'Substitute BL: online assessment', `${r2(s.assessment)} h; minimum ${r2(s.minAssess)} h. Only assessments whose Learning Type is "Substitute BL" count.`, 'ASSESSMENT!S17 vs LEARNING!V76');
  add('Online (PTG)', s.onlineTotal >= s.onlineTarget - R.slt_tolerance ? 'pass' : 'fail', 'Online share of SLT', `${r2(s.onlineTotal)} h of ${C.totalSLTTarget} h = ${r1(s.onlineTotal / C.totalSLTTarget * 100)}%; PTG requires ${R.sblShare * 100}% (${r2(s.onlineTarget)} h).`);
  t.topics.forEach((x) => { const ty = topicLearningType(x); if (ty === 'Supportive BL') add('Online (PTG)', 'info', `Topic ${x.n} is Supportive BL`, `${x.title}: has both physical and online hours, so its online hours do not count towards the PTG substitute minimum.`, `LEARNING!U${x.row}`); });

  // --- 5. Assessment plan
  const finalPct = C.assess.finalMarks;
  if (R.requireFinal && !t.assessments.some((a) => a.kind === 'final')) add('Assessment', 'fail', 'No final assessment', 'Rule pack requires one.');
  if (finalPct > R.finalMaxPct) add('Assessment', 'fail', 'Final assessment weight', `${finalPct}% exceeds the maximum ${R.finalMaxPct}%.`, 'ASSESSMENT!J25', `max ${R.finalMaxPct}%`);
  else if (finalPct < R.finalMinPct) add('Assessment', 'fail', 'Final assessment weight', `${finalPct}% is below the minimum ${R.finalMinPct}%.`, 'ASSESSMENT!J25');
  else add('Assessment', 'pass', 'Final assessment weight', `${finalPct}% (continuous ${C.assess.continuousMarks}%).`, 'ASSESSMENT!J17, J25');
  if (C.assess.continuousMarks > R.continuousMaxPct) add('Assessment', 'fail', 'Continuous assessment weight', `${C.assess.continuousMarks}% exceeds ${R.continuousMaxPct}%.`);
  t.assessments.forEach((a) => {
    if (!a.name) add('Assessment', 'fail', `${a.kind} ${a.n}: no name`, '', `ASSESSMENT!C${a.row}`);
    if (!['Conventional', 'Substitute BL', 'Supportive BL'].includes(a.learningType)) add('Assessment', 'fail', `${a.name || a.kind + ' ' + a.n}: learning type`, `"${a.learningType}" is not Conventional / Substitute BL / Supportive BL`, `ASSESSMENT!D${a.row}`);
    const online = a.sync + a.async > 0, f2f = a.f2f > 0;
    const expected = f2f && online ? 'Supportive BL' : online ? 'Substitute BL' : f2f ? 'Conventional' : '';
    if (expected && a.learningType && expected !== a.learningType) add('Assessment', 'warn', `${a.name}: learning type vs hours`, `Marked "${a.learningType}" but the hours entered (F2F ${a.f2f}, online ${a.sync + a.async}) suggest "${expected}".`, `ASSESSMENT!D${a.row}`);
    if (assessTotalMarks(a) === 0) add('Assessment', 'fail', `${a.name || a.kind + ' ' + a.n}: no marks`, '', `ASSESSMENT!E${a.row}:I${a.row}`);
  });

  // --- 6. CAP
  C.capRows.forEach((r) => {
    const lvl: Level = r.diff <= R.capTolerance + 1e-9 ? 'pass' : r.diff <= 1 ? 'warn' : 'fail';
    add('CAP', lvl, `${r.code}: % SLT vs marks`, `SLT ${r2(r.totalSLT)} h (${r2(r.tlSLT)} teaching + ${r2(r.assessSLT)} assessment) = ${r1(r.pctSLT)}% of SLT; marks ${r.marks}%. Difference ${r2(r.diff)}.`, 'CAP!U:W', `difference ≤ ${R.capTolerance}`);
  });

  // --- 7. Items 11 to 13
  add('Items 11 to 13', t.text.resources ? 'pass' : 'fail', 'Item 11 special requirements / resources', t.text.resources ? t.text.resources.slice(0, 120) : 'Empty. State the software, lab or data needed, or "N/A".', 'Table 4!K142');
  const refCount = t.text.references ? t.text.references.split(/\n+/).filter((l) => l.trim().length > 20).length : 0;
  add('Items 11 to 13', refCount >= R.minReferences ? 'pass' : refCount ? 'warn' : 'fail', 'Item 12 references', refCount ? `${refCount} entries found` : 'Empty. The template requires required and further readings, most current, APA, alphabetical.', 'Table 4!K144', `at least ${R.minReferences}`);
  add('Items 11 to 13', t.text.addInfo ? 'pass' : 'warn', 'Item 13 additional information', t.text.addInfo ? t.text.addInfo.slice(0, 120) : 'Empty. Write "N/A" if none.', 'Table 4!K146');

  return { findings: F, computed: C };
}

export const SECTIONS = ['Course information', 'CLO', 'Topics', 'SLT', 'Online (PTG)', 'Assessment', 'CAP', 'Items 11 to 13'];
export function summarise(F: Finding[]) {
  const n = (l: Level) => F.filter((f) => f.level === l).length;
  return { fail: n('fail'), warn: n('warn'), pass: n('pass'), info: n('info') };
}
export function topicLine(x: Topic) { return `${x.n}. ${x.title}`; }
