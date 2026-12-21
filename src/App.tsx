import { signal } from '@preact/signals';
import { useState } from 'preact/hooks';
import { SECTIONS, runChecks, summarise, type Computed, type Finding } from './checks';
import { parseTable4, type Table4 } from './parse';
import { DEFAULT_RULES, RULE_LABELS, type Rules } from './rules';

interface Doc { t: Table4; findings: Finding[]; computed: Computed; error?: string; name: string }
const docs = signal<Doc[]>([]);
const active = signal(0);
const rules = signal<Rules>(loadRules());
const view = signal<'checks' | 'tables' | 'borang' | 'rules'>('checks');
const filter = signal<'all' | 'issues'>('issues');

function loadRules(): Rules { try { const s = localStorage.getItem('t4rules'); return s ? { ...DEFAULT_RULES, ...JSON.parse(s) } : { ...DEFAULT_RULES }; } catch { return { ...DEFAULT_RULES }; } }
function saveRules(r: Rules) { rules.value = r; try { localStorage.setItem('t4rules', JSON.stringify(r)); } catch { /* ignore */ } rerun(); }
function rerun() { docs.value = docs.value.map((d) => d.error ? d : { ...d, ...runChecks(d.t, rules.value) }); }

async function addFiles(files: FileList | File[]) {
  const out: Doc[] = [];
  for (const f of Array.from(files)) {
    try { const t = parseTable4(await f.arrayBuffer(), f.name); out.push({ t, name: f.name, ...runChecks(t, rules.value) }); }
    catch (e: any) { out.push({ t: null as any, findings: [], computed: null as any, error: e.message || String(e), name: f.name }); }
  }
  docs.value = [...docs.value, ...out]; active.value = docs.value.length - out.length;
}

const n2 = (x: number) => (Math.round(x * 100) / 100).toString();
const n1 = (x: number) => (Math.round(x * 10) / 10).toString();
const LEVEL_LABEL = { pass: 'OK', warn: 'Check', fail: 'Fix', info: 'Note' };

export function App() {
  const d = docs.value[active.value];
  return (
    <div class="wrap">
      <header class="top noprint">
        <div><h1>Table 4 Checker</h1><div class="sub">UMS PPKA Table 4 template (23 Sept 2025). Files are read in your browser only; nothing is uploaded or stored.</div></div>
        <div class="row"><label class="btn primary">Open Table 4 workbook(s)<input type="file" accept=".xlsx,.xlsm" multiple hidden onChange={(e) => { const f = (e.target as HTMLInputElement).files; if (f) void addFiles(f); (e.target as HTMLInputElement).value = ''; }} /></label></div>
      </header>
      {!docs.value.length && <Drop />}
      {docs.value.length > 0 && <>
        <nav class="files noprint">{docs.value.map((x, i) => <button key={i} class={'file' + (i === active.value ? ' on' : '')} onClick={() => (active.value = i)}>{x.error ? '⚠ ' : <Badge f={x.findings} />}{x.t?.course.code || x.name}</button>)}
          <button class="file add" onClick={() => (docs.value = [], active.value = 0)}>Clear</button></nav>
        {d?.error && <div class="card bad">{d.name}: {d.error}</div>}
        {d && !d.error && <>
          <div class="card head">
            <div><b>{d.t.course.code}</b> {d.t.course.name}<div class="small muted">{d.t.course.credit} credit · {d.t.course.classification} · Year {d.t.course.year} Sem {d.t.course.semester} · {d.t.course.faculty} {d.t.course.programme} · {d.t.course.lecturers.join('; ')}</div><div class="small muted">File: {d.name}</div></div>
            <Summary f={d.findings} />
          </div>
          <nav class="tabs noprint">{(['checks', 'tables', 'borang', 'rules'] as const).map((v) => <button key={v} class={'tab' + (view.value === v ? ' on' : '')} onClick={() => (view.value = v)}>{{ checks: 'Checks', tables: 'SLT and CAP tables', borang: 'Borang Hasil Semakan', rules: 'Rule pack' }[v]}</button>)}</nav>
          {view.value === 'checks' && <Checks d={d} />}
          {view.value === 'tables' && <Tables d={d} />}
          {view.value === 'borang' && <Borang d={d} />}
          {view.value === 'rules' && <RulesEditor />}
        </>}
      </>}
      <footer class="foot noprint">Table 4 Checker · Nutrition Programme, FSMP UMS · by NOORAA. Computed checks follow the PPKA template's own formulas; narrative items are marked for human review.</footer>
    </div>
  );
}

