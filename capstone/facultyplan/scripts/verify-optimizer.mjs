// Actual optimizer against an independent exhaustive oracle and safety fixtures.
// No network, live database, credentials, or source-record mutations.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import ts from 'typescript';

const root = resolve(import.meta.dirname, '..');
const cache = new Map();
function compile(path) {
  if (cache.has(path)) return cache.get(path);
  const code = ts
    .transpileModule(readFileSync(path, 'utf8'), {
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.ES2022,
      },
    })
    .outputText.replace(
      /\bfrom\s+(['"])(\.[^'"]+)\1/g,
      (_, quote, name) =>
        `from ${JSON.stringify(compile(resolve(dirname(path), `${name}.ts`)))}`,
    );
  const url = `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`;
  cache.set(path, url);
  return url;
}
const {
  initialWorkspace,
  optimizeTerm,
  matchTerm,
  rankedCandidates,
  candidateReasons,
  draftCandidateReasons,
} = await import(compile(resolve(root, 'lib/planning-workspace.ts')));
assert.equal(
  typeof optimizeTerm,
  'function',
  'The real optimizer export must exist.',
);
const codes = (count) =>
  Array.from({ length: count }, (_, i) => `TEST ${1000 + i}`);
function profile(id, approvedCourses, extra = {}) {
  return {
    facultyId: id,
    fullName: id,
    email: `${id}@example.invalid`,
    employmentType: 'FT',
    maximumLevel: 'Bachelor',
    activeStatus: 'active',
    programs: ['Artificial Intelligence'],
    annualUsed: 0,
    approvedCourses,
    prohibitedCourses: [],
    notes: '',
    ...extra,
  };
}
function section(id, courseCode, extra = {}) {
  return {
    id,
    courseCode,
    number: id,
    enrollment: 20,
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
      origin: 'chair',
    },
    ...extra,
  };
}
function fixture(
  edges,
  { facultyCount = 4, cap = 1, minimum = 0, preferred = [] } = {},
) {
  const workspace = initialWorkspace();
  const courseCodes = codes(edges.length);
  workspace.courses = courseCodes.map((code) => ({
    code,
    title: code,
    credits: 3,
    program: 'Artificial Intelligence',
    level: 'Associate',
    planIds: [],
    status: 'included',
    notes: '',
  }));
  workspace.terms = [
    {
      id: 'test-fall',
      season: 'Fall',
      year: 2026,
      academicYear: '2026-2027',
      sections: courseCodes.map((code, i) =>
        section(`S${String(i + 1).padStart(3, '0')}`, code),
      ),
      reviewedAt: null,
      reviewedFingerprint: null,
    },
  ];
  workspace.availability = preferred.map((index) => ({
    facultyId: `F${index}`,
    termId: 'test-fall',
    status: 'available',
    blockedDays: '',
    startTime: '',
    endTime: '',
    preferredModality: 'Online Asynchronous',
    note: '',
  }));
  workspace.externalLoads = [];
  workspace.rules.confirmed = true;
  workspace.rules.ftMinimum = { Fall: minimum, Spring: 0, Summer: 0 };
  workspace.rules.ftMaximum = { Fall: cap, Spring: cap, Summer: cap };
  const faculty = Array.from({ length: facultyCount }, (_, f) =>
    profile(
      `F${f}`,
      courseCodes.filter((_, i) => edges[i].includes(f)),
    ),
  );
  return {
    workspace,
    faculty,
    term: workspace.terms[0],
    edges,
    cap,
    minimum,
    preferred,
  };
}
function oldGreedy(workspace, termId, faculty, options = {}) {
  const state = structuredClone(workspace);
  const term = state.terms.find((t) => t.id === termId);
  const open = term.sections
    .filter((s) => !s.locked && !s.facultyId)
    .map((s) => ({
      s,
      n: rankedCandidates(state, term, s, faculty, options).filter(
        (c) => !c.reasons.length,
      ).length,
    }))
    .sort((a, b) => a.n - b.n || a.s.id.localeCompare(b.s.id));
  for (const { s } of open) {
    const selected = rankedCandidates(state, term, s, faculty, options).find(
      (c) => !c.reasons.length,
    );
    s.facultyId = selected?.profile.facultyId ?? null;
    if (selected) s.assignmentBasis = selected.basis;
  }
  return state;
}
const assigned = (workspace, termId = 'test-fall') =>
  workspace.terms
    .find((t) => t.id === termId)
    .sections.filter((s) => s.facultyId).length;
