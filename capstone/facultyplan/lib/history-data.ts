import {
  emptyPlacement,
  type Workspace,
  type Offering,
  type Season,
} from './planning-workspace';

export type HistoryValue = string | number | boolean | null;
export type HistoryObservation = {
  file: string;
  sheet: string;
  row: number;
  hidden: boolean;
  values: Record<string, HistoryValue>;
  reason?: string;
};
export type HistoryIssue = {
  field: string;
  message: string;
  severity: 'conflict' | 'missing' | 'note';
};
export type HistorySection = {
  id: string;
  term: Season;
  year: number;
  crn: string;
  courseCode: string | null;
  title: string | null;
  group: string;
  values: Record<string, HistoryValue[]>;
  observations: HistoryObservation[];
  meetings: {
    values: Record<string, HistoryValue>;
    sources: { file: string; sheet: string; row: number }[];
  }[];
  issues: HistoryIssue[];
};
export type HistorySummarySection = Omit<HistorySection, 'observations'> & {
  sourceCount: number;
};
export type HistorySheet = {
  name: string;
  totalRows: number;
  includedRows: number;
  excludedRows: number;
  blankRows: number;
  incompleteRows: number;
  hiddenIncludedRows: number;
  headers: { column: string; name: string }[];
  scopeNote: string;
};
export type HistoryWorkbook = {
  file: string;
  sha256: string;
  term: Season;
  year: number;
  sheets: HistorySheet[];
  sectionCount: number;
};
export type HistoryManifest = {
  version: 1;
  importedAt: string;
  workbooks: HistoryWorkbook[];
  unresolved: HistoryObservation[];
  summary: {
    sectionCount: number;
    observationCount: number;
    unresolvedCount: number;
    worksheetCount: number;
  };
};
export type HistoryResponse = {
  collectionId: string | null;
  manifest: HistoryManifest | null;
  sections: HistorySummarySection[];
};

// Preserve the workbook's codes; a session code is not a delivery mode.
export function fieldValues(
  s: Pick<HistorySection, 'values'>,
  field: string,
): HistoryValue[] {
  return s.values[field] ?? [];
}
export function fieldText(
  s: Pick<HistorySection, 'values'>,
  field: string,
): string {
  const values = fieldValues(s, field);
  return values.length ? values.map(String).join(' / ') : 'Not recorded';
}
export function hasConflict(s: Pick<HistorySection, 'issues'>) {
  return s.issues.some((i) => i.severity === 'conflict');
}
export function snapshotIsCurrent(
  s: Pick<HistorySection, 'values' | 'term' | 'year'>,
  today = new Date().toISOString().slice(0, 10),
) {
  const ends = fieldValues(s, 'End Date')
    .map(String)
    .filter((d) => /^\d{4}-\d\d-\d\d/.test(d));
  // Missing end dates cannot prove a snapshot is completed.
  return !ends.length || ends.some((d) => d.slice(0, 10) >= today);
}
export type FieldPattern = {
  course: string;
  total: number;
  usable: number;
  missing: number;
  conflicting: number;
  counts: { value: string; count: number }[];
  terms: number;
};
export function historicalPatterns(
  sections: HistorySummarySection[],
  field: string,
): FieldPattern[] {
  const courses = new Map<string, HistorySummarySection[]>();
  for (const section of sections) {
    if (!section.courseCode) continue;
    courses.set(section.courseCode, [
      ...(courses.get(section.courseCode) ?? []),
      section,
    ]);
  }
  return [...courses]
    .map(([course, rows]) => {
      const counts = new Map<string, number>();
      let missing = 0,
        conflicting = 0;
      for (const s of rows) {
        const values = fieldValues(s, field);
        if (!values.length) missing++;
        else if (
          values.length !== 1 ||
          s.issues.some((i) => i.field === field && i.severity === 'conflict')
        )
          conflicting++;
        else
          counts.set(
            String(values[0]),
            (counts.get(String(values[0])) ?? 0) + 1,
          );
      }
      return {
        course,
        total: rows.length,
        usable: rows.length - missing - conflicting,
        missing,
        conflicting,
        counts: [...counts]
          .map(([value, count]) => ({ value, count }))
          .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value)),
        terms: new Set(rows.map((s) => `${s.term} ${s.year}`)).size,
      };
    })
    .sort((a, b) => a.course.localeCompare(b.course));
}

export type HistoryCopyPreview = {
  additions: { source: HistorySummarySection; offering: Offering }[];
  skipped: { source: HistorySummarySection; reason: string }[];
};
function termKey(value: string) {
  // Stable bounded identifier, not a security token. A collision is skipped, never overwritten.
  let hash = BigInt('14695981039346656037');
  for (const char of value)
    hash = BigInt.asUintN(
      64,
      (hash ^ BigInt(char.codePointAt(0)!)) * BigInt('1099511628211'),
    );
  return hash.toString(16);
}
export function previewHistoryCopy(
  workspace: Workspace,
  termId: string,
  sections: HistorySummarySection[],
): HistoryCopyPreview {
  const term = workspace.terms.find((t) => t.id === termId);
  const result: HistoryCopyPreview = { additions: [], skipped: [] };
  const seen = new Set<string>();
  for (const s of sections) {
    const course = workspace.courses.find((c) => c.code === s.courseCode);
    const id = `hist:${termKey(termId)}:${s.id}`;
    const number = `H-${s.crn}`;
    const identity = `${s.courseCode}/${number}`;
    let reason = '';
    if (!term) reason = 'Choose an existing destination term.';
    else if (!s.courseCode || !s.title)
      reason = 'Missing or conflicting course identity.';
    else if (!course || course.status !== 'included')
      reason =
        'Include this course in Courses & plans first; degree ownership needs chair review.';
    else if (hasConflict(s))
      reason = 'Conflicting source facts require review before planning reuse.';
    else if (
      workspace.terms.some((t) => t.sections.some((o) => o.id === id)) ||
      term.sections.some(
        (o) =>
          o.courseCode === s.courseCode &&
          (o.number === number || o.number === s.crn),
      ) ||
      seen.has(identity)
    )
      reason = 'Already present, or destination course/section number exists.';
    else if (term.sections.length + result.additions.length >= 200)
      reason = 'Destination reached the 200-section limit.';
    if (reason) result.skipped.push({ source: s, reason });
    else {
      seen.add(identity);
      result.additions.push({
        source: s,
        offering: {
          id,
          courseCode: s.courseCode!,
          number,
          enrollment: 0,
          equipment: '',
          facultyId: null,
          locked: false,
          placement: emptyPlacement(),
        },
      });
    }
  }
  return result;
}