function Drop() {
  const [over, setOver] = useState(false);
  return (
    <div class={'drop' + (over ? ' over' : '')} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); if (e.dataTransfer?.files) void addFiles(e.dataTransfer.files); }}>
      <div class="big">Drop Table 4 workbooks here</div>
      <div class="muted">.xlsx files on the UMS PPKA template. Several at once is fine. The checker recomputes SLT by topic and CLO, the online (PTG) minimums, assessment weights and the CAP difference from the FORM, LEARNING and ASSESSMENT sheets, and checks items 11 to 13.</div>
    </div>
  );
}

function Badge({ f }: { f: Finding[] }) { const s = summarise(f); return <span class={'badge ' + (s.fail ? 'fail' : s.warn ? 'warn' : 'pass')}>{s.fail ? s.fail : s.warn ? s.warn : '✓'}</span>; }
function Summary({ f }: { f: Finding[] }) { const s = summarise(f); return <div class="sum"><span class="pill fail">{s.fail} to fix</span><span class="pill warn">{s.warn} to check</span><span class="pill pass">{s.pass} OK</span></div>; }

function Checks({ d }: { d: Doc }) {
  const list = d.findings.filter((x) => filter.value === 'all' || x.level !== 'pass');
  return (
    <div>
      <div class="row between noprint" style="margin-bottom:8px"><div class="seg"><button class={filter.value === 'issues' ? 'on' : ''} onClick={() => (filter.value = 'issues')}>Issues only</button><button class={filter.value === 'all' ? 'on' : ''} onClick={() => (filter.value = 'all')}>Everything</button></div><button onClick={() => window.print()}>🖨 Print</button></div>
      {SECTIONS.map((sec) => { const rows = list.filter((x) => x.section === sec); if (!rows.length) return null; return (
        <div class="card" key={sec}><h3>{sec}</h3>
          <table><tbody>{rows.map((x) => <tr key={x.id} class={x.level}><td class="lvl"><span class={'pill ' + x.level}>{LEVEL_LABEL[x.level]}</span></td><td><b>{x.title}</b><div class="small">{x.detail}</div>{x.rule && <div class="tiny muted">Rule: {x.rule}</div>}</td><td class="where">{x.where}</td></tr>)}</tbody></table>
        </div>); })}
      {!list.length && <div class="card ok">No issues found with the current rule pack.</div>}
    </div>
  );
}

