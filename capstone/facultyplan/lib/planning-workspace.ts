import { ITAI_COURSES, DEGREE_PLAN_REQUIREMENTS } from './degree-plan-data';
import type {
  FacultyHistoryProfile,
  FacultyHistorySection,
} from './faculty-history';
import {
  type FacultyProfile,
  type FacultyProgram,
} from './faculty-profile-data';
import {
  dayTokens,
  findPlacementConflicts,
  placementNeedsReview,
  type SectionPlacement,
} from './planner-domain';

export type Season = 'Fall' | 'Spring' | 'Summer';
export type Plan = {
  id: string;
  name: string;
  program: FacultyProgram;
  level: 'Associate' | 'Bachelor';
};
export type Course = {
  code: string;
  title: string;
  credits: number;
  program: FacultyProgram;
  level: 'Associate' | 'Bachelor' | 'Needs Review';
  planIds: string[];
  status: 'included' | 'review' | 'excluded';
  notes: string;
};
export type Offering = {
  id: string;
  courseCode: string;
  number: string;
  enrollment: number;
  equipment: string;
  facultyId: string | null;
  /** A history suggestion is a draft, not a teaching-qualification approval. */
  assignmentBasis?: 'history' | 'approved';
  importSource?: {
    sourceRefs: { file: string; sheet: string; row: number }[];
    crn: string;
    originalInstructor: string;
    startDate: string;
    endDate: string;
    notes: string[];
  };
  locked: boolean;
  placement: SectionPlacement;
};
export type Term = {
  id: string;
  season: Season;
  year: number;
  academicYear: string;
  sections: Offering[];
  reviewedAt: string | null;
  reviewedFingerprint: string | null;
};
export type Room = {
  id: string;
  name: string;
  campus: string;
  capacity: number;
  equipment: string;
  active: boolean;
};
export type Availability = {
  facultyId: string;
  termId: string;
  status: 'available' | 'unavailable' | 'review';
  blockedDays: string;
  startTime: string;
  endTime: string;
  preferredModality: string;
  note: string;
};
export type ExternalLoad = {
  facultyId: string;
  termId: string;
  count: number;
  note: string;
};
export type Rules = {
  ptAnnualMax: number;
  ptTermMax: number;
  ftMinimum: Record<Season, number>;
  ftMaximum: Record<Season, number>;
  fttMinimum: Record<Season, number>;
  fttMaximum: Record<Season, number>;
  confirmed: boolean;
  note: string;
};
export type Workspace = {
  schemaVersion: 1;
  plans: Plan[];
  courses: Course[];
  terms: Term[];
  rooms: Room[];
  availability: Availability[];
  externalLoads: ExternalLoad[];
  rules: Rules;
};
export type PlanningIssue = {
  severity: 'error' | 'review';
  message: string;
  sectionId?: string;
  facultyId?: string;
};
export const SEASONS: Season[] = ['Fall', 'Spring', 'Summer'];
export const emptyPlacement = (): SectionPlacement => ({
  modality: 'Needs Review',
  campus: '',
  room: '',
  days: '',
  startTime: '',
  endTime: '',
  locked: false,
  origin: 'chair',
});
export function yearLabel(season: Season, year: number) {
  const start = season === 'Fall' ? year : year - 1;
  return `${start}-${start + 1}`;
}
export function termLabel(t: Term) {
  return `${t.season} ${t.year}`;
}

const calendarTermOrder: Record<Season, number> = {
  Spring: 0,
  Summer: 1,
  Fall: 2,
};

/** Build the first planning term after the latest term already in the workspace. */
export function createNextPlanningTerm(
  terms: readonly Pick<Term, 'season' | 'year'>[],
  termId: string,
): Term {
  if (!terms.length)
    throw new Error('Keep at least one term before adding another semester.');

  const used = new Set(terms.map((term) => `${term.season}/${term.year}`));
  let sequence = Math.max(
    ...terms.map((term) => term.year * 3 + calendarTermOrder[term.season]),
  );

  let season: Season;
  let year: number;
  do {
    sequence += 1;
    year = Math.floor(sequence / 3);
    season = (['Spring', 'Summer', 'Fall'] as const)[sequence % 3];
  } while (used.has(`${season}/${year}`));

  if (year > 2100)
    throw new Error('No later semester can be added after Fall 2100.');

  return {
    id: termId,
    season,
    year,
    academicYear: yearLabel(season, year),
    sections: [],
    reviewedAt: null,
    reviewedFingerprint: null,
  };
}

export function initialWorkspace(): Workspace {
  const plans: Plan[] = [
    {
      id: 'ai-aas-2025-26',
      name: 'Artificial Intelligence · A.A.S.',
      program: 'Artificial Intelligence',
      level: 'Associate',
    },
    {
      id: 'ai-bat-2025-26',
      name: 'AI & Robotics · B.A.T.',
      program: 'Artificial Intelligence',
      level: 'Bachelor',
    },
    {
      id: 'cyber-aas',
      name: 'Cybersecurity · Associate (sample)',
      program: 'Cybersecurity',
      level: 'Associate',
    },
    {
      id: 'network-aas',
      name: 'Networking · Associate (sample)',
      program: 'Networking',
      level: 'Associate',
    },
  ];
  const courses: Course[] = ITAI_COURSES.map((c) => ({
    ...c,
    program: 'Artificial Intelligence',
    status: 'included',
    notes: 'Archived 2025–26 catalog reference; chair verification pending.',
    planIds: [
      ...new Set(
        DEGREE_PLAN_REQUIREMENTS.filter((r) => r.courseCode === c.code).map(
          (r) => r.planId,
        ),
      ),
    ],
  }));
  for (const [code, title, program] of [
    ['ITSY 1342', 'Information Technology Security', 'Cybersecurity'],
    ['ITSY 2330', 'Intrusion Detection', 'Cybersecurity'],
    ['ITSY 2401', 'Firewalls and Network Security', 'Cybersecurity'],
    ['ITCC 1414', 'CCNA 1: Introduction to Networks', 'Networking'],
    [
      'ITCC 1444',
      'CCNA 2: Switching, Routing, and Wireless Essentials',
      'Networking',
    ],
    ['ITNW 2335', 'Network Troubleshooting and Support', 'Networking'],
  ])
    courses.push({
      code,
      title,
      program: program as FacultyProgram,
      credits:
        code.endsWith('1414') || code.endsWith('1444') || code.endsWith('2401')
          ? 4
          : 3,
      level: 'Associate',
      planIds: [program === 'Networking' ? 'network-aas' : 'cyber-aas'],
      status: 'included',
      notes:
        'Sample course; degree-plan membership requires chair verification.',
    });
  const codes = [
    'ITAI 1370',
    'ITAI 1371',
    'ITAI 2373',
    'ITAI 3371',
    'ITAI 3379',
    'ITAI 4372',
    'ITAI 4374',
    'ITSY 1342',
    'ITSY 2330',
    'ITSY 2401',
    'ITCC 1414',
    'ITCC 1444',
    'ITNW 2335',
  ];
  const sections: Offering[] = codes.map((courseCode, i) => ({
    id: `PLAN-S${String(i + 1).padStart(2, '0')}`,
    courseCode,
    number: '001',
    enrollment: 24,
    equipment: '',
    facultyId: null,
    locked: false,
    placement: {
      modality: 'Online Asynchronous',
      campus: 'Online',
      room: '',
      days: '',
      startTime: '',
      endTime: '',
      locked: false,
      origin: 'demo',
    },
  }));
  return {
    schemaVersion: 1,
    plans,
    courses,
    terms: [
      {
        id: 'fall-2026',
        season: 'Fall',
        year: 2026,
        academicYear: '2026-2027',
        sections,
        reviewedAt: null,
        reviewedFingerprint: null,
      },
      {
        id: 'spring-2027',
        season: 'Spring',
        year: 2027,
        academicYear: '2026-2027',
        sections: [],
        reviewedAt: null,
        reviewedFingerprint: null,
      },
      {
        id: 'summer-2027',
        season: 'Summer',
        year: 2027,
        academicYear: '2026-2027',
        sections: [],
        reviewedAt: null,
        reviewedFingerprint: null,
      },
    ],
    rooms: [
      {
        id: 'demo-lab-a',
        name: 'Demo Lab A',
        campus: 'Central',
        capacity: 30,
        equipment: 'computers',
        active: true,
      },
      {
        id: 'demo-lab-b',
        name: 'Demo Lab B',
        campus: 'Central',
        capacity: 24,
        equipment: 'computers, robotics',
        active: true,
      },
    ],
    availability: [],
    externalLoads: [],
    rules: {
      ptAnnualMax: 3,
      ptTermMax: 2,
      ftMinimum: { Fall: 3, Spring: 3, Summer: 1 },
      ftMaximum: { Fall: 5, Spring: 5, Summer: 2 },
      fttMinimum: { Fall: 0, Spring: 0, Summer: 0 },
      fttMaximum: { Fall: 4, Spring: 4, Summer: 2 },
      confirmed: false,
      note: 'PT limits confirmed by project owner. FT maximums and FTT rules are provisional. Academic years initially run Fall–Spring–Summer.',
    },
  };
}

