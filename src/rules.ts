/** Editable rule pack. Values are shown on screen and can be changed by the reviewer; defaults follow the PPKA template formulas and UMS guidelines. */
export interface Rules {
  hoursPerCredit: number;        // SLT per credit (template: 40)
  tlShare: number;               // share of SLT for teaching and learning (template: 0.7)
  assessShare: number;           // share of SLT for assessment (template: 0.3)
  sblShare: number;              // online (substitute BL) share of SLT, PTG (template: 0.3)
  sblSplit: [number, number, number]; // materials : activities : assessment (template 0.4 : 0.4 : 0.2)
  capTolerance: number;          // allowed |% SLT - total marks| per CLO (percentage points)
  finalMaxPct: number;           // final assessment at most this % of total marks
  finalMinPct: number;           // final assessment at least this % (0 = no minimum, e.g. courses with no exam)
  continuousMaxPct: number;      // continuous assessment at most this %
  requireFinal: boolean;         // a final assessment must exist
  minReferences: number;         // references expected in item 12
  minTransferable: number;       // transferable skills expected
  slt_tolerance: number;         // hours tolerance when comparing totals
}
export const DEFAULT_RULES: Rules = {
  hoursPerCredit: 40, tlShare: 0.7, assessShare: 0.3, sblShare: 0.3, sblSplit: [0.4, 0.4, 0.2],
  capTolerance: 0, finalMaxPct: 40, finalMinPct: 0, continuousMaxPct: 100, requireFinal: false,
  minReferences: 5, minTransferable: 1, slt_tolerance: 0.01,
};
export const RULE_LABELS: Record<keyof Rules, string> = {
  hoursPerCredit: 'SLT hours per credit (template: 40)',
  tlShare: 'Share of SLT for teaching and learning (template: 0.7)',
  assessShare: 'Share of SLT for assessment (template: 0.3)',
  sblShare: 'Online share of SLT required by PTG (template: 0.3)',
  sblSplit: 'Online split materials : activities : assessment (template 0.4 : 0.4 : 0.2)',
  capTolerance: 'CAP: allowed difference between % SLT and total marks per CLO (percentage points)',
  finalMaxPct: 'Final assessment: maximum % of total marks',
  finalMinPct: 'Final assessment: minimum % of total marks (0 = none required)',
  continuousMaxPct: 'Continuous assessment: maximum % of total marks',
  requireFinal: 'A final assessment must exist',
  minReferences: 'Minimum number of references (item 12)',
  minTransferable: 'Minimum number of transferable skills (item 9)',
  slt_tolerance: 'Tolerance (hours) when comparing SLT totals',
};