function Tables({ d }: { d: Doc }) {
  const C = d.computed; const R = rules.value; const t = d.t;
  return (
    <div>
      <div class="row between noprint" style="margin-bottom:8px"><span class="muted small">All figures recomputed from the input cells; compare with the workbook's own totals.</span><button onClick={() => window.print()}>🖨 Print</button></div>
      <div class="card"><h3>SLT by topic</h3><table class="num"><thead><tr><th class="l">#</th><th class="l">Topic</th><th class="l">CLO</th><th>F2F physical</th><th>F2F online (sync)</th><th>NF2F materials</th><th>NF2F activities</th><th>Independent</th><th>SLT</th><th class="l">Learning type</th></tr></thead><tbody>
        {C.topicTable.map((r) => <tr key={r.n}><td class="l">{r.n}</td><td class="l">{r.title}</td><td class="l">{r.clo}</td><td>{n2(r.phys)}</td><td>{n2(r.sync)}</td><td>{n2(r.asyncMat)}</td><td>{n2(r.asyncAct)}</td><td>{n2(r.indep)}</td><td><b>{n2(r.slt)}</b></td><td class="l">{r.type}</td></tr>)}
        <tr class="tot"><td class="l" colSpan={3}>Total teaching and learning</td><td>{n2(C.tl.phys)}</td><td>{n2(C.tl.sync)}</td><td>{n2(C.tl.asyncMat)}</td><td>{n2(C.tl.asyncAct)}</td><td>{n2(C.tl.indep)}</td><td><b>{n2(C.tl.total)}</b> / {n2(C.tl.target)}</td><td /></tr>
      </tbody></table></div>
      <div class="card"><h3>Assessment plan</h3><table class="num"><thead><tr><th class="l">Assessment</th><th class="l">Type</th>{t.clos.map((c) => <th key={c.code}>{c.code}</th>)}<th>Marks</th><th>SLT</th><th>F2F</th><th>Online</th><th>Independent</th></tr></thead><tbody>
        {C.assessTable.map((a, i) => <tr key={i}><td class="l">{a.name} <span class="tiny muted">({a.kind})</span></td><td class="l">{a.type}</td>{t.clos.map((_, j) => <td key={j}>{a.marks[j] || ''}</td>)}<td><b>{a.total}</b></td><td>{n2(a.sltTotal)}</td><td>{n2(a.f2f)}</td><td>{n2(a.sync + a.async)}</td><td class={a.indep < 0 ? 'bad' : ''}>{n2(a.indep)}</td></tr>)}
        <tr class="tot"><td class="l" colSpan={2}>Total</td>{C.capRows.map((r) => <td key={r.code}>{r.marks}</td>)}<td><b>{C.assess.totalMarks}</b></td><td>{n2(C.assess.sltTotal)} / {n2(C.assess.sltTarget)}</td><td>{n2(C.assess.f2f)}</td><td>{n2(C.assess.online)}</td><td>{n2(C.assess.indep)}</td></tr>
      </tbody></table><div class="small muted" style="margin-top:6px">Assessment SLT = credit × {R.hoursPerCredit} × {R.assessShare} × marks ÷ 100 (template formula). Independent learning = SLT − F2F − online.</div></div>
      <div class="grid2">
        <div class="card"><h3>Course assessment plan (CAP)</h3><table class="num"><thead><tr><th class="l">CLO</th><th>Topics</th><th>T&amp;L SLT</th><th>Assessment SLT</th><th>Total SLT</th><th>% SLT</th><th>Marks</th><th>|% SLT − marks|</th></tr></thead><tbody>
          {C.capRows.map((r) => <tr key={r.code} class={r.diff > R.capTolerance ? 'warnrow' : ''}><td class="l">{r.code}</td><td>{r.topics}</td><td>{n2(r.tlSLT)}</td><td>{n2(r.assessSLT)}</td><td>{n2(r.totalSLT)}</td><td>{n1(r.pctSLT)}</td><td>{r.marks}</td><td><b>{n2(r.diff)}</b></td></tr>)}
          <tr class="tot"><td class="l">Total</td><td>{t.topics.length}</td><td>{n2(C.tl.total)}</td><td>{n2(C.assess.sltTotal)}</td><td>{n2(C.grandTotal)}</td><td>100</td><td>{C.assess.totalMarks}</td><td /></tr>
        </tbody></table></div>
        <div class="card"><h3>SLT summary</h3><table class="num"><tbody>
          <tr><td class="l">Grand total SLT</td><td><b>{n2(C.grandTotal)}</b> / {C.totalSLTTarget} h ({n2(C.grandTotal / R.hoursPerCredit)} credits)</td></tr>
          <tr><td class="l">Teaching and learning</td><td>{n2(C.tl.total)} / {n2(C.tl.target)} h</td></tr>
          <tr><td class="l">Independent learning (recommended)</td><td>{n2(C.tl.indep)} / {n2(C.tl.indepTarget)} h</td></tr>
          <tr><td class="l">Assessment</td><td>{n2(C.assess.sltTotal)} / {n2(C.assess.sltTarget)} h</td></tr>
          <tr><td class="l">% SLT F2F physical</td><td>{n1(C.pct.f2fPhys)}%</td></tr>
          <tr><td class="l">% SLT online and independent</td><td>{n1(C.pct.onlineIndep)}%</td></tr>
          <tr><td class="l">% SLT practical</td><td>{n1(C.pct.practical)}%</td></tr>
          <tr><th class="l" colSpan={2}>Online (PTG, substitute blended learning)</th></tr>
          <tr><td class="l">Learning materials</td><td class={C.sbl.materials < C.sbl.minMat ? 'bad' : ''}>{n2(C.sbl.materials)} / min {n2(C.sbl.minMat)} h</td></tr>
          <tr><td class="l">Learning activities</td><td class={C.sbl.activities < C.sbl.minAct ? 'bad' : ''}>{n2(C.sbl.activities)} / min {n2(C.sbl.minAct)} h</td></tr>
          <tr><td class="l">Online assessment</td><td class={C.sbl.assessment < C.sbl.minAssess ? 'bad' : ''}>{n2(C.sbl.assessment)} / min {n2(C.sbl.minAssess)} h</td></tr>
          <tr class="tot"><td class="l">Online total</td><td class={C.sbl.onlineTotal < C.sbl.onlineTarget ? 'bad' : ''}>{n2(C.sbl.onlineTotal)} / {n2(C.sbl.onlineTarget)} h ({n1(C.sbl.onlineTotal / C.totalSLTTarget * 100)}%)</td></tr>
        </tbody></table></div>
      </div>
    </div>
  );
}