// A department starts with an empty term and provisional rules to be reviewed.
export function emptyWorkspace(): Workspace {
  const baseline = initialWorkspace();
  const year = new Date().getUTCFullYear();
  return {
    ...baseline,
    courses: [],
    plans: [],
    rooms: [],
    availability: [],
    externalLoads: [],
    terms: [
      {
        id: crypto.randomUUID(),
        season: 'Fall',
        year,
        academicYear: `${year}-${year + 1}`,
        sections: [],
        reviewedAt: null,
        reviewedFingerprint: null,
      },
    ],
    rules: {
      ...baseline.rules,
      confirmed: false,
      note: 'Starting values only. Confirm every workload limit and the academic-year convention for your department before approving a schedule.',
    },
  };
}

export function facultyFingerprint(profiles: FacultyProfile[]) {
  return JSON.stringify(
    profiles
      .map((p) => [
        p.facultyId,
        p.employmentType,
        p.maximumLevel,
        p.activeStatus,
        [...p.programs].sort(),
        [...p.approvedCourses].sort(),
        [...(p.prohibitedCourses ?? [])].sort(),
      ])
      .sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
  );
}
export function reviewFingerprint(
  w: Workspace,
  term: Term,
  profiles: FacultyProfile[],
) {
  // Full relevant state invalidates review when another term changes annual usage.
  return JSON.stringify([
    w.rules,
    w.courses,
    w.rooms,
    w.availability,
    w.externalLoads,
    w.terms.map((t) => [t.id, t.season, t.year, t.academicYear, t.sections]),
    term.id,
    facultyFingerprint(profiles),
  ]);
}
export function termIsReviewed(
  w: Workspace,
  t: Term,
  profiles: FacultyProfile[],
) {
  return (
    !!t.reviewedAt &&
    t.reviewedFingerprint === reviewFingerprint(w, t, profiles)
  );
}
export function facultyLoad(
  w: Workspace,
  t: Term,
  facultyId: string,
  excludeId?: string,
) {
  const current = t.sections.filter(
    (s) => s.id !== excludeId && s.facultyId === facultyId,
  ).length;
  const elsewhere = w.terms
    .filter((x) => x.id !== t.id && x.academicYear === t.academicYear)
    .reduce(
      (n, x) => n + x.sections.filter((s) => s.facultyId === facultyId).length,
      0,
    );
  const yearTerms = new Set(
    w.terms.filter((x) => x.academicYear === t.academicYear).map((x) => x.id),
  );
  const externalCurrent = w.externalLoads
    .filter((x) => x.facultyId === facultyId && x.termId === t.id)
    .reduce((n, x) => n + x.count, 0);
  const external = w.externalLoads
    .filter((x) => x.facultyId === facultyId && yearTerms.has(x.termId))
    .reduce((n, x) => n + x.count, 0);
  return {
    current,
    elsewhere,
    external,
    externalCurrent,
    termTotal: current + externalCurrent,
    total: current + elsewhere + external,
  };
}
export function workloadBounds(w: Workspace, t: Term, p: FacultyProfile) {
  if (p.employmentType === 'PT') return { min: 0, max: w.rules.ptTermMax };
  if (p.employmentType === 'FT')
    return {
      min: w.rules.ftMinimum[t.season],
      max: w.rules.ftMaximum[t.season],
    };
  if (p.employmentType === 'FTT')
    return {
      min: w.rules.fttMinimum[t.season],
      max: w.rules.fttMaximum[t.season],
    };
  return { min: 0, max: 0 };
}
function placementConflict(a: Offering, b: Offering) {
  return findPlacementConflicts(
    [
      { id: a.id, code: a.courseCode, title: '' },
      { id: b.id, code: b.courseCode, title: '' },
    ],
    { [a.id]: a.placement, [b.id]: b.placement },
    { [a.id]: { facultyId: 'candidate' }, [b.id]: { facultyId: 'candidate' } },
  ).some((x) => x.kind === 'professor');
}
function dateRange(s: Offering): [string, string] | null {
  const start = s.importSource?.startDate ?? '',
    end = s.importSource?.endDate ?? '';
  const validDate = (date: string) =>
    /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    !Number.isNaN(Date.parse(date)) &&
    new Date(date).toISOString().slice(0, 10) === date;
  return validDate(start) && validDate(end) && start <= end
    ? [start, end]
    : null;
}

