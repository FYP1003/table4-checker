# Table 4 Checker

Recomputes a UMS Table 4 workbook (PPKA template, 23 Sept 2025) from its input sheets and reports, with cell references:
SLT by topic and by CLO, teaching and learning versus assessment SLT, the PTG online minimums (substitute blended learning 40:40:20 of 30%),
assessment weights, the CAP difference per CLO, CLO/PLO/taxonomy codes, topic housekeeping and items 11 to 13.
Everything runs in the browser; no file is uploaded or stored. Output includes a printable Borang Hasil Semakan.

Live: https://fyp1003.github.io/table4-checker/

Rules are an editable rule pack (Rule pack tab), saved in the browser. Defaults mirror the template's own formulas.

Development: `npm install`, `npm run dev`; engine test against sample workbooks: `npx tsx test/run.ts`; build: `npm run build` then copy `dist` to `docs` for GitHub Pages.