/* Borang Hasil Semakan: 15 items, ADA / TIADA / Ulasan, like the programme's review form. */
const ITEMS: { n: number; perkara: string; pick: (d: Doc) => Finding[] }[] = [
  { n: 1, perkara: 'COURSE NAME', pick: (d) => d.findings.filter((f) => f.title === 'Course name') },
  { n: 2, perkara: 'COURSE CODE', pick: (d) => d.findings.filter((f) => f.title === 'Course code') },
  { n: 3, perkara: 'COURSE CLASSIFICATION', pick: (d) => d.findings.filter((f) => f.title === 'Course classification') },
  { n: 4, perkara: 'SYNOPSIS', pick: (d) => d.findings.filter((f) => f.title === 'Synopsis') },
  { n: 5, perkara: 'NAME(S) OF ACADEMIC STAFF', pick: (d) => d.findings.filter((f) => f.title === 'Academic staff') },
  { n: 6, perkara: 'SEMESTER AND YEAR OFFERED', pick: (d) => d.findings.filter((f) => f.title === 'Year and semester offered' || f.title === 'Semester remarks') },
  { n: 7, perkara: 'CREDIT VALUE', pick: (d) => d.findings.filter((f) => f.title === 'Credit hours' || f.title === 'Grand total SLT') },
  { n: 8, perkara: 'PRE-REQUISITE / CO-REQUISITE', pick: (d) => d.findings.filter((f) => f.title === 'Pre-requisite / co-requisite') },
  { n: 9, perkara: 'COURSE LEARNING OUTCOMES (CLO)', pick: (d) => d.findings.filter((f) => f.section === 'CLO' && !/assessment methods|PLO$/.test(f.title)) },
  { n: 10, perkara: 'MAPPING (CLO, PLO, TEACHING AND ASSESSMENT METHODS)', pick: (d) => d.findings.filter((f) => f.section === 'CLO' && /PLO|assessment methods|not assessed|no topics/.test(f.title)) },
  { n: 11, perkara: 'TRANSFERABLE SKILLS', pick: (d) => d.findings.filter((f) => f.title === 'Transferable skills') },
  { n: 12, perkara: 'SLT (TOPICS, ONLINE SHARE, ASSESSMENT SLT, CAP)', pick: (d) => d.findings.filter((f) => ['Topics', 'SLT', 'Online (PTG)', 'Assessment', 'CAP'].includes(f.section) && f.level !== 'info') },
  { n: 13, perkara: 'RESOURCES (ITEM 11)', pick: (d) => d.findings.filter((f) => f.title.startsWith('Item 11')) },
  { n: 14, perkara: 'REFERENCES (ITEM 12)', pick: (d) => d.findings.filter((f) => f.title.startsWith('Item 12')) },
  { n: 15, perkara: 'ADDITIONAL INFORMATION (ITEM 13)', pick: (d) => d.findings.filter((f) => f.title.startsWith('Item 13')) },
];