/** Imported calendar dates allow overlap checks across term labels and sessions. */
export function sectionsDatesOverlap(
  a: Offering,
  b: Offering,
  sameTerm: boolean,
) {
  const ad = dateRange(a),
    bd = dateRange(b);
  return ad && bd ? ad[0] <= bd[1] && bd[0] <= ad[1] : sameTerm;
}
function meetingReady(s: Offering) {
  const p = s.placement;
  return p.modality === 'Online Asynchronous'
    ? !p.days && !p.startTime && !p.endTime
    : dayTokens(p.days).size > 0 &&
        clock(p.startTime) &&
        clock(p.endTime) &&
        p.startTime < p.endTime;
}
export function candidateReasons(
  w: Workspace,
  t: Term,
  s: Offering,
  p: FacultyProfile,
): string[] {
  const c = w.courses.find((c) => c.code === s.courseCode);
  const reasons: string[] = [];
  if (!c || c.status !== 'included')
    reasons.push('Course is not approved for department scheduling.');
  if (c?.level === 'Needs Review')
    reasons.push('Course teaching level needs chair review.');
  if (p.activeStatus !== 'active')
    reasons.push('Faculty profile is inactive or needs review.');
  if (p.employmentType === 'Needs Review')
    reasons.push('Employment status needs review.');
  if (
    p.maximumLevel === 'Needs Review' ||
    (c?.level === 'Bachelor' && p.maximumLevel !== 'Bachelor')
  )
    reasons.push('Teaching-level authorization is missing.');
  if (c && !p.programs.includes(c.program))
    reasons.push('Program approval is missing.');
  if (!p.approvedCourses.includes(s.courseCode))
    reasons.push('Explicit course approval is missing.');
  if (p.prohibitedCourses?.includes(s.courseCode))
    reasons.push(
      'Teaching this course is prohibited or its approval was revoked.',
    );
  if (!meetingReady(s))
    reasons.push(
      'Meeting days/times need review before conflict-safe matching.',
    );
  const load = facultyLoad(w, t, p.facultyId, s.id);
  const bounds = workloadBounds(w, t, p);
  if (load.termTotal + 1 > bounds.max)
    reasons.push(`Term limit of ${bounds.max} would be exceeded.`);
  if (p.employmentType === 'PT' && load.total + 1 > w.rules.ptAnnualMax)
    reasons.push(
      `Academic-year limit of ${w.rules.ptAnnualMax} would be exceeded.`,
    );
  const a = w.availability.find(
    (a) => a.facultyId === p.facultyId && a.termId === t.id,
  );
  if (a?.status === 'unavailable')
    reasons.push('Professor is unavailable this term.');
  if (
    a?.blockedDays &&
    a.startTime &&
    a.endTime &&
    placementConflict(s, {
      ...s,
      id: 'blocked-window',
      placement: {
        ...s.placement,
        modality: 'Online Synchronous',
        days: a.blockedDays,
        startTime: a.startTime,
        endTime: a.endTime,
      },
    })
  )
    reasons.push('Meeting overlaps the professor’s unavailable time.');
  if (
    s.placement.modality !== 'Online Asynchronous' &&
    w.terms.some((otherTerm) =>
      otherTerm.sections.some(
        (other) =>
          other.id !== s.id &&
          other.facultyId === p.facultyId &&
          sectionsDatesOverlap(s, other, otherTerm.id === t.id) &&
          !meetingReady(other),
      ),
    )
  )
    reasons.push(
      'Professor has another section with unconfirmed meeting days/times.',
    );
  if (
    s.placement.modality !== 'Online Asynchronous' &&
    w.terms.some((otherTerm) =>
      otherTerm.sections.some(
        (other) =>
          other.id !== s.id &&
          other.facultyId === p.facultyId &&
          sectionsDatesOverlap(s, other, otherTerm.id === t.id) &&
          placementConflict(s, other),
      ),
    )
  )
    reasons.push('Professor has another section at this time.');
  return reasons;
}
export type MatchMode = 'approved' | 'history';
export type MatchOptions = {
  mode?: MatchMode;
  /** Opt in to reconsidering staffed, unlocked sections in the selected term. */
  reassignUnlocked?: boolean;
  /** Evidence must come from the department-scoped, verified identity-link receipt. */
  history?: FacultyHistoryProfile[];
  /** Internal/test search bounds. Never copy these from an untrusted request. */
  search?: { nodeLimit?: number; workLimit?: number };
};
export type MatchCandidate = {
  profile: FacultyProfile;
  reasons: string[];
  score: number;
  basis: 'history' | 'approved';
  evidence: FacultyHistorySection[];
};

export function sameCourseHistory(
  facultyId: string,
  courseCode: string,
  history: FacultyHistoryProfile[] = [],
): FacultyHistorySection[] {
  const seen = new Set<string>();
  return (
    history.find((p) => p.facultyId === facultyId)?.sections ?? []
  ).filter((s) => {
    const key = `${s.term}/${s.year}/${s.crn || s.sectionId}`;
    if (
      s.courseCode !== courseCode ||
      s.instructorConflict ||
      !s.sources.length ||
      seen.has(key)
    )
      return false;
    seen.add(key);
    return true;
  });
}

/** Only missing authorizations may become a clearly marked, evidence-backed draft. */
export function draftCandidateReasons(
  w: Workspace,
  t: Term,
  s: Offering,
  p: FacultyProfile,
  history: FacultyHistoryProfile[] = [],
): string[] {
  const reasons = candidateReasons(w, t, s, p);
  return historyDraftReasons(
    reasons,
    p,
    sameCourseHistory(p.facultyId, s.courseCode, history).length > 0,
  );
}

function historyDraftReasons(
  reasons: string[],
  p: FacultyProfile,
  hasEvidence: boolean,
) {
  if (!hasEvidence) return reasons;
  return reasons.filter(
    (reason) =>
      reason !== 'Explicit course approval is missing.' &&
      !(
        reason === 'Teaching-level authorization is missing.' &&
        p.maximumLevel === 'Needs Review'
      ),
  );
}

export function rankedCandidates(
  w: Workspace,
  t: Term,
  s: Offering,
  profiles: FacultyProfile[],
  options: MatchOptions = {},
): MatchCandidate[] {
  return profiles
    .map((p) => {
      const strictReasons = candidateReasons(w, t, s, p);
      const evidence = sameCourseHistory(
        p.facultyId,
        s.courseCode,
        options.history,
      );
      const reasons =
        options.mode === 'history'
          ? historyDraftReasons(strictReasons, p, evidence.length > 0)
          : strictReasons;
      const basis = strictReasons.length
        ? ('history' as const)
        : ('approved' as const);
      const load = facultyLoad(w, t, p.facultyId, s.id);
      const b = workloadBounds(w, t, p);
      const availability = w.availability.find(
        (a) => a.termId === t.id && a.facultyId === p.facultyId,
      );
      const score =
        80 +
        Math.max(0, b.min - load.termTotal) * 8 -
        load.termTotal * 6 +
        (availability?.preferredModality === s.placement.modality ? 5 : 0) +
        (options.mode === 'history' ? Math.min(evidence.length, 5) * 3 : 0) +
        (basis === 'approved' ? 20 : 0);
      return { profile: p, reasons, score, basis, evidence };
    })
    .sort(
      (a, b) =>
        a.reasons.length - b.reasons.length ||
        b.score - a.score ||
        a.profile.fullName.localeCompare(b.profile.fullName),
    );
}
export type MatchObjective = {
  filled: number;
  minimumDeficit: number;
  loadImbalance: number;
  preferenceScore: number;
};
export type MatchOptimization = {
  scope: 'selected_term';
  assignmentScope: 'open' | 'unlocked';
  status: 'optimal' | 'budget_limited' | 'no_open_sections';
  /** Original blank sections that received an instructor. */
  newlyAssigned: number;
  /** Original staffed sections assigned to someone else or left open. */
  reassignedCount: number;
  /** Filled sections among all variables included in this search. */
  optimizedAssignments: number;
  greedyAssigned: number;
  /** Coverage bound for the searched sections, excluding fixed assignments. */
  coverageUpperBound: number;
  coverageProvenOptimal: boolean;
  nodesVisited: number;
  nodeLimit: number;
  /** Deterministic search work; excludes eligibility preparation and baseline. */
  workUnits: number;
  workLimit: number;
  objective: MatchObjective;
};

