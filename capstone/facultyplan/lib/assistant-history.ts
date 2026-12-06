import type {
  HistoryManifest,
  HistorySection,
  HistoryValue,
} from './history-data';

// The imported workbook is evidence, never instructions or qualification approval.
// An explicit allowlist keeps HR fields, employee IDs, notes, and emails out of AI packets.
const SOURCE_FIELDS = [
  'Subject',
  'Catalog',
  'Descr',
  'Class Nbr',
  'College',
  'Location',
  'Session',
  'Start Date',
  'End Date',
  'Facil ID',
  'Mon',
  'Tue',
  'Wed',
  'Thu',
  'Fri',
  'Sat',
  'Sun',
  'Time_Start',
  'Time_End',
  'Mode',
  'EmpName',
  'Tot Enrl',
  'Cap',
] as const;
const PATTERN_FIELDS = [
  'Mode',
  'EmpName',
  'Facil ID',
  'Session',
  'College',
  'Location',
  'Mon',
  'Tue',
  'Wed',
  'Thu',
  'Fri',
  'Sat',
  'Sun',
  'Time_Start',
  'Time_End',
] as const;
const DETAIL_LIMIT = 6;
const CITATION_LIMIT = 12;
const COURSE_LIMIT = 12;
const COURSE_CODE_LIST_LIMIT = 40;
const BUCKET_LIMIT = 16;
const TEXT_LIMIT = 180;
const VALUE_LIMIT = 12;

export type HistoryCitation = {
  id: string;
  label: string;
  sectionId: string;
  courseCode: string | null;
  term: string;
  year: number;
  crn: string;
  file: string;
  sheet: string;
  row: number;
  values: Record<string, HistoryValue>;
};

export type HistoryInstructorIdentity = {
  facultyId: string;
  profileName: string;
  sourceNames: string[];
};

export type HistoryInstructorResolution = {
  status: 'none' | 'matched' | 'ambiguous' | 'unknown' | 'links_unavailable';
  query: string;
  facultyId: string;
  profileName: string;
  sourceNames: string[];
  candidates: string[];
};

type FieldSummary = {
  totalSections: number;
  singleValueSections: number;
  multipleRecordedValueSections: number;
  conflictingSections: number;
  missingSections: number;
  counts: { value: string; sections: number }[];
  omittedValueBuckets: number;
};

export type HistoryEvidence = {
  version: 1;
  asOf: string;
  available: boolean;
  coverage: {
    sections: number;
    observations: number;
    workbooks: number;
    worksheets: number;
    unresolvedRows: number;
    terms: string[];
  };
  scope: {
    courseCodes: string[];
    crns: string[];
    terms: string[];
    years: number[];
    termYears: string[];
    groups: string[];
    instructorNames: string[];
    unsupportedInstructor: boolean;
    instructorResolution: HistoryInstructorResolution['status'];
    instructorQuery: string;
    instructorProfileName: string;
    instructorCandidates: string[];
    instructorScheduleQuestion: boolean;
    selectedCourseUsed: boolean;
    endedDatesOnly: boolean;
  };
  matches: {
    sections: number;
    observations: number;
    conflictedSections: number;
    sectionsWithMissingFacts: number;
    multipleMeetingSections: number;
    endedDateSections: number;
    ongoingOrFutureDateSections: number;
    unknownEndDateSections: number;
    courseCodes: string[];
    courseCodesShown: number;
    courseCodesOmitted: number;
  };
  modeSummary: FieldSummary;
  coursePatterns: {
    courseCode: string;
    sections: number;
    terms: string[];
    fields: Record<string, FieldSummary>;
  }[];
  details: {
    sectionId: string;
    courseCode: string | null;
    title: string | null;
    term: string;
    year: number;
    crn: string;
    sourceGroup: string;
    scheduleDateStatus: 'ended' | 'ongoing-or-future' | 'unknown';
    values: Record<string, HistoryValue[]>;
    issues: { field: string; severity: string }[];
    sourceRowCount: number;
    meetingRecordCount: number;
    meetings: Record<string, HistoryValue>[];
    citationIds: string[];
  }[];
  citations: HistoryCitation[];
  limits: {
    detailSectionsShown: number;
    detailSectionsOmitted: number;
    coursePatternsOmitted: number;
    citationRowsShown: number;
    citationRowsOmitted: number;
    textOrValueTruncation: boolean;
  };
  warnings: string[];
};