const tuple = (o) => [
  o.filled,
  -o.minimumDeficit,
  -o.loadImbalance,
  o.preferenceScore,
];
function better(a, b) {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}
// This oracle does NOT call domain eligibility, ranking, load, or optimizer helpers.
// Candidate edges are fixture truth; it enumerates every assignment and computes
// the declared lexicographic objective independently.
function exhaustive({ edges, faculty, cap, minimum, preferred, term }) {
  const loads = Array(faculty.length).fill(0);
  const allocated = faculty.map(() => []);
  const overlaps = (left, right) => {
    const a = term.sections[left].placement;
    const b = term.sections[right].placement;
    return (
      a.modality !== 'Online Asynchronous' &&
      b.modality !== 'Online Asynchronous' &&
      a.days.split(/\s+/).some((day) => b.days.split(/\s+/).includes(day)) &&
      a.startTime < b.endTime &&
      b.startTime < a.endTime
    );
  };
  let best = [-1, -Infinity, -Infinity, -Infinity];
  function visit(i, filled, preference) {
    if (i === edges.length) {
      const value = [
        filled,
        -loads.reduce((n, l) => n + Math.max(0, minimum - l), 0),
        -loads.reduce((n, l) => n + l * l, 0),
        preference,
      ];
      if (better(value, best)) best = value;
      return;
    }
    visit(i + 1, filled, preference);
    for (const f of edges[i])
      if (loads[f] < cap && !allocated[f].some((other) => overlaps(i, other))) {
        loads[f]++;
        allocated[f].push(i);
        visit(
          i + 1,
          filled + 1,
          preference + 20 + (preferred.includes(f) ? 5 : 0),
        );
        loads[f]--;
        allocated[f].pop();
      }
  }
  visit(0, 0, 0);
  return best;
}
function verifyNewAssignments(before, result, faculty, options = {}) {
  const after = result.workspace;
  const term = after.terms.find((t) => t.id === 'test-fall');
  const prior = before.terms.find((t) => t.id === term.id);
  for (const s of term.sections) {
    const original = prior.sections.find((x) => x.id === s.id);
    if (original.facultyId || original.locked)
      assert.deepEqual(s, original, 'Fixed decision changed.');
    if (!s.facultyId || original.facultyId) continue;
    const p = faculty.find((p) => p.facultyId === s.facultyId);
    assert(p, 'Unknown professor assigned.');
    const reasons =
      options.mode === 'history'
        ? draftCandidateReasons(after, term, s, p, options.history)
        : candidateReasons(after, term, s, p);
    assert.deepEqual(
      reasons,
      [],
      `Unsafe new assignment ${s.id}/${p.facultyId}: ${reasons.join('; ')}`,
    );
  }
  assert(
    result.optimization.coverageUpperBound >= result.optimization.newlyAssigned,
  );
  assert(
    result.optimization.newlyAssigned >= result.optimization.greedyAssigned,
  );
}
let checks = 0;
function check(name, fn) {
  fn();
  checks++;
  console.log(`PASS: ${name}`);
}

const trap = () =>
  fixture([
    [0, 1],
    [0, 1],
    [2, 3],
    [0, 2],
  ]);