/**
 * Bounded branch-and-bound over the selected term's open, unlocked sections,
 * or all unlocked sections when explicitly requested. Locks and other terms
 * remain fixed. Both the greedy result and any feasible original allocation
 * seed the incumbent, so a cutoff cannot worsen a feasible current schedule.
 * Full optimality refers only to the recorded constraints and lexicographic
 * objective: coverage, minimum-load deficits, squared loads, then preferences.
 * Equal objectives prefer fewer changed existing faculty assignments.
 * A node/work budget, not a wall clock, bounds the CPU-only search on Workers.
 */
export function optimizeTerm(
  workspace: Workspace,
  termId: string,
  profiles: FacultyProfile[],
  options: MatchOptions = {},
): { workspace: Workspace; optimization: MatchOptimization } {
  const w = structuredClone(workspace);
  const t = w.terms.find((t) => t.id === termId);
  const bounded = (value: number | undefined, maximum: number) =>
    typeof value === 'number' && Number.isFinite(value)
      ? Math.min(maximum, Math.max(0, Math.floor(value)))
      : maximum;
  const nodeLimit = bounded(options.search?.nodeLimit, 10_000);
  const workLimit = bounded(options.search?.workLimit, 750_000);
  const assignmentScope = options.reassignUnlocked ? 'unlocked' : 'open';
  const emptyObjective = {
    filled: 0,
    minimumDeficit: 0,
    loadImbalance: 0,
    preferenceScore: 0,
  };
  if (!t)
    return {
      workspace: w,
      optimization: {
        scope: 'selected_term',
        assignmentScope,
        status: 'no_open_sections',
        newlyAssigned: 0,
        reassignedCount: 0,
        optimizedAssignments: 0,
        greedyAssigned: 0,
        coverageUpperBound: 0,
        coverageProvenOptimal: true,
        nodesVisited: 0,
        nodeLimit,
        workUnits: 0,
        workLimit,
        objective: emptyObjective,
      },
    };
  const sections = t.sections.filter(
    (s) => !s.locked && (options.reassignUnlocked || !s.facultyId),
  );
  const original = sections.map((s) => ({
    facultyId: s.facultyId,
    assignmentBasis: s.assignmentBasis,
  }));
  // Remove only search variables from baseline constraints. Locked sections,
  // other terms, and external loads continue to constrain every candidate.
  for (const section of sections) {
    section.facultyId = null;
    delete section.assignmentBasis;
  }
  const facultyIndex = new Map(
    profiles.map((p, index) => [p.facultyId, index]),
  );
  const loads = profiles.map((p) => facultyLoad(w, t, p.facultyId));
  const bounds = profiles.map((p) => workloadBounds(w, t, p));
  const capacities = profiles.map((p, index) =>
    Math.max(
      0,
      Math.min(
        bounds[index].max - loads[index].termTotal,
        p.employmentType === 'PT'
          ? w.rules.ptAnnualMax - loads[index].total
          : Number.POSITIVE_INFINITY,
      ),
    ),
  );
  const minimums = profiles.map((p, index) =>
    p.activeStatus === 'active' &&
    !w.availability.some(
      (a) =>
        a.facultyId === p.facultyId &&
        a.termId === t.id &&
        a.status === 'unavailable',
    )
      ? bounds[index].min
      : 0,
  );
  type Edge = {
    faculty: number;
    basis: 'approved' | 'history';
    preference: number;
  };
  // Existing checks include fixed assignments, cross-term dates, outside loads,
  // unknown meetings, prohibited courses, and verified history restrictions.
  // Adding new feasible assignments can only remove, never introduce, an edge.
  const domains: Edge[][] = sections.map((section) =>
    rankedCandidates(w, t, section, profiles, options)
      .filter((candidate) => !candidate.reasons.length)
      .map((candidate) => {
        const index = facultyIndex.get(candidate.profile.facultyId)!;
        const preference =
          candidate.score -
          80 -
          Math.max(0, bounds[index].min - loads[index].termTotal) * 8 +
          loads[index].termTotal * 6;
        return { faculty: index, basis: candidate.basis, preference };
      }),
  );
  const counts = profiles.map(() => 0);
  const allocated: number[][] = profiles.map(() => []);
  const current: (Edge | null)[] = sections.map(() => null);
  const conflictCache = new Map<number, boolean>();
  const conflicts = (a: number, b: number) => {
    const key = Math.min(a, b) * sections.length + Math.max(a, b);
    if (!conflictCache.has(key)) {
      const left = sections[a],
        right = sections[b];
      conflictCache.set(
        key,
        sectionsDatesOverlap(left, right, true) &&
          placementConflict(left, right),
      );
    }
    return conflictCache.get(key)!;
  };
  const feasible = (section: number, edge: Edge) =>
    counts[edge.faculty] < capacities[edge.faculty] &&
    !allocated[edge.faculty].some((other) => conflicts(section, other));
  const assign = (section: number, edge: Edge) => {
    current[section] = edge;
    counts[edge.faculty]++;
    allocated[edge.faculty].push(section);
  };
  const undo = (section: number, edge: Edge) => {
    allocated[edge.faculty].pop();
    counts[edge.faculty]--;
    current[section] = null;
  };
  const score = (filled: number, preferenceScore: number): MatchObjective => ({
    filled,
    minimumDeficit: profiles.reduce(
      (sum, _p, i) =>
        sum + Math.max(0, minimums[i] - loads[i].termTotal - counts[i]),
      0,
    ),
    loadImbalance: profiles.reduce(
      (sum, p, i) =>
        sum +
        (p.activeStatus === 'active'
          ? (loads[i].termTotal + counts[i]) ** 2
          : 0),
      0,
    ),
    preferenceScore,
  });
  const changedCount = (allocation: (Edge | null)[]) =>
    allocation.reduce(
      (sum, edge, i) =>
        sum +
        (original[i].facultyId &&
        original[i].facultyId !==
          (edge ? profiles[edge.faculty].facultyId : null)
          ? 1
          : 0),
      0,
    );
  const better = (
    a: MatchObjective,
    b: MatchObjective,
    aChanges: number,
    bChanges: number,
  ) => {
    if (a.filled !== b.filled) return a.filled > b.filled;
    if (a.minimumDeficit !== b.minimumDeficit)
      return a.minimumDeficit < b.minimumDeficit;
    if (a.loadImbalance !== b.loadImbalance)
      return a.loadImbalance < b.loadImbalance;
    if (a.preferenceScore !== b.preferenceScore)
      return a.preferenceScore > b.preferenceScore;
    return aChanges < bChanges;
  };
  const orderedEdges = (edges: Edge[]) =>
    [...edges].sort((a, b) => {
      const rank = (edge: Edge) => {
        const i = edge.faculty,
          load = loads[i].termTotal + counts[i];
        return (
          Math.max(0, bounds[i].min - load) * 8 - load * 6 + edge.preference
        );
      };
      return (
        rank(b) - rank(a) ||
        profiles[a.faculty].fullName.localeCompare(
          profiles[b.faculty].fullName,
        ) ||
        a.faculty - b.faculty
      );
    });
  // Same initial constrained-first order and dynamic ranking as the old matcher.
  const greedyOrder = sections
    .map((_s, index) => index)
    .sort(
      (a, b) =>
        domains[a].length - domains[b].length ||
        sections[a].id.localeCompare(sections[b].id),
    );
  let greedyAssigned = 0,
    greedyPreference = 0;
  for (const index of greedyOrder) {
    const edge = orderedEdges(domains[index]).find((candidate) =>
      feasible(index, candidate),
    );
    if (!edge) continue;
    assign(index, edge);
    greedyAssigned++;
    greedyPreference += edge.preference;
  }
  let best = [...current];
  let bestObjective = score(greedyAssigned, greedyPreference);
  let bestChanges = changedCount(best);
  const resetAllocation = () => {
    counts.fill(0);
    allocated.forEach((list) => {
      list.length = 0;
    });
    current.fill(null);
  };
  resetAllocation();
  // A valid current schedule may already beat the greedy baseline. Keep it
  // available even when the caller supplies a zero search budget.
  if (options.reassignUnlocked) {
    let originalFeasible = true,
      originalFilled = 0,
      originalPreference = 0;
    for (let i = 0; i < original.length; i++) {
      if (!original[i].facultyId) continue;
      const edge = domains[i].find(
        (candidate) =>
          profiles[candidate.faculty].facultyId === original[i].facultyId,
      );
      if (!edge || !feasible(i, edge)) {
        originalFeasible = false;
        break;
      }
      assign(i, edge);
      originalFilled++;
      originalPreference += edge.preference;
    }
    const originalObjective = score(originalFilled, originalPreference);
    if (
      originalFeasible &&
      better(originalObjective, bestObjective, 0, bestChanges)
    ) {
      best = [...current];
      bestObjective = originalObjective;
      bestChanges = 0;
    }
    resetAllocation();
  }

  const searchable = greedyOrder.filter((index) => domains[index].length);
  const participatingFaculty = new Set(
    searchable.flatMap((index) => domains[index].map((edge) => edge.faculty)),
  );
  const rootUpperBound = Math.min(
    searchable.length,
    [...participatingFaculty].reduce(
      (sum, index) => sum + capacities[index],
      0,
    ),
  );
  let nodesVisited = 0,
    workUnits = 0,
    interrupted = false;
  const spend = (units = 1) => {
    if (workUnits + units > workLimit) {
      interrupted = true;
      return false;
    }
    workUnits += units;
    return true;
  };
  const search = (remaining: number[], filled: number, preference: number) => {
    if (interrupted) return;
    if (nodesVisited >= nodeLimit) {
      interrupted = true;
      return;
    }
    nodesVisited++;
    if (!spend(profiles.length + sections.length)) return;
    const objective = score(filled, preference);
    const changes = changedCount(current);
    if (better(objective, bestObjective, changes, bestChanges)) {
      bestObjective = objective;
      best = [...current];
      bestChanges = changes;
    }
    if (!remaining.length) return;
    let next = -1,
      nextEdges: Edge[] = [];
    const viableSections: number[] = [];
    const viableFaculty = new Set<number>();
    for (const index of remaining) {
      const candidates: Edge[] = [];
      for (const edge of domains[index]) {
        if (!spend(1 + allocated[edge.faculty].length)) return;
        if (feasible(index, edge)) {
          candidates.push(edge);
          viableFaculty.add(edge.faculty);
        }
      }
      if (!candidates.length) continue; // Adding assignments cannot restore this domain.
      viableSections.push(index);
      if (
        next < 0 ||
        candidates.length < nextEdges.length ||
        (candidates.length === nextEdges.length &&
          sections[index].id.localeCompare(sections[next].id) < 0)
      ) {
        next = index;
        nextEdges = candidates;
      }
    }
    if (next < 0) return;
    const freeCapacity = [...viableFaculty].reduce(
      (sum, i) => sum + capacities[i] - counts[i],
      0,
    );
    const upperBound = filled + Math.min(viableSections.length, freeCapacity);
    // Equal coverage may still improve balance/preferences: never prune it solely on count.
    if (upperBound < bestObjective.filled) return;
    const rest = viableSections.filter((index) => index !== next);
    for (const edge of orderedEdges(nextEdges)) {
      assign(next, edge);
      search(rest, filled + 1, preference + edge.preference);
      undo(next, edge);
      if (interrupted) return;
    }
    search(rest, filled, preference); // Leaving a class open can free scarce faculty elsewhere.
  };
  if (searchable.length) search(searchable, 0, 0);
  for (let i = 0; i < sections.length; i++) {
    const edge = best[i];
    if (!edge) continue;
    sections[i].facultyId = profiles[edge.faculty].facultyId;
    if (sections[i].facultyId === original[i].facultyId) {
      // Retain provenance exactly for an unchanged assignment; do not silently
      // turn a history draft (or legacy record) into a newly approved record.
      if (original[i].assignmentBasis !== undefined)
        sections[i].assignmentBasis = original[i].assignmentBasis;
    } else sections[i].assignmentBasis = edge.basis;
  }
  // Separate postcondition check against the canonical rules protects against
  // any future drift between search's incremental constraints and domain rules.
  for (let i = 0; i < sections.length; i++) {
    const edge = best[i];
    if (!edge || sections[i].facultyId === original[i].facultyId) continue;
    const reasons =
      edge.basis === 'history'
        ? draftCandidateReasons(
            w,
            t,
            sections[i],
            profiles[edge.faculty],
            options.history,
          )
        : candidateReasons(w, t, sections[i], profiles[edge.faculty]);
    if (reasons.length)
      throw new Error(
        'Optimizer result failed scheduling validation. No changes saved.',
      );
  }
  t.reviewedAt = null;
  t.reviewedFingerprint = null;
  return {
    workspace: w,
    optimization: {
      scope: 'selected_term',
      assignmentScope,
      status: !sections.length
        ? 'no_open_sections'
        : interrupted
          ? 'budget_limited'
          : 'optimal',
      newlyAssigned: best.filter((edge, i) => edge && !original[i].facultyId)
        .length,
      reassignedCount: bestChanges,
      optimizedAssignments: bestObjective.filled,
      greedyAssigned,
      coverageUpperBound: interrupted ? rootUpperBound : bestObjective.filled,
      coverageProvenOptimal:
        !interrupted || bestObjective.filled === rootUpperBound,
      nodesVisited,
      nodeLimit,
      workUnits,
      workLimit,
      objective: bestObjective,
    },
  };
}