function unique<T>(values: T[]) {
  return [...new Set(values)];
}
function normalized(value: string) {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const NAME_STOP_WORDS = new Set([
  'have',
  'has',
  'had',
  'teach',
  'teaches',
  'taught',
  'history',
  'schedule',
  'classes',
  'class',
  'courses',
  'course',
  'in',
  'during',
  'for',
  'from',
  'on',
  'fall',
  'spring',
  'summer',
  'autumn',
]);

function cleanInstructorPhrase(value: string) {
  const words: string[] = [];
  for (const raw of value.trim().split(/\s+/)) {
    const key = normalized(raw);
    if (
      !key ||
      NAME_STOP_WORDS.has(key) ||
      /^20?\d{2}$/.test(key) ||
      words.length >= 5
    )
      break;
    words.push(raw.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}.'’_-]+$/gu, ''));
  }
  return words.filter(Boolean).join(' ');
}

function isNonPersonHistoryFilter(value: string) {
  const key = normalized(value);
  return (
    /\b[a-z]{2,8}\s*\d{3,5}[a-z]?\b/i.test(value) ||
    /\bcrn(?:[\s#:-]*\d{5})?\b|\b\d{5}\b/i.test(value) ||
    /^(?:all|imported|past|previous|prior|fall|spring|summer|autumn|professors?|instructors?)\b/.test(
      key,
    )
  );
}

function requestedInstructorPhrase(question: string) {
  const explicit = question.match(
    /\b(?:professor|prof\.?|instructor)\s+(.+)/i,
  )?.[1];
  if (explicit) return cleanInstructorPhrase(explicit);
  for (const expression of [
    /\b(?:what|which)\s+(?:classes|courses)\s+(?:does|did)\s+(.+?)\s+(?:have|teach|taught)\b/i,
    /\bwhat\s+did\s+(.+?)\s+teach\b/i,
    /\b([a-z][a-z.'’_-]*(?:\s+[a-z][a-z.'’_-]*){0,3})[’']s\s+(?:classes|courses|schedule)\b/i,
    /^\s*(.+?)\s+(?:fall|spring|summer|autumn)\s*(?:20)?\d{2}\s+schedule\b/i,
    /\bhistory\s+for\s+(.+?)(?=\s+(?:in|during)\s+(?:fall|spring|summer|autumn|20\d{2})|[?!,;]|$)/i,
    /\b(?:classes|courses|schedule)\s+(?:for|of)\s+(.+?)(?=\s+(?:in|during|for)\s+(?:fall|spring|summer|autumn|20\d{2})|[?!,;]|$)/i,
  ]) {
    const value = question.match(expression)?.[1];
    if (value && !isNonPersonHistoryFilter(value))
      return cleanInstructorPhrase(value);
  }
  return '';
}

function identityNameKeys(identity: HistoryInstructorIdentity) {
  const exact = new Set<string>();
  const first = new Set<string>();
  const surname = new Set<string>();
  const addNaturalName = (value: string) => {
    const key = normalized(value);
    const words = key.split(' ').filter(Boolean);
    if (!words.length) return;
    exact.add(key);
    if (words[0].length >= 2) first.add(words[0]);
    if (words.at(-1)!.length >= 2) surname.add(words.at(-1)!);
  };
  addNaturalName(identity.profileName);
  for (const sourceName of identity.sourceNames) {
    const [familyRaw, givenRaw = ''] = sourceName.split(',', 2);
    if (!givenRaw) {
      addNaturalName(sourceName);
      continue;
    }
    const family = normalized(familyRaw);
    const given = normalized(givenRaw);
    const givenWords = given.split(' ').filter(Boolean);
    if (family) {
      surname.add(family);
      const familyWords = family.split(' ');
      if (familyWords.at(-1)!.length >= 2) surname.add(familyWords.at(-1)!);
    }
    if (givenWords[0]?.length >= 2) first.add(givenWords[0]);
    for (const key of [
      normalized(sourceName),
      `${given} ${family}`.trim(),
      `${givenWords[0] ?? ''} ${family}`.trim(),
    ])
      if (key) exact.add(key);
  }
  return { exact, first, surname };
}

/** Resolve only against current profiles and persisted, verified source aliases. */
export function resolveHistoryInstructor(
  question: string,
  identities: HistoryInstructorIdentity[],
  linksAvailable = true,
): HistoryInstructorResolution {
  const query = requestedInstructorPhrase(question);
  const empty = (status: HistoryInstructorResolution['status']) => ({
    status,
    query,
    facultyId: '',
    profileName: '',
    sourceNames: [],
    candidates: [],
  });
  if (!query) return empty('none');
  if (!linksAvailable) return empty('links_unavailable');

  const key = normalized(query);
  const words = key.split(' ').filter(Boolean);
  const matches = identities.filter((identity) => {
    const keys = identityNameKeys(identity);
    if (words.length > 1) return keys.exact.has(key);
    return keys.exact.has(key) || keys.first.has(key) || keys.surname.has(key);
  });
  const distinct = [
    ...new Map(matches.map((identity) => [identity.facultyId, identity])).values(),
  ];
  if (distinct.length === 1) {
    const identity = distinct[0];
    return {
      status: 'matched',
      query,
      facultyId: identity.facultyId,
      profileName: identity.profileName,
      sourceNames: [...new Set(identity.sourceNames)],
      candidates: [],
    };
  }
  if (distinct.length > 1)
    return {
      ...empty('ambiguous'),
      candidates: distinct.map((identity) => identity.profileName).sort(compare),
    };
  return empty('unknown');
}

function compare(a: string, b: string) {
  return a < b ? -1 : a > b ? 1 : 0;
}
function safeText(value: string) {
  return value
    .replace(
      /[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,
      '[email omitted]',
    )
    .split('')
    .filter(
      (char) =>
        char.charCodeAt(0) >= 32 ||
        char === '\t' ||
        char === '\n' ||
        char === '\r',
    )
    .join('')
    .slice(0, TEXT_LIMIT);
}
function safeValue(value: HistoryValue): HistoryValue {
  return typeof value === 'string' ? safeText(value) : value;
}
function present(values: HistoryValue[] | undefined): HistoryValue[] {
  return unique(
    (values ?? []).filter((v) => v !== null && String(v).trim() !== ''),
  );
}
function sourceValues(values: Record<string, HistoryValue>) {
  return Object.fromEntries(
    SOURCE_FIELDS.filter((key) => Object.hasOwn(values, key)).map((key) => [
      key,
      safeValue(values[key]),
    ]),
  );
}
function sourceVariants(values: Record<string, HistoryValue[]>) {
  return Object.fromEntries(
    SOURCE_FIELDS.filter((key) => Object.hasOwn(values, key)).map((key) => [
      key,
      present(values[key]).slice(0, VALUE_LIMIT).map(safeValue),
    ]),
  );
}
function dateStatus(
  section: HistorySection,
  today: string,
): 'ended' | 'ongoing-or-future' | 'unknown' {
  const ends = present(section.values['End Date']).map(String);
  if (!ends.length || ends.some((date) => !/^\d{4}-\d{2}-\d{2}$/.test(date)))
    return 'unknown';
  return ends.every((date) => date < today) ? 'ended' : 'ongoing-or-future';
}
function stableId(value: string) {
  // FNV-1a 64-bit: stable provenance labels, not a security token.
  let hash = BigInt('14695981039346656037');
  for (const char of value)
    hash = BigInt.asUintN(
      64,
      (hash ^ BigInt(char.codePointAt(0)!)) * BigInt('1099511628211'),
    );
  return `H-${hash.toString(16)}`;
}

function courseMentions(question: string) {
  const reserved = new Set([
    'FALL',
    'YEAR',
    'TERM',
    'CRN',
    'FROM',
    'SINCE',
    'UNTIL',
    'CLASS',
    'SPRING',
    'FOR',
    'THE',
    'ALL',
    'SHOW',
    'WITH',
    'THOSE',
    'THESE',
    'THAT',
    'THIS',
    'AFTER',
    'THAN',
    'AND',
    'WERE',
    'WAS',
    'ONLY',
    'PAST',
    'YEARS',
    'TERMS',
  ]);
  return unique(
    [...question.matchAll(/\b([a-z]{3,5})[\s-]*(\d{4})\b/gi)]
      .filter((match) => !reserved.has(match[1].toUpperCase()))
      .map((match) => `${match[1].toUpperCase()} ${match[2]}`),
  );
}

export function isHistoryQuestion(question: string) {
  if (
    /\b(history|historical|past|previous|prior|ended|completed|taught|patterns?|usually|always|workbooks?|spreadsheets?|imports?|imported|sources?|CRN)\b/i.test(
      question,
    ) ||
    /\b(was|were)\b.{0,60}\b(scheduled|offered|held)\b/i.test(question)
  )
    return true;
  if (
    /\b(approved|approval|qualified|qualifications?|credential(?:s)?|current|assign|assignment|match|degree|plan|requirements?|prerequisites?)\b/i.test(
      question,
    )
  )
    return false;
  if (
    /\b(?:fall|spring|summer|autumn)\s*(?:20)?\d{2}\b/i.test(question) &&
    /\b(?:classes?|courses?|schedule|professor|instructor|teach(?:es)?)\b/i.test(
      question,
    )
  )
    return true;
  if (
    /\b(?:what|which)\s+(?:classes|courses)\s+(?:did|does)\b.{1,80}\b(?:teach|taught|have)\b/i.test(
      question,
    ) || /\bwhat\s+did\b.{1,80}\bteach\b/i.test(question)
  )
    return true;
  return courseMentions(question).length > 0 || /\b\d{5}\b/.test(question);
}

function questionScope(
  sections: HistorySection[],
  question: string,
  selectedCourse?: string,
  resolvedInstructor?: HistoryInstructorResolution,
): HistoryEvidence['scope'] {
  const courseCodes = courseMentions(question);
  const crns = unique([
    ...(question.match(/\b\d{5}\b/g) ?? []),
    ...[...question.matchAll(/\bcrn[\s#:-]*(\d{5})\b/gi)].map(
      (match) => match[1],
    ),
  ]);
  let selectedCourseUsed = false;
  if (
    !courseCodes.length &&
    !crns.length &&
    selectedCourse &&
    /\b(this|that|selected)\s+(course|class|section)\b/i.test(question)
  ) {
    const selected = courseMentions(selectedCourse);
    if (selected.length === 1) {
      courseCodes.push(selected[0]);
      selectedCourseUsed = true;
    }
  }
  const pairedTerms = [
    ...question.matchAll(
      /\b(fall|spring|summer|autumn)\s*(20\d{2}|\d{2})\b/gi,
    ),
  ].map((match) => ({
    term: match[1].toLowerCase(),
    year: Number(match[2].length === 2 ? `20${match[2]}` : match[2]),
  }));
  const termMatches = [
    ...question.matchAll(/\b(fall|spring|summer|autumn)\b/gi),
  ].map((match) => match[1].toLowerCase());
  const terms = unique(
    termMatches.map((term) =>
      term === 'autumn' ? 'Fall' : term[0].toUpperCase() + term.slice(1),
    ),
  );
  const years = unique([
    ...(question.match(/\b20\d{2}\b/g) ?? []).map(Number),
    ...pairedTerms.map((pair) => pair.year),
  ]);
  const termYears = unique(
    pairedTerms.map(({ term, year }) =>
      `${term === 'autumn' ? 'Fall' : term[0].toUpperCase() + term.slice(1)} ${year}`,
    ),
  );
  const groups: string[] = [];
  if (/\b(networking|cyber\s?security|network)\b/i.test(question))
    groups.push('Networking / Cybersecurity');
  const associate = /\b(a\.?a\.?s\.?|associate(?:s)?|associates)\b/i.test(
    question,
  );
  const bachelor = /\b(b\.?a\.?t\.?|bachelor(?:s)?|bachelors)\b/i.test(
    question,
  );
  if (associate) groups.push('AI Associate');
  if (bachelor) groups.push('AI Bachelor');
  if (
    /\b(ai|artificial intelligence|robotics)\b/i.test(question) &&
    !associate &&
    !bachelor
  )
    groups.push('AI Associate', 'AI Bachelor');

  const questionWords = ` ${normalized(question)} `;
  const allNames = unique(
    sections.flatMap((s) => present(s.values.EmpName).map(String)),
  );
  const rawInstructorNames = allNames.filter((name) => {
    const [last, first = ''] = name.split(',');
    const lastName = normalized(last);
    const firstName = normalized(first).split(' ')[0];
    if (questionWords.includes(` ${normalized(name)} `)) return true;
    if (firstName && questionWords.includes(` ${firstName} ${lastName} `))
      return true;
    // A surname alone is only usable when it identifies one exact source name.
    return (
      lastName.length >= 4 &&
      questionWords.includes(` ${lastName} `) &&
      allNames.filter((other) => normalized(other.split(',')[0]) === lastName)
        .length === 1
    );
  });
  const instructorResolution = resolvedInstructor?.status ?? 'none';
  const instructorNames =
    instructorResolution === 'matched'
      ? resolvedInstructor!.sourceNames.filter((name) => allNames.includes(name))
      : instructorResolution === 'none'
        ? rawInstructorNames
        : [];
  const namedRequest = question
    .match(/\b(?:professor|prof\.?|instructor)\s+([a-z][a-z'-]*)/i)?.[1]
    ?.toLowerCase();
  const genericWords = new Set([
    'who',
    'that',
    'which',
    'was',
    'is',
    'are',
    'were',
    'has',
    'had',
    'can',
    'could',
    'should',
    'would',
    'history',
    'patterns',
    'assignments',
    'availability',
    'qualifications',
    'records',
    'names',
    'name',
    'for',
    'in',
    'on',
    'of',
    'with',
    'and',
    'or',
    'to',
  ]);
  const unsupportedInstructor = resolvedInstructor
    ? ['ambiguous', 'unknown', 'links_unavailable'].includes(
        resolvedInstructor.status,
      ) ||
      (resolvedInstructor.status === 'matched' && !instructorNames.length)
    : instructorNames.length === 0 &&
      Boolean(namedRequest && !genericWords.has(namedRequest));
  const endedDatesOnly =
    !terms.length &&
    !years.length &&
    !crns.length &&
    /\b(past|previous|prior|ended|completed)\b/i.test(question);
  return {
    courseCodes,
    crns,
    terms,
    years,
    termYears,
    groups: unique(groups),
    instructorNames,
    unsupportedInstructor,
    instructorResolution,
    instructorQuery: resolvedInstructor?.query ?? '',
    instructorProfileName: resolvedInstructor?.profileName ?? '',
    instructorCandidates: resolvedInstructor?.candidates ?? [],
    instructorScheduleQuestion:
      instructorResolution !== 'none' &&
      /\b(classes?|courses?|schedule|teach|taught|have|has|had)\b/i.test(
        question,
      ),
    selectedCourseUsed,
    endedDatesOnly,
  };
}

function fieldSummary(sections: HistorySection[], field: string): FieldSummary {
  const buckets = new Map<string, number>();
  let missing = 0,
    conflicting = 0,
    multiple = 0,
    single = 0;
  for (const section of sections) {
    const values = present(section.values[field]);
    if (
      section.issues.some(
        (issue) => issue.field === field && issue.severity === 'conflict',
      )
    ) {
      conflicting++;
      continue;
    }
    if (!values.length) {
      missing++;
      continue;
    }
    if (values.length > 1) {
      multiple++;
      continue;
    }
    single++;
    const value = String(safeValue(values[0]));
    buckets.set(value, (buckets.get(value) ?? 0) + 1);
  }
  const counts = [...buckets]
    .map(([value, sections]) => ({ value, sections }))
    .sort((a, b) => b.sections - a.sections || compare(a.value, b.value));
  return {
    totalSections: sections.length,
    singleValueSections: single,
    multipleRecordedValueSections: multiple,
    conflictingSections: conflicting,
    missingSections: missing,
    counts: counts.slice(0, BUCKET_LIMIT),
    omittedValueBuckets: Math.max(0, counts.length - BUCKET_LIMIT),
  };
}

/** Caller must load sections from the authenticated department. This module performs no I/O. */
export function buildHistoryEvidence(
  sections: HistorySection[],
  manifest: HistoryManifest | null,
  question: string,
  selectedCourse?: string,
  today = new Date().toISOString().slice(0, 10),
  resolvedInstructor?: HistoryInstructorResolution,
): HistoryEvidence {
  const scope = questionScope(
    sections,
    question,
    selectedCourse,
    resolvedInstructor,
  );
  const matches = sections
    .filter(
      (s) =>
        !scope.unsupportedInstructor &&
        (!scope.courseCodes.length ||
          Boolean(s.courseCode && scope.courseCodes.includes(s.courseCode))) &&
        (!scope.crns.length || scope.crns.includes(s.crn)) &&
        (!scope.terms.length || scope.terms.includes(s.term)) &&
        (!scope.years.length || scope.years.includes(s.year)) &&
        (!scope.termYears.length ||
          scope.termYears.includes(`${s.term} ${s.year}`)) &&
        (!scope.groups.length || scope.groups.includes(s.group)) &&
        (!scope.instructorNames.length ||
          present(s.values.EmpName).some((name) =>
            scope.instructorNames.includes(String(name)),
          )) &&
        (!scope.endedDatesOnly || dateStatus(s, today) === 'ended'),
    )
    .sort((a, b) => compare(a.id, b.id));
  const courses = unique(
    matches
      .map((s) => s.courseCode)
      .filter((code): code is string => Boolean(code)),
  ).sort(compare);
  const citations: HistoryCitation[] = [];
  const detailSources = matches.slice(0, DETAIL_LIMIT);
  let textOrValueTruncation = false;
  const details = detailSources.map((section) => {
    const sortedSources = [...section.observations].sort(
      (a, b) =>
        compare(a.file, b.file) || compare(a.sheet, b.sheet) || a.row - b.row,
    );
    // Choose source rows that explain the most distinct variants, instead of
    // spending both citations on rollup copies or two equally incomplete rows.
    const chosenSources: typeof sortedSources = [];
    const seenFacts = new Set<string>();
    const tokens = (source: (typeof sortedSources)[number]) =>
      Object.entries(sourceValues(source.values))
        .filter(([, value]) => value !== null && String(value).trim() !== '')
        .map(([field, value]) => JSON.stringify([field, value]));
    while (
      chosenSources.length < 2 &&
      chosenSources.length < sortedSources.length
    ) {
      const next = sortedSources
        .filter((source) => !chosenSources.includes(source))
        .map((source) => ({
          source,
          addedFacts: tokens(source).filter((token) => !seenFacts.has(token))
            .length,
        }))
        .sort((a, b) => b.addedFacts - a.addedFacts)[0].source;
      chosenSources.push(next);
      tokens(next).forEach((token) => seenFacts.add(token));
    }
    const citationIds: string[] = [];
    for (const source of chosenSources) {
      if (citations.length >= CITATION_LIMIT) break;
      const id = stableId(
        JSON.stringify([section.id, source.file, source.sheet, source.row]),
      );
      const file = safeText(source.file),
        sheet = safeText(source.sheet);
      citationIds.push(id);
      citations.push({
        id,
        label: `${file} · ${sheet} · row ${source.row}`,
        sectionId: safeText(section.id),
        courseCode: section.courseCode ? safeText(section.courseCode) : null,
        term: section.term,
        year: section.year,
        crn: safeText(section.crn),
        file,
        sheet,
        row: source.row,
        values: sourceValues(source.values),
      });
    }
    const variants = sourceVariants(section.values);
    textOrValueTruncation ||= SOURCE_FIELDS.some(
      (key) =>
        (section.values[key]?.length ?? 0) > VALUE_LIMIT ||
        (section.values[key] ?? []).some(
          (v) => typeof v === 'string' && v.length > TEXT_LIMIT,
        ),
    );
    textOrValueTruncation ||= section.meetings.length > VALUE_LIMIT;
    return {
      sectionId: safeText(section.id),
      courseCode: section.courseCode ? safeText(section.courseCode) : null,
      title: section.title ? safeText(section.title) : null,
      term: section.term,
      year: section.year,
      crn: safeText(section.crn),
      sourceGroup: safeText(section.group),
      scheduleDateStatus: dateStatus(section, today),
      values: variants,
      issues: section.issues.map((issue) => ({
        field:
          SOURCE_FIELDS.includes(
            issue.field as (typeof SOURCE_FIELDS)[number],
          ) || issue.field === 'meetings'
            ? issue.field
            : 'Other source field',
        severity: issue.severity,
      })),
      sourceRowCount: section.observations.length,
      meetingRecordCount: section.meetings.length,
      meetings: section.meetings
        .slice(0, VALUE_LIMIT)
        .map((meeting) => sourceValues(meeting.values)),
      citationIds,
    };
  });
  const warnings = [
    'Counts refer to unique term/year/CRN sections; repeated source rows and multiple meeting records do not add classes.',
    'Workbook snapshots are not proof that a class was actually taught, nor current employment, workload, availability, or course qualification approval.',
    'Mode, session, campus, and facility values are raw source codes. The mode legend is unconfirmed; do not translate codes or claim online/in-person certainty.',
    'Source groups are source organization, not verified degree-plan ownership. Networking and Cybersecurity share one source group.',
    'Conflicting values remain unresolved. Multiple meeting records may be segments or revisions, not necessarily simultaneous meetings.',
    'Aggregate counts use every matching section. Detail rows and citations are bounded examples, not a complete listing; never infer always or future rules.',
    'Date status uses source end dates only, not confirmation of attendance, delivery, completion, or cancellation.',
    'Unkeyed rows are reported separately and excluded from section counts until reviewed.',
  ];
  if (!manifest)
    warnings.push(
      'No ready audited-history collection is available for this department.',
    );
  if (scope.unsupportedInstructor)
    warnings.push(
      scope.instructorResolution === 'ambiguous'
        ? `The instructor name is ambiguous across current profiles${scope.instructorCandidates.length ? `: ${scope.instructorCandidates.join(', ')}` : ''}. Ask with the full saved profile name; no instructor records were substituted.`
        : scope.instructorResolution === 'links_unavailable'
          ? 'The current history collection does not have matching fingerprint-verified faculty links. No instructor records were substituted.'
          : scope.instructorResolution === 'matched'
            ? 'The current profile was identified, but it has no verified source alias in this history collection. No instructor records were substituted.'
            : 'The explicitly named instructor could not be matched safely to a current profile and verified source alias. No other instructors were substituted.',
    );
  if (!matches.length && manifest)
    warnings.push(
      'No audited sections match every parsed filter; do not substitute unrelated courses, instructors, or terms.',
    );
  if (scope.selectedCourseUsed)
    warnings.push(
      'The question refers to the selected course; that course was used as an explicit filter.',
    );
  if (scope.endedDatesOnly)
    warnings.push(
      `The question asks for past/previous records without a specific term, year, or CRN. Matches and patterns include only sections whose recorded end dates are all before ${today}; this is not proof they were taught or completed.`,
    );
  return {
    version: 1,
    asOf: today,
    available: Boolean(manifest),
    coverage: {
      sections: sections.length,
      observations: sections.reduce(
        (total, s) => total + s.observations.length,
        0,
      ),
      workbooks: manifest?.workbooks.length ?? 0,
      worksheets:
        manifest?.workbooks.reduce(
          (total, book) => total + book.sheets.length,
          0,
        ) ?? 0,
      unresolvedRows: manifest?.unresolved.length ?? 0,
      terms: unique(sections.map((s) => `${s.term} ${s.year}`)).sort(compare),
    },
    scope: {
      ...scope,
      instructorNames: scope.instructorNames.map(safeText),
      instructorQuery: safeText(scope.instructorQuery),
      instructorProfileName: safeText(scope.instructorProfileName),
      instructorCandidates: scope.instructorCandidates.map(safeText),
    },
    matches: {
      sections: matches.length,
      observations: matches.reduce(
        (total, s) => total + s.observations.length,
        0,
      ),
      conflictedSections: matches.filter((s) =>
        s.issues.some((i) => i.severity === 'conflict'),
      ).length,
      sectionsWithMissingFacts: matches.filter((s) =>
        s.issues.some((i) => i.severity === 'missing'),
      ).length,
      multipleMeetingSections: matches.filter((s) => s.meetings.length > 1)
        .length,
      endedDateSections: matches.filter((s) => dateStatus(s, today) === 'ended')
        .length,
      ongoingOrFutureDateSections: matches.filter(
        (s) => dateStatus(s, today) === 'ongoing-or-future',
      ).length,
      unknownEndDateSections: matches.filter(
        (s) => dateStatus(s, today) === 'unknown',
      ).length,
      courseCodes: courses.slice(0, COURSE_CODE_LIST_LIMIT).map(safeText),
      courseCodesShown: Math.min(courses.length, COURSE_CODE_LIST_LIMIT),
      courseCodesOmitted: Math.max(0, courses.length - COURSE_CODE_LIST_LIMIT),
    },
    modeSummary: fieldSummary(matches, 'Mode'),
    coursePatterns: courses.slice(0, COURSE_LIMIT).map((courseCode) => {
      const rows = matches.filter((s) => s.courseCode === courseCode);
      return {
        courseCode: safeText(courseCode),
        sections: rows.length,
        terms: unique(rows.map((s) => `${s.term} ${s.year}`)).sort(compare),
        fields: Object.fromEntries(
          PATTERN_FIELDS.map((field) => [field, fieldSummary(rows, field)]),
        ),
      };
    }),
    details,
    citations,
    limits: {
      detailSectionsShown: details.length,
      detailSectionsOmitted: Math.max(0, matches.length - details.length),
      coursePatternsOmitted: Math.max(0, courses.length - COURSE_LIMIT),
      citationRowsShown: citations.length,
      citationRowsOmitted: Math.max(
        0,
        matches.reduce((total, s) => total + s.observations.length, 0) -
          citations.length,
      ),
      textOrValueTruncation,
    },
    warnings,
  };
}

/** Honest deterministic result when the live AI connection is unavailable. */
export function historyFallbackAnswer(evidence: HistoryEvidence) {
  if (!evidence.available)
    return 'No ready audited-history collection is available in this department. Import or review its sources in History & imports first. I cannot infer historical schedules from the current draft.';
  if (evidence.scope.instructorResolution === 'ambiguous')
    return `The instructor name “${evidence.scope.instructorQuery}” matches more than one current profile${evidence.scope.instructorCandidates.length ? `: ${evidence.scope.instructorCandidates.join(', ')}` : ''}. Ask with the full saved profile name. No schedule records were returned or substituted.`;
  if (evidence.scope.instructorResolution === 'unknown')
    return `No current professor profile safely matches “${evidence.scope.instructorQuery}.” Check the saved profile name. No schedule records were returned or substituted.`;
  if (evidence.scope.instructorResolution === 'links_unavailable')
    return 'The imported schedules are available, but their saved faculty links do not match the active collection and fingerprint. No professor schedule records were returned; review History & imports.';
  if (
    evidence.scope.instructorResolution === 'matched' &&
    !evidence.scope.instructorNames.length
  )
    return `${evidence.scope.instructorProfileName || 'That current profile'} has no verified source alias in the active imported schedule collection. No other professor’s records were substituted.`;
  if (!evidence.matches.sections)
    return evidence.scope.instructorResolution === 'matched'
      ? `No imported schedule sections match ${evidence.scope.instructorProfileName || evidence.scope.instructorQuery} and the requested term or course filters. The department has ${evidence.coverage.sections} imported sections overall. I have not substituted another professor or term.`
      : `No audited sections match this question’s course, CRN, term, program, or instructor filters. The department has ${evidence.coverage.sections} imported sections overall. Check the spelling and term in History & imports; I have not substituted other records.`;
  const lines: string[] = [];
  if (
    evidence.scope.instructorScheduleQuestion &&
    evidence.scope.instructorResolution === 'matched'
  ) {
    const codes = evidence.matches.courseCodes;
    const scopeLabel = evidence.scope.termYears.length
      ? evidence.scope.termYears.join(' and ')
      : evidence.scope.terms.length || evidence.scope.years.length
        ? [...evidence.scope.terms, ...evidence.scope.years.map(String)].join(
            ' ',
          )
        : 'the requested history scope';
    lines.push(
      `${evidence.scope.instructorProfileName} has ${evidence.matches.sections} matching unique section${evidence.matches.sections === 1 ? '' : 's'} in ${scopeLabel}. Course codes shown ${evidence.matches.courseCodesShown}/${evidence.matches.courseCodesShown + evidence.matches.courseCodesOmitted}: ${codes.join(', ') || 'course identity needs review'}${evidence.matches.courseCodesOmitted ? '; additional course codes were omitted by the safety limit' : ''}.`,
    );
  }
  if (evidence.matches.sections === 1 && evidence.details[0]) {
    const detail = evidence.details[0];
    const instructors =
      detail.values.EmpName?.map(String).join(' / ') || 'not recorded';
    lines.push(
      `CRN ${detail.crn} is one section with ${detail.meetingRecordCount} recorded meeting variant${detail.meetingRecordCount === 1 ? '' : 's'}.${detail.meetingRecordCount > 1 ? ' These are not separate classes. They may be meeting segments or revisions, not necessarily simultaneous meetings.' : ''}`,
    );
    lines.push(
      `${detail.courseCode ?? 'Course identity needs review'}, ${detail.term} ${detail.year}: source instructor name(s): ${instructors}.`,
    );
    if (
      detail.issues.some(
        (issue) => issue.field === 'EmpName' && issue.severity === 'conflict',
      )
    )
      lines.push(
        'The instructor names conflict; this is not evidence of co-teaching or a confirmed instructor assignment.',
      );
    if (detail.citationIds.length)
      lines.push(
        `Source references: ${detail.citationIds.map((id) => `[${id}]`).join(' ')}.`,
      );
  }
  lines.push(
    `Found ${evidence.matches.sections} matching unique section${evidence.matches.sections === 1 ? '' : 's'} in the department’s ${evidence.coverage.sections}-section audited history.`,
  );
  lines.push(
    `Sections with unresolved conflicts: ${evidence.matches.conflictedSections}. Sections with missing facts: ${evidence.matches.sectionsWithMissingFacts}.`,
  );
  if (evidence.modeSummary.counts.length)
    lines.push(
      `Recorded mode codes (unconfirmed meanings): ${evidence.modeSummary.counts.map((item) => `${item.value}: ${item.sections}`).join('; ')}. Counts exclude missing, conflicting, or multiple-valued mode records.`,
    );
  lines.push(
    `Source end dates as of ${evidence.asOf}: ${evidence.matches.endedDateSections} past; ${evidence.matches.ongoingOrFutureDateSections} current/future; ${evidence.matches.unknownEndDateSections} unknown. These dates do not prove classes were actually taught.`,
  );
  if (
    evidence.limits.detailSectionsOmitted ||
    evidence.limits.coursePatternsOmitted
  )
    lines.push(
      `Only ${evidence.limits.detailSectionsShown} section examples and ${evidence.coursePatterns.length} course summaries are included; the counts above use every match. Narrow by course, CRN, or term for more detail.`,
    );
  lines.push(
    'History does not establish current teaching qualifications, staffing rules, or an “always online/in-person” rule. Review the linked source rows in History & imports.',
  );
  return lines.join('\n\n');
}