check(
  'A genuine greedy trap improves from three to all four assignments',
  () => {
    const f = trap();
    assert.equal(assigned(oldGreedy(f.workspace, f.term.id, f.faculty)), 3);
    const before = JSON.stringify(f.workspace);
    const result = optimizeTerm(f.workspace, f.term.id, f.faculty);
    assert.equal(assigned(result.workspace), 4);
    assert.equal(result.optimization.status, 'optimal');
    assert.equal(result.optimization.coverageProvenOptimal, true);
    assert.deepEqual(tuple(result.optimization.objective), exhaustive(f));
    assert.equal(JSON.stringify(f.workspace), before);
    verifyNewAssignments(f.workspace, result, f.faculty);
  },
);
check('Small graph objectives equal an independent exhaustive oracle', () => {
  let seed = 246813579;
  const random = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let sample = 0; sample < 36; sample++) {
    const facultyCount = 2 + (sample % 3);
    const edges = Array.from({ length: 3 + (sample % 4) }, () =>
      Array.from({ length: facultyCount }, (_, i) => i).filter(
        () => random() > 0.4,
      ),
    );
    const f = fixture(edges, {
      facultyCount,
      cap: 1 + (sample % 3),
      minimum: sample % 2,
      preferred: [sample % facultyCount],
    });
    const result = optimizeTerm(f.workspace, f.term.id, f.faculty, {
      search: { nodeLimit: 100000, workLimit: 10000000 },
    });
    assert.equal(
      result.optimization.status,
      'optimal',
      `Sample ${sample} did not finish.`,
    );
    assert.deepEqual(
      tuple(result.optimization.objective),
      exhaustive(f),
      `Oracle mismatch in sample ${sample}`,
    );
    verifyNewAssignments(f.workspace, result, f.faculty);
  }
});
check(
  'Meeting-constrained objectives match independent exhaustive enumeration',
  () => {
    for (let sample = 0; sample < 15; sample++) {
      const edges = Array.from({ length: 6 }, (_, i) =>
        [0, 1, 2].filter((f) => (i + f + sample) % 4 !== 0),
      );
      const f = fixture(edges, {
        facultyCount: 3,
        cap: 3,
        minimum: sample % 2,
      });
      const windows = [
        ['09:00', '10:00'],
        ['09:30', '10:30'],
        ['10:00', '11:00'],
        ['11:00', '12:00'],
      ];
      f.term.sections.forEach((s, i) => {
        const [startTime, endTime] = windows[(i + sample) % windows.length];
        s.placement = {
          ...s.placement,
          modality: 'Online Synchronous',
          days: i % 3 === 0 ? 'Tue' : 'Mon',
          startTime,
          endTime,
        };
      });
      const result = optimizeTerm(f.workspace, f.term.id, f.faculty);
      assert.equal(result.optimization.status, 'optimal');
      assert.deepEqual(
        tuple(result.optimization.objective),
        exhaustive(f),
        `Meeting oracle mismatch ${sample}`,
      );
      verifyNewAssignments(f.workspace, result, f.faculty);
    }
  },
);
check(
  'Bounded search retains the greedy incumbent without claiming unproven optimality',
  () => {
    for (const search of [
      { nodeLimit: 0 },
      { workLimit: 0 },
      { nodeLimit: 1, workLimit: 1 },
    ]) {
      const f = trap();
      const result = optimizeTerm(f.workspace, f.term.id, f.faculty, {
        search,
      });
      assert(assigned(result.workspace) >= 3);
      assert.equal(result.optimization.status, 'budget_limited');
      assert.equal(result.optimization.coverageProvenOptimal, false);
      verifyNewAssignments(f.workspace, result, f.faculty);
    }
  },
);
check(
  'Existing assignments and locked empty sections remain byte-equivalent',
  () => {
    const f = fixture(
      [
        [0, 1],
        [0, 1],
        [1, 2],
      ],
      { cap: 2 },
    );
    f.term.sections[0].facultyId = 'F0';
    f.term.sections[0].assignmentBasis = 'approved';
    f.term.sections[1].locked = true;
    f.term.reviewedAt = '2026-10-01T00:00:00Z';
    f.term.reviewedFingerprint = 'old';
    const before = JSON.stringify(f.workspace);
    const result = optimizeTerm(f.workspace, f.term.id, f.faculty);
    verifyNewAssignments(f.workspace, result, f.faculty);
    assert.equal(result.workspace.terms[0].reviewedAt, null);
    assert.equal(result.workspace.terms[0].reviewedFingerprint, null);
    assert.equal(JSON.stringify(f.workspace), before);
    assert.equal(result.optimization.newlyAssigned, 1);
  },
);
check('PT two-per-term and three-per-year limits include external load', () => {
  const f = fixture([[0], [0], [0], [0]], { facultyCount: 1 });
  f.faculty[0].employmentType = 'PT';
  let result = optimizeTerm(f.workspace, f.term.id, f.faculty);
  assert.equal(assigned(result.workspace), 2);
  f.workspace.terms.push({
    ...f.term,
    id: 'spring',
    season: 'Spring',
    year: 2027,
    sections: [],
  });
  f.workspace.externalLoads.push({
    facultyId: 'F0',
    termId: 'spring',
    count: 2,
    note: 'Synthetic',
  });
  result = optimizeTerm(f.workspace, f.term.id, f.faculty);
  assert.equal(assigned(result.workspace), 1);
  verifyNewAssignments(f.workspace, result, f.faculty);
  f.workspace.externalLoads[0].count = 3;
  assert.equal(
    assigned(optimizeTerm(f.workspace, f.term.id, f.faculty).workspace),
    0,
  );
});
check(
  'Schedule overlaps are blocked; back-to-back meetings remain possible',
  () => {
    const f = fixture([[0], [0], [0]], { facultyCount: 1, cap: 3 });
    const timings = [
      ['09:00', '10:00'],
      ['09:30', '10:30'],
      ['10:30', '11:00'],
    ];
    f.term.sections.forEach((s, i) => {
      s.placement = {
        ...s.placement,
        modality: 'Online Synchronous',
        days: 'Mon',
        startTime: timings[i][0],
        endTime: timings[i][1],
      };
    });
    const result = optimizeTerm(f.workspace, f.term.id, f.faculty);
    assert.equal(assigned(result.workspace), 2);
    const filled = result.workspace.terms[0].sections.filter(
      (s) => s.facultyId,
    );
    assert(
      filled.every((s, i) =>
        filled.every(
          (other, j) =>
            i === j ||
            s.placement.endTime <= other.placement.startTime ||
            other.placement.endTime <= s.placement.startTime,
        ),
      ),
    );
    verifyNewAssignments(f.workspace, result, f.faculty);
  },
);
check(
  'History mode cannot bypass inactive, prohibited, degree, program, or course restrictions',
  () => {
    const f = fixture([[0]], { facultyCount: 1 });
    f.faculty[0].approvedCourses = [];
    f.faculty[0].maximumLevel = 'Needs Review';
    const history = [
      {
        facultyId: 'F0',
        sections: [
          {
            sectionId: 'history-one',
            term: 'Fall',
            year: 2025,
            crn: '10001',
            courseCode: 'TEST 1000',
            title: 'Synthetic',
            instructorNames: ['Synthetic'],
            instructorConflict: false,
            currentOrFuture: false,
            sources: [{ file: 'Synthetic.xlsx', sheet: 'AI', row: 2 }],
          },
        ],
      },
    ];
    const options = { mode: 'history', history };
    const result = optimizeTerm(f.workspace, f.term.id, f.faculty, options);
    assert.equal(assigned(result.workspace), 1);
    assert.equal(
      result.workspace.terms[0].sections[0].assignmentBasis,
      'history',
    );
    assert.equal(
      assigned(
        optimizeTerm(f.workspace, f.term.id, f.faculty, { mode: 'approved' })
          .workspace,
      ),
      0,
    );
    verifyNewAssignments(f.workspace, result, f.faculty, options);
    for (const change of [
      (x) => {
        x.faculty[0].activeStatus = 'inactive';
      },
      (x) => {
        x.faculty[0].prohibitedCourses = ['TEST 1000'];
      },
      (x) => {
        x.faculty[0].programs = ['Networking'];
      },
      (x) => {
        x.workspace.courses[0].status = 'review';
      },
      (x) => {
        x.workspace.courses[0].level = 'Bachelor';
        x.faculty[0].maximumLevel = 'Associate';
      },
    ]) {
      const copy = structuredClone(f);
      change(copy);
      assert.equal(
        assigned(
          optimizeTerm(copy.workspace, copy.term.id, copy.faculty, options)
            .workspace,
        ),
        0,
      );
    }
  },
);
check(
  'Wrapper returns the optimizer workspace and repeated runs preserve saved assignments',
  () => {
    const f = trap();
    const result = optimizeTerm(f.workspace, f.term.id, f.faculty);
    assert.deepEqual(
      matchTerm(f.workspace, f.term.id, f.faculty),
      result.workspace,
    );
    const second = optimizeTerm(result.workspace, f.term.id, f.faculty);
    assert.equal(second.optimization.status, 'no_open_sections');
    assert.deepEqual(
      second.workspace.terms[0].sections,
      result.workspace.terms[0].sections,
    );
  },
);
check(
  'Dense 139-section / 65-faculty fixture remains bounded, safe, and no worse than greedy',
  () => {
    const edges = Array.from({ length: 139 }, () =>
      Array.from({ length: 65 }, (_, i) => i),
    );
    const f = fixture(edges, { facultyCount: 65, cap: 5 });
    const start = performance.now();
    const result = optimizeTerm(f.workspace, f.term.id, f.faculty);
    const elapsed = performance.now() - start;
    assert.equal(assigned(result.workspace), 139);
    assert(
      elapsed < 10000,
      `Dense fixture exceeded 10s: ${elapsed.toFixed(0)}ms`,
    );
    assert(
      result.optimization.nodesVisited <= result.optimization.nodeLimit + 1,
    );
    verifyNewAssignments(f.workspace, result, f.faculty);
    console.log(
      `  Dense fixture: ${elapsed.toFixed(0)}ms; ${result.optimization.status}; ${result.optimization.nodesVisited} search nodes.`,
    );
  },
);
console.log(
  `${checks} optimizer regression groups passed, including 51 independent exhaustive-oracle fixtures. Synthetic/in-memory only.`,
);