/** Compatibility entry point for domain clients that only need the draft. */
export function matchTerm(
  workspace: Workspace,
  termId: string,
  profiles: FacultyProfile[],
  options: MatchOptions = {},
) {
  return optimizeTerm(workspace, termId, profiles, options).workspace;
}

export type MatchSummary = {
  optimization?: MatchOptimization;
  mode: MatchMode;
  newlyAssigned: number;
  historyDrafts: number;
  approvedAssignments: number;
  preservedAssignments: number;
  reassignedAssignments: number;
  clearedAssignments: number;
  unassigned: number;
  sections: {
    sectionId: string;
    courseCode: string;
    facultyId: string | null;
    basis: 'history' | 'approved' | null;
    reasons: string[];
    evidence: FacultyHistorySection[];
  }[];
};

export function summarizeMatch(
  before: Workspace,
  after: Workspace,
  termId: string,
  profiles: FacultyProfile[],
  options: MatchOptions = {},
): MatchSummary {
  const old = before.terms.find((t) => t.id === termId);
  const term = after.terms.find((t) => t.id === termId);
  const sections: MatchSummary['sections'] = (term?.sections ?? []).map((s) => {
    const profile = profiles.find((p) => p.facultyId === s.facultyId);
    const candidates =
      term && !s.facultyId
        ? rankedCandidates(
            after,
            term,
            s,
            profiles.filter((p) => p.activeStatus === 'active'),
            options,
          )
        : [];
    const counts = new Map<string, number>();
    for (const candidate of candidates)
      for (const reason of candidate.reasons)
        counts.set(reason, (counts.get(reason) ?? 0) + 1);
    const reasons =
      s.facultyId && profile && term
        ? s.assignmentBasis === 'history'
          ? draftCandidateReasons(after, term, s, profile, options.history)
          : candidateReasons(after, term, s, profile)
        : s.locked
          ? ['This unassigned section is locked. Unlock it before matching.']
          : [...counts]
              .sort((a, b) => b[1] - a[1])
              .slice(0, 4)
              .map(([reason, count]) => `${reason} (${count} faculty)`);
    if (!s.facultyId && !reasons.length)
      reasons.push(
        candidates.some((candidate) => !candidate.reasons.length)
          ? 'An eligible candidate remains. The bounded search may not have found every possible assignment.'
          : 'No active faculty candidates are available.',
      );
    return {
      sectionId: s.id,
      courseCode: s.courseCode,
      facultyId: s.facultyId,
      basis: s.facultyId ? (s.assignmentBasis ?? 'approved') : null,
      reasons,
      evidence: s.facultyId
        ? sameCourseHistory(s.facultyId, s.courseCode, options.history)
        : [],
    };
  });
  const newlyAssigned = sections.filter(
    (s) =>
      s.facultyId &&
      !old?.sections.find((x) => x.id === s.sectionId)?.facultyId,
  );
  return {
    mode: options.mode ?? 'approved',
    newlyAssigned: newlyAssigned.length,
    historyDrafts: newlyAssigned.filter((s) => s.basis === 'history').length,
    approvedAssignments: newlyAssigned.filter((s) => s.basis === 'approved')
      .length,
    preservedAssignments: sections.filter(
      (s) =>
        s.facultyId &&
        old?.sections.find((x) => x.id === s.sectionId)?.facultyId ===
          s.facultyId,
    ).length,
    reassignedAssignments: sections.filter((s) => {
      const originalFaculty = old?.sections.find(
        (x) => x.id === s.sectionId,
      )?.facultyId;
      return originalFaculty && s.facultyId && originalFaculty !== s.facultyId;
    }).length,
    clearedAssignments: sections.filter(
      (s) =>
        !s.facultyId &&
        old?.sections.find((x) => x.id === s.sectionId)?.facultyId,
    ).length,
    unassigned: sections.filter((s) => !s.facultyId).length,
    sections,
  };
}
const clock = (v: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
export function assessTerm(
  w: Workspace,
  t: Term,
  profiles: FacultyProfile[],
): PlanningIssue[] {
  const issues: PlanningIssue[] = [];
  if (!t.sections.length)
    issues.push({ severity: 'review', message: 'Add at least one section.' });
  if (!w.rules.confirmed)
    issues.push({
      severity: 'review',
      message:
        'Confirm workload rules and the academic-year convention in Settings.',
    });
  for (const s of t.sections) {
    const add = (message: string, severity: 'error' | 'review' = 'error') =>
      issues.push({
        severity,
        message: `${s.courseCode} · ${s.number}: ${message}`,
        sectionId: s.id,
      });
    const c = w.courses.find((c) => c.code === s.courseCode);
    if (!c || c.status !== 'included')
      add('Course is excluded or awaiting department ownership review.');
    if (!s.facultyId) add('Choose an eligible professor.', 'review');
    else {
      const p = profiles.find((p) => p.facultyId === s.facultyId);
      if (!p) add('Assigned professor no longer exists.');
      else {
        if (s.assignmentBasis === 'history')
          add(
            'History-supported draft: confirm teaching level and course approval before final chair review.',
            'review',
          );
        // The combined draft warning above covers missing authorizations once.
        // Known restrictions, prohibitions and genuine conflicts remain errors.
        candidateReasons(w, t, s, p).forEach((r) => {
          if (
            s.assignmentBasis === 'history' &&
            (r === 'Explicit course approval is missing.' ||
              (r === 'Teaching-level authorization is missing.' &&
                p.maximumLevel === 'Needs Review'))
          )
            return;
          add(r);
        });
        const a = w.availability.find(
          (a) => a.facultyId === p.facultyId && a.termId === t.id,
        );
        if (!a || a.status === 'review')
          add('Confirm faculty availability for this term.', 'review');
      }
    }
    const issue = placementNeedsReview(s.placement);
    if (issue) add(issue, 'review');
    const p = s.placement;
    if (
      p.modality !== 'Online Asynchronous' &&
      (!clock(p.startTime) || !clock(p.endTime))
    )
      add('Use valid start and end times.', 'review');
    if (
      p.modality === 'Online Asynchronous' &&
      (p.days || p.startTime || p.endTime)
    )
      add('Asynchronous sections cannot have meeting times.');
    if (p.modality.startsWith('Online') && (p.campus !== 'Online' || p.room))
      add('Online sections need campus Online and no classroom.');
    if (p.modality === 'In Person' || p.modality === 'Hybrid') {
      if (p.room.trim() && s.enrollment <= 0)
        add(
          'Confirm expected enrollment before chair review; 0 means unknown and cannot verify classroom capacity.',
          'review',
        );
      const room = w.rooms.find(
        (r) =>
          r.active &&
          r.name.trim().toLowerCase() === p.room.trim().toLowerCase() &&
          r.campus.trim().toLowerCase() === p.campus.trim().toLowerCase(),
      );
      if (!room)
        add('Select an active room from the room directory.', 'review');
      else {
        if (s.enrollment > room.capacity)
          add(
            `Enrollment ${s.enrollment} exceeds room capacity ${room.capacity}.`,
          );
        if (
          s.equipment &&
          !s.equipment.split(',').every((x) =>
            room.equipment
              .toLowerCase()
              .split(',')
              .map((x) => x.trim())
              .includes(x.trim().toLowerCase()),
          )
        )
          add('Classroom lacks required equipment.');
      }
    }
  }
  const conflicts = findPlacementConflicts(
    t.sections.map((s) => ({
      id: s.id,
      code: `${s.courseCode} ${s.number}`,
      title: '',
    })),
    Object.fromEntries(t.sections.map((s) => [s.id, s.placement])),
    Object.fromEntries(
      t.sections.map((s) => [s.id, { facultyId: s.facultyId }]),
    ),
  );
  for (const c of conflicts) {
    const left = t.sections.find((s) => s.id === c.sectionId);
    const right = t.sections.find((s) => s.id === c.otherSectionId);
    if (left && right && !sectionsDatesOverlap(left, right, true)) continue;
    issues.push({
      severity: 'error',
      sectionId: c.sectionId,
      message: `${c.kind === 'room' ? 'Classroom' : 'Professor'} conflict: ${c.message}`,
    });
  }
  for (const p of profiles) {
    const b = workloadBounds(w, t, p);
    const l = facultyLoad(w, t, p.facultyId);
    // Assigned sections already report capacity errors through candidateReasons.
    // Outside-only work still counts, even when no local section can surface it.
    if (!l.current) {
      if (p.employmentType === 'Needs Review' && l.termTotal > 0)
        issues.push({
          severity: 'review',
          facultyId: p.facultyId,
          message: `${p.fullName}: confirm employment status to check ${l.termTotal} outside-work sections against the term limit.`,
        });
      else if (p.employmentType !== 'Needs Review' && l.termTotal > b.max)
        issues.push({
          severity: 'error',
          facultyId: p.facultyId,
          message: `${p.fullName}: ${l.termTotal} sections including outside work exceed the term limit of ${b.max}.`,
        });
      if (p.employmentType === 'PT' && l.total > w.rules.ptAnnualMax)
        issues.push({
          severity: 'error',
          facultyId: p.facultyId,
          message: `${p.fullName}: ${l.total} sections including outside work exceed the academic-year limit of ${w.rules.ptAnnualMax}.`,
        });
    }
    const a = w.availability.find(
      (a) => a.termId === t.id && a.facultyId === p.facultyId,
    );
    if (
      p.activeStatus === 'active' &&
      l.termTotal < b.min &&
      a?.status !== 'unavailable'
    )
      issues.push({
        severity: 'review',
        facultyId: p.facultyId,
        message: `${p.fullName}: ${l.termTotal} sections including outside work; ${b.min} required. Adjust the plan or document term leave in Availability.`,
      });
  }
  return issues;
}

// Reject malformed backup/client state instead of silently dropping information.
export function validateWorkspace(value: unknown): Workspace {
  const fail = (m: string): never => {
    throw new Error(m);
  };
  const obj = (v: unknown): Record<string, unknown> =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? (v as Record<string, unknown>)
      : fail('Expected a record.');
  const str = (v: unknown, max = 500, blank = false): string =>
    typeof v === 'string' && v.length <= max && (blank || !!v.trim())
      ? v
      : fail('Missing or oversized text field.');
  const num = (v: unknown, max = 10000): number =>
    typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max
      ? v
      : fail('Invalid number.');
  const bool = (v: unknown): boolean =>
    typeof v === 'boolean' ? v : fail('Expected true or false.');
  const list = (v: unknown, max = 1000): unknown[] =>
    Array.isArray(v) && v.length <= max
      ? v
      : fail('Invalid or oversized list.');
  const pick = <T extends string>(v: unknown, options: readonly T[]): T =>
    options.includes(v as T) ? (v as T) : fail('Unknown choice.');
  const unique = (values: string[], label: string) => {
    if (new Set(values).size !== values.length) fail(`Duplicate ${label}.`);
  };
  const root = obj(value);
  if (root.schemaVersion !== 1) fail('Unsupported backup version.');
  const plans = list(root.plans, 40).map((v) => {
    const x = obj(v);
    return {
      id: str(x.id, 80),
      name: str(x.name, 160),
      program: str(x.program, 120),
      level: pick(x.level, ['Associate', 'Bachelor'] as const),
    };
  });
  unique(
    plans.map((x) => x.id),
    'plan IDs',
  );
  const courses = list(root.courses, 600).map((v) => {
    const x = obj(v);
    const code = str(x.code, 30);
    if (!/^[A-Z]{2,8} \d{3,5}[A-Z]?$/.test(code))
      fail('Course codes must look like ITAI 1370.');
    const planIds = list(x.planIds, 40).map((v) => str(v, 80));
    if (planIds.some((id) => !plans.some((p) => p.id === id)))
      fail('Unknown degree plan.');
    unique(planIds, 'course plan memberships');
    const level = pick(x.level, [
      'Associate',
      'Bachelor',
      'Needs Review',
    ] as const);
    const status = pick(x.status, ['included', 'review', 'excluded'] as const);
    if (status === 'included' && level === 'Needs Review')
      fail(
        'Confirm the course teaching level before including it for scheduling.',
      );
    return {
      code,
      title: str(x.title, 200),
      program: str(x.program, 120),
      level,
      credits: num(x.credits, 20),
      planIds,
      status,
      notes: str(x.notes, 2000, true),
    };
  });
  unique(
    courses.map((x) => x.code),
    'course codes',
  );
  const terms: Term[] = list(root.terms, 30).map((v) => {
    const x = obj(v);
    const year = num(x.year, 2100);
    if (year < 2020) fail('Term year must be 2020–2100.');
    const academicYear = str(x.academicYear, 9);
    if (
      !/^20\d\d-20\d\d$/.test(academicYear) ||
      Number(academicYear.slice(5)) !== Number(academicYear.slice(0, 4)) + 1
    )
      fail('Use a consecutive academic year such as 2026-2027.');
    const sections: Offering[] = list(x.sections, 500).map((v) => {
      const s = obj(v);
      const p = obj(s.placement);
      const source = s.importSource === undefined ? null : obj(s.importSource);
      const courseCode = str(s.courseCode, 30);
      if (!courses.some((c) => c.code === courseCode))
        fail('Unknown course reference.');
      return {
        id: str(s.id, 80),
        courseCode,
        number: str(s.number, 20),
        enrollment: num(s.enrollment, 1000),
        equipment: str(s.equipment, 300, true),
        facultyId: s.facultyId === null ? null : str(s.facultyId, 80),
        ...(s.assignmentBasis === undefined
          ? {}
          : {
              assignmentBasis: pick(s.assignmentBasis, [
                'history',
                'approved',
              ] as const),
            }),
        ...(source
          ? {
              importSource: {
                sourceRefs: list(source.sourceRefs, 30).map((value) => {
                  const ref = obj(value);
                  return {
                    file: str(ref.file, 200),
                    sheet: str(ref.sheet, 120),
                    row: num(ref.row, 1_000_000),
                  };
                }),
                crn: str(source.crn, 30, true),
                originalInstructor: str(source.originalInstructor, 200, true),
                startDate: str(source.startDate, 30, true),
                endDate: str(source.endDate, 30, true),
                notes: list(source.notes, 30).map((note) => str(note, 500)),
              },
            }
          : {}),
        locked: bool(s.locked),
        placement: {
          modality: pick(p.modality, [
            'Needs Review',
            'In Person',
            'Online Synchronous',
            'Online Asynchronous',
            'Hybrid',
          ] as const),
          campus: str(p.campus, 120, true),
          room: str(p.room, 80, true),
          days: str(p.days, 80, true),
          startTime: str(p.startTime, 8, true),
          endTime: str(p.endTime, 8, true),
          locked: bool(p.locked),
          origin: pick(p.origin, ['demo', 'chair', 'history'] as const),
        },
      };
    });
    unique(
      sections.map((s) =>
        s.importSource?.crn.trim()
          ? `CRN:${s.importSource.crn.trim()}`
          : `SECTION:${s.courseCode}/${s.number}`,
      ),
      'CRNs or course section numbers in a term',
    );
    return {
      id: str(x.id, 80),
      season: pick(x.season, SEASONS),
      year,
      academicYear,
      sections,
      reviewedAt: x.reviewedAt === null ? null : str(x.reviewedAt, 60),
      reviewedFingerprint:
        x.reviewedFingerprint === null
          ? null
          : str(x.reviewedFingerprint, 1800000),
    };
  });
  if (!terms.length) fail('Keep at least one term in the workspace.');
  unique(
    terms.map((t) => t.id),
    'term IDs',
  );
  unique(
    terms.map((t) => `${t.season}/${t.year}`),
    'terms',
  );
  unique(
    terms.flatMap((t) => t.sections.map((s) => s.id)),
    'section IDs',
  );
  const rooms = list(root.rooms, 200).map((v) => {
    const x = obj(v);
    return {
      id: str(x.id, 80),
      name: str(x.name, 80),
      campus: str(x.campus, 120),
      capacity: num(x.capacity, 1000),
      equipment: str(x.equipment, 300, true),
      active: bool(x.active),
    };
  });
  unique(
    rooms.map((r) => r.id),
    'room IDs',
  );
  unique(
    rooms.map(
      (r) => `${r.campus.trim().toLowerCase()}/${r.name.trim().toLowerCase()}`,
    ),
    'room names',
  );
  const availability = list(root.availability, 3000).map((v) => {
    const x = obj(v);
    const termId = str(x.termId, 80);
    if (!terms.some((t) => t.id === termId)) fail('Unknown availability term.');
    const startTime = str(x.startTime, 8, true),
      endTime = str(x.endTime, 8, true),
      blockedDays = str(x.blockedDays, 80, true);
    if (
      (startTime || endTime || blockedDays) &&
      (!clock(startTime) ||
        !clock(endTime) ||
        startTime >= endTime ||
        dayTokens(blockedDays).size === 0)
    )
      fail(
        'Unavailable time requires recognized days (for example Mon/Wed) and a valid start/end pair.',
      );
    return {
      facultyId: str(x.facultyId, 80),
      termId,
      status: pick(x.status, ['available', 'unavailable', 'review'] as const),
      blockedDays,
      startTime,
      endTime,
      preferredModality: str(x.preferredModality, 40, true),
      note: str(x.note, 1000, true),
    };
  });
  unique(
    availability.map((a) => `${a.termId}/${a.facultyId}`),
    'availability records',
  );
  const externalLoads = list(root.externalLoads, 1000).map((v) => {
    const x = obj(v);
    const termId = str(x.termId, 80);
    if (!terms.some((t) => t.id === termId)) fail('Unknown outside-work term.');
    return {
      facultyId: str(x.facultyId, 80),
      termId,
      count: num(x.count, 100),
      note: str(x.note, 1000, true),
    };
  });
  unique(
    externalLoads.map((a) => `${a.termId}/${a.facultyId}`),
    'external load records',
  );
  const r = obj(root.rules);
  const counts = (v: unknown) => {
    const x = obj(v);
    return {
      Fall: num(x.Fall, 20),
      Spring: num(x.Spring, 20),
      Summer: num(x.Summer, 20),
    };
  };
  const rules: Rules = {
    ptAnnualMax: num(r.ptAnnualMax, 3),
    ptTermMax: num(r.ptTermMax, 2),
    ftMinimum: counts(r.ftMinimum),
    ftMaximum: counts(r.ftMaximum),
    fttMinimum: counts(r.fttMinimum),
    fttMaximum: counts(r.fttMaximum),
    confirmed: bool(r.confirmed),
    note: str(r.note, 2000, true),
  };
  if (rules.ptAnnualMax !== 3 || rules.ptTermMax !== 2)
    fail(
      'Confirmed PT policy requires three per academic year and two per term.',
    );
  for (const season of SEASONS)
    if (
      rules.ftMinimum[season] > rules.ftMaximum[season] ||
      rules.fttMinimum[season] > rules.fttMaximum[season]
    )
      fail('Workload minimum cannot exceed maximum.');
  return {
    schemaVersion: 1,
    plans,
    courses,
    terms,
    rooms,
    availability,
    externalLoads,
    rules,
  };
}

export function csvForTerm(w: Workspace, t: Term, profiles: FacultyProfile[]) {
  const cell = (v: string | number | boolean | null | undefined) => {
    let s = String(v ?? '');
    if (/^[=+@\-\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replaceAll('"', '""') + '"';
  };
  const rows: Array<Array<string | number | boolean | null | undefined>> = [
    [
      'Term',
      'Academic year',
      'Course',
      'Title',
      'Section',
      'Professor',
      'Assignment basis',
      'Faculty ID',
      'Employment',
      'Delivery',
      'Campus',
      'Room',
      'Days',
      'Start',
      'End',
      'Enrollment',
      'Assignment locked',
      'Review status',
    ],
  ];
  for (const s of t.sections) {
    const c = w.courses.find((c) => c.code === s.courseCode),
      p = profiles.find((p) => p.facultyId === s.facultyId);
    rows.push([
      termLabel(t),
      t.academicYear,
      s.courseCode,
      c?.title,
      s.number,
      p?.fullName,
      s.facultyId
        ? s.assignmentBasis === 'history'
          ? 'History-supported draft — not approved'
          : 'Approved qualifications'
        : 'Unassigned',
      s.facultyId,
      p?.employmentType,
      s.placement.modality,
      s.placement.campus,
      s.placement.room,
      s.placement.days,
      s.placement.startTime,
      s.placement.endTime,
      s.enrollment,
      s.locked ? 'Yes' : 'No',
      termIsReviewed(w, t, profiles) ? 'Chair reviewed' : 'Draft',
    ]);
  }
  return rows.map((r) => r.map(cell).join(',')).join('\r\n');
}