function Borang({ d }: { d: Doc }) {
  const [reviewer, setReviewer] = useState(''); const [notes, setNotes] = useState<Record<number, string>>({});
  const s = summarise(d.findings);
  return (
    <div>
      <div class="row between noprint" style="margin-bottom:8px"><input type="text" placeholder="Reviewer name (printed on the form)" value={reviewer} style="max-width:320px" onInput={(e) => setReviewer((e.target as HTMLInputElement).value)} /><button class="primary" onClick={() => window.print()}>🖨 Print / Save as PDF</button></div>
      <div class="borang">
        <div class="bhead">BORANG HASIL SEMAKAN (TABLE 4)</div>
        <div class="binfo"><div><span class="lbl">NAMA KURSUS</span><b>{d.t.course.name || 'Tidak dikesan'}</b></div><div><span class="lbl">KOD KURSUS</span><b>{d.t.course.code}</b></div><div><span class="lbl">KREDIT</span><b>{d.t.course.credit}</b></div><div><span class="lbl">PROGRAM / FAKULTI</span><b>{d.t.course.programme} / {d.t.course.faculty}</b></div></div>
        <table class="btable"><thead><tr><th>#</th><th>Perkara</th><th>ADA</th><th>TIADA</th><th>Ulasan</th></tr></thead><tbody>
          {ITEMS.map((it) => { const rows = it.pick(d); const fails = rows.filter((r) => r.level === 'fail'); const warns = rows.filter((r) => r.level === 'warn'); const tiada = fails.some((r) => /empty|missing|no name|no title|no CLO|no SLT|not assessed|no topics|None listed/i.test(r.detail + r.title)) && !rows.some((r) => r.level === 'pass' && !/Remarks|Semester/.test(r.title)) || (it.n >= 13 && fails.length > 0);
            const ulasan = fails.length || warns.length ? [...fails, ...warns].map((r) => `${r.level === 'fail' ? '✕' : '△'} ${r.title}: ${r.detail}`).join('\n') : 'Ok.';
            return (<tr key={it.n}><td class="c">{it.n}</td><td class="perkara">{it.perkara}</td><td class="c">{tiada ? '' : '/'}</td><td class="c">{tiada ? 'X' : ''}</td><td class="ulasan"><div style="white-space:pre-wrap">{ulasan}</div><textarea class="noprint" placeholder="Reviewer's remark (printed)" value={notes[it.n] || ''} onInput={(e) => setNotes({ ...notes, [it.n]: (e.target as HTMLTextAreaElement).value })} />{notes[it.n] && <div class="printonly rnote">{notes[it.n]}</div>}</td></tr>); })}
        </tbody></table>
        <div class="binfo bottom"><div><span class="lbl">STATUS KESELURUHAN</span><b>{s.fail ? `Perlu diperbetulkan (${s.fail} perkara)` : s.warn ? `Diterima dengan catatan (${s.warn} perkara untuk disemak)` : 'Diterima'}</b></div><div><span class="lbl">SEMAKAN PENGIRAAN</span><b>SLT, PTG, pemberat pentaksiran dan CAP dikira semula daripada sel input mengikut formula templat PPKA</b></div><div><span class="lbl">PENYEMAK</span><b>{reviewer || '____________________'}</b></div><div><span class="lbl">TARIKH</span><b>{new Date().toLocaleDateString('en-GB')}</b></div></div>
        <div class="tiny muted" style="margin-top:8px">Ulasan naratif (sinopsis, perkataan CLO, rujukan) perlu semakan manusia; item bertanda △ adalah peringatan, ✕ perlu dibetulkan.</div>
      </div>
    </div>
  );
}

function RulesEditor() {
  const R = rules.value;
  const [draft, setDraft] = useState<Rules>({ ...R });
  const set = (k: keyof Rules, v: any) => setDraft({ ...draft, [k]: v });
  return (
    <div class="card">
      <h3>Rule pack</h3>
      <p class="small muted">Defaults follow the PPKA template formulas (SLT = credit × 40; 70% teaching and learning, 30% assessment; PTG 30% online split 40:40:20) and the programme's own standards (CAP difference 0, final exam at most 40%). Change a value and every open workbook is rechecked. Saved in this browser only.</p>
      <table class="rules"><tbody>
        {(Object.keys(RULE_LABELS) as (keyof Rules)[]).map((k) => <tr key={k}><td class="l">{RULE_LABELS[k]}</td><td>
          {k === 'sblSplit' ? <div class="row">{[0, 1, 2].map((i) => <input key={i} type="number" step={0.05} min={0} max={1} value={draft.sblSplit[i]} style="width:80px" onInput={(e) => { const a = [...draft.sblSplit] as [number, number, number]; a[i] = Number((e.target as HTMLInputElement).value); set('sblSplit', a); }} />)}</div>
            : k === 'requireFinal' ? <input type="checkbox" checked={draft.requireFinal} onChange={(e) => set(k, (e.target as HTMLInputElement).checked)} />
              : <input type="number" step={k.endsWith('Share') ? 0.05 : k === 'slt_tolerance' ? 0.01 : 1} value={(draft as any)[k]} style="width:120px" onInput={(e) => set(k, Number((e.target as HTMLInputElement).value))} />}
        </td></tr>)}
      </tbody></table>
      <div class="row" style="margin-top:10px"><button class="primary" onClick={() => saveRules(draft)}>Apply and save</button><button onClick={() => { setDraft({ ...DEFAULT_RULES }); saveRules({ ...DEFAULT_RULES }); }}>Reset to template defaults</button></div>
    </div>
  );
}
