import { readFileSync } from 'fs';
import { parseTable4 } from '../src/parse';
import { runChecks, summarise } from '../src/checks';
import { DEFAULT_RULES } from '../src/rules';
for (const f of ['nn30702', 'nn20103', 'nn40303']) {
  const buf = readFileSync(`/home/claude/t4/${f}.xlsx`);
  const t = parseTable4(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), f);
  const { findings, computed } = runChecks(t, DEFAULT_RULES);
  console.log(`\n##### ${f}: ${t.course.code} ${t.course.name} (${t.course.credit} cr) topics ${t.topics.length} assessments ${t.assessments.length}`, summarise(findings));
  console.log('TL', JSON.stringify({ ...computed.tl }), '\nASSESS', JSON.stringify(computed.assess), '\nSBL', JSON.stringify(computed.sbl), '\nGRAND', computed.grandTotal);
  console.log('CAP', computed.capRows.map((r) => `${r.code} marks ${r.marks} slt ${r.totalSLT.toFixed(2)} pct ${r.pctSLT.toFixed(2)} diff ${r.diff.toFixed(2)}`).join(' | '));
  for (const x of findings.filter((x) => x.level !== 'pass' && x.level !== 'info')) console.log(`  [${x.level}] ${x.section} / ${x.title}: ${x.detail.slice(0, 160)} ${x.where ? '@' + x.where : ''}`);
}
