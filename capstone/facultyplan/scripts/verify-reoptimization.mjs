// Real domain + real API route, synthetic in-memory state; never touches a
// database, provider, credential, browser, or deployed application.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { webcrypto } from 'node:crypto';
import vm from 'node:vm';
import ts from 'typescript';

const root = resolve(import.meta.dirname, '..');
function modules(stubs = {}) {
  const cache = new Map();
  const context = vm.createContext({
    Request,
    Response,
    Headers,
    URL,
    structuredClone,
    crypto: webcrypto,
    TextEncoder,
    TextDecoder,
    Date,
  });
  function load(path) {
    if (cache.has(path)) return cache.get(path).exports;
    const mod = { exports: {} };
    cache.set(path, mod);
    const code = ts.transpileModule(readFileSync(path, 'utf8'), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText;
    const require = (name) => {
      const alias = name.startsWith('.')
        ? `@/${resolve(dirname(path), name).slice(root.length + 1)}`
        : name;
      if (stubs[alias]) return stubs[alias];
      assert(alias.startsWith('@/'), `Unexpected dependency ${alias}`);
      return load(resolve(root, `${alias.slice(2)}.ts`));
    };
    vm.runInContext(`(function(require,module,exports){${code}\n})`, context)(
      require,
      mod,
      mod.exports,
    );
    return mod.exports;
  }
  return load;
}
const domain = modules()(resolve(root, 'lib/planning-workspace.ts'));
const { initialWorkspace, optimizeTerm, summarizeMatch } = domain;
const plain = (value) => JSON.parse(JSON.stringify(value));
const courseCodes = ['TEST 1000', 'TEST 1001', 'TEST 1002', 'TEST 1003'];
function fixture() {
  const w = initialWorkspace();
  w.courses = courseCodes.map((code) => ({
    code,
    title: code,
    credits: 3,
    program: 'Artificial Intelligence',
    level: 'Associate',
    planIds: [],
    status: 'included',
    notes: '',
  }));
  const faculty = ['F0', 'F1', 'F2', 'F3'].map((id, i) => ({
    facultyId: id,
    fullName: id,
    email: `${id}@example.invalid`,
    employmentType: 'FT',
    maximumLevel: 'Bachelor',
    activeStatus: 'active',
    programs: ['Artificial Intelligence'],
    annualUsed: 0,
    approvedCourses: courseCodes.filter((_, c) =>
      [
        [0, 1],
        [0, 1],
        [2, 3],
        [0, 2],
      ][c].includes(i),
    ),
    prohibitedCourses: [],
    notes: '',
  }));
  w.terms = [
    {
      id: 'fall',
      season: 'Fall',
      year: 2026,
      academicYear: '2026-2027',
      reviewedAt: null,
      reviewedFingerprint: null,
      sections: courseCodes.map((courseCode, i) => ({
        id: `S${i}`,
        courseCode,
        number: `00${i + 1}`,
        enrollment: 20,
        equipment: '',
        facultyId: ['F0', 'F1', 'F2', null][i],
        ...(i < 3 ? { assignmentBasis: 'approved' } : {}),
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
      })),
    },
  ];
  w.availability = [];
  w.externalLoads = [];
  w.rules.ftMinimum = { Fall: 0, Spring: 0, Summer: 0 };
  w.rules.ftMaximum = { Fall: 1, Spring: 1, Summer: 1 };
  w.rules.confirmed = true;
  const history = faculty.map((p) => ({
    facultyId: p.facultyId,
    sections: p.approvedCourses.map((courseCode, i) => ({
      sectionId: `H-${p.facultyId}-${i}`,
      term: 'Fall',
      year: 2025,
      crn: `${10000 + i}`,
      courseCode,
      title: courseCode,
      instructorNames: [p.fullName],
      instructorConflict: false,
      currentOrFuture: false,
      sources: [{ file: 'Synthetic.xlsx', sheet: 'AI', row: i + 2 }],
    })),
  }));
  return { w, faculty, t: w.terms[0], history };
}
class AccessError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
function harness(f, settings = {}) {
  const scope = {
    isOwner: false,
    role: settings.role ?? 'chair',
    department: {
      id: 'allowed',
      datasetId: 'allowed-data',
      workspaceId: 'allowed-workspace',
    },
  };
  let writes = 0,
    historyReads = 0,
    profileReads = 0,
    dbAccesses = 0;
  const solverCalls = [];
  const statements = [];
  const stubs = {
    'cloudflare:workers': { env: {} },
    '@/lib/access': {
      AccessError,
      async requireAccess(_r, permission) {
        assert.equal(permission, 'write');
        if (settings.denied) throw new AccessError(403, 'denied', 'Denied');
        return scope;
      },
    },
    '@/lib/planning-server': {
      async readWorkspace(actual) {
        assert.equal(actual, scope);
        return {
          workspace: structuredClone(settings.previous ?? f.w),
          revision: 7,
        };
      },
      async planningProfiles(actual) {
        assert.equal(actual, scope);
        profileReads++;
        return settings.profiles ?? f.faculty;
      },
    },
    '@/lib/faculty-history-server': {
      async readFacultyHistory(actual) {
        assert.equal(actual, scope);
        historyReads++;
        return {
          profiles: settings.noHistory ? [] : f.history,
          linkageAvailable: !settings.noHistory,
        };
      },
    },
    '@/lib/planning-workspace': {
      ...domain,
      optimizeTerm(...args) {
        solverCalls.push(plain(args[3]));
        const result = optimizeTerm(...args);
        if (settings.forgeCandidate)
          result.workspace.terms[0].sections[3].facultyId = 'UNKNOWN';
        return result;
      },
    },
    '@/lib/server-data': {
      databaseError(e) {
        return Response.json({ error: e.message }, { status: e.status ?? 500 });
      },
      getPilotDatabase() {
        dbAccesses++;
        return {
          prepare(sql) {
            return {
              sql,
              bind(...bindings) {
                return { ...this, bindings };
              },
            };
          },
          async batch(batch) {
            writes++;
            statements.push(...batch);
            for (const item of batch)
              assert(item.bindings.includes('allowed-workspace'));
            return [
              { meta: { changes: settings.casConflict ? 0 : 1 } },
              { meta: { changes: settings.casConflict ? 0 : 1 } },
            ];
          },
        };
      },
    },
  };
  const route = modules(stubs)(resolve(root, 'app/api/planning/route.ts'));
  return {
    async run(body = {}) {
      const response = await route.PUT(
        new Request(
          'https://example.invalid/api/planning?departmentId=forged',
          {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              workspace: f.w,
              revision: 7,
              termId: f.t.id,
              matchMode: 'approved',
              action: 'preview-reoptimization',
              ...body,
            }),
          },
        ),
      );
      return {
        status: response.status,
        body: await response.json(),
        cache: response.headers.get('Cache-Control'),
        writes,
        historyReads,
        profileReads,
        dbAccesses,
        solverCalls,
        statements,
      };
    },
  };
}
let checks = 0;
async function check(name, run) {
  await run();
  checks++;
  console.log(`PASS: ${name}`);
}
const total = (w) => w.terms[0].sections.filter((s) => s.facultyId).length;

await check(
  'Explicit preview improves an existing greedy allocation without any database access or writes',
  async () => {
    const f = fixture(),
      before = JSON.stringify(f.w);
    const result = await harness(f).run();
    assert.equal(result.status, 200, JSON.stringify(result.body));
    assert.equal(result.body.preview, true);
    assert.equal(result.body.revision, 7);
    assert.equal(result.writes, 0);
    assert.equal(result.dbAccesses, 0);
    assert.equal(result.cache, 'private, no-store');
    assert.equal(total(result.body.workspace), 4);
    assert.equal(result.body.matchSummary.newlyAssigned, 1);
    assert.equal(result.body.matchSummary.preservedAssignments, 2);
    assert.equal(result.body.matchSummary.reassignedAssignments, 1);
    assert.equal(result.body.matchSummary.clearedAssignments, 0);
    assert.equal(
      result.body.matchSummary.optimization.assignmentScope,
      'unlocked',
    );
    assert.equal(result.body.matchSummary.optimization.optimizedAssignments, 4);
    assert.equal(result.body.matchSummary.optimization.newlyAssigned, 1);
    assert.equal(result.body.matchSummary.optimization.reassignedCount, 1);
    assert.equal(JSON.stringify(f.w), before);
  },
);
await check(
  'Default matching still fills only gaps and cannot be promoted to reassignment with forged options',
  async () => {
    const f = fixture();
    const result = await harness(f).run({
      action: 'match',
      reassignUnlocked: true,
      search: { nodeLimit: 999999999, workLimit: 999999999 },
      matchOptions: { reassignUnlocked: true },
    });
    assert.equal(result.status, 200, JSON.stringify(result.body));
    assert.equal(total(result.body.workspace), 3);
    assert.equal(result.writes, 1);
    assert.equal(result.solverCalls[0].reassignUnlocked, false);
    assert.equal(result.solverCalls[0].search, undefined);
    assert.deepEqual(
      result.body.workspace.terms[0].sections,
      plain(f.t.sections),
    );
    const preview = await harness(f).run({
      reassignUnlocked: false,
      search: { nodeLimit: 0, workLimit: 0 },
    });
    assert.equal(preview.status, 200);
    assert.equal(preview.solverCalls[0].reassignUnlocked, true);
    assert.equal(preview.solverCalls[0].search, undefined);
  },
);
await check(
  'Access, revision, action, term, mode, workspace, and professor-reference guards reject without writes',
  async () => {
    for (const [settings, body, status] of [
      [{ denied: true }, {}, 403],
      [{}, { revision: 6 }, 409],
      [{}, { action: 'surprise' }, 400],
      [{}, { termId: 'unknown' }, 400],
      [{}, { matchMode: 'unsafe' }, 400],
      [{}, { workspace: null }, 400],
    ]) {
      const r = await harness(fixture(), settings).run(body);
      assert.equal(r.status, status, JSON.stringify(r.body));
      assert.equal(r.writes, 0);
      assert.equal(r.dbAccesses, 0);
    }
    const f = fixture();
    f.w.externalLoads.push({
      facultyId: 'foreign-professor',
      termId: 'fall',
      count: 1,
      note: '',
    });
    const r = await harness(f).run();
    assert.equal(r.status, 400);
    assert.equal(r.writes, 0);
  },
);
await check(
  'An assistant may preview changes but cannot approve the term',
  async () => {
    const f = fixture();
    f.t.reviewedAt = '2026-01-01T00:00:00Z';
    f.t.reviewedFingerprint = 'old-reviewed-version';
    const preview = await harness(f, { role: 'assistant' }).run();
    assert.equal(preview.status, 200, JSON.stringify(preview.body));
    assert.equal(preview.body.workspace.terms[0].reviewedAt, null);
    assert.equal(preview.body.workspace.terms[0].reviewedFingerprint, null);
    assert.equal(preview.writes, 0);
    const review = await harness(f, { role: 'assistant' }).run({
      action: 'review',
    });
    assert.equal(review.status, 403);
    assert.equal(review.writes, 0);
  },
);
await check(
  'Server revalidates optimized candidates instead of trusting optimizer output',
  async () => {
    const r = await harness(fixture(), { forgeCandidate: true }).run();
    assert.equal(r.status, 422);
    assert.equal(r.writes, 0);
    assert.match(r.body.error, /Unknown professor/);
  },
);
await check(
  'History preview retrieves department-scoped evidence and never trusts client-supplied history',
  async () => {
    const f = fixture();
    f.faculty.forEach((p) => {
      p.approvedCourses = [];
      p.maximumLevel = 'Needs Review';
    });
    f.t.sections.forEach((s) => {
      if (s.facultyId) s.assignmentBasis = 'history';
    });
    const good = await harness(f).run({
      matchMode: 'history',
      departmentId: 'forged',
    });
    assert.equal(good.status, 200, JSON.stringify(good.body));
    assert.equal(total(good.body.workspace), 4);
    assert.equal(good.historyReads, 1);
    assert.equal(good.writes, 0);
    assert(
      good.body.workspace.terms[0].sections.every(
        (s) => s.assignmentBasis === 'history',
      ),
    );
    const none = await harness(f, { noHistory: true }).run({
      matchMode: 'history',
      history: f.history,
    });
    assert.equal(none.status, 200);
    assert.equal(total(none.body.workspace), 0);
    assert.equal(none.body.matchSummary.optimization.reassignedCount, 3);
    assert.equal(none.writes, 0);
    const strict = await harness(f).run({ matchMode: 'approved' });
    assert.equal(strict.status, 200);
    assert.equal(total(strict.body.workspace), 0);
  },
);
await check(
  'Applying a preview uses normal revision backup and CAS; stale saves fail',
  async () => {
    const f = fixture();
    const preview = await harness(f).run();
    const apply = await harness(f).run({
      action: 'save',
      workspace: preview.body.workspace,
    });
    assert.equal(apply.status, 200, JSON.stringify(apply.body));
    assert.equal(apply.body.revision, 8);
    assert.equal(apply.writes, 1);
    assert.equal(apply.solverCalls.length, 0);
    assert.match(apply.statements[0].sql, /INSERT INTO planning_revisions/);
    assert.match(
      apply.statements[1].sql,
      /UPDATE planning_workspace.*revision = \?/,
    );
    assert.equal(apply.statements[1].bindings.at(-1), 7);
    const stale = await harness(f).run({
      action: 'save',
      workspace: preview.body.workspace,
      revision: 6,
    });
    assert.equal(stale.status, 409);
    assert.equal(stale.writes, 0);
    const racing = await harness(f, { casConflict: true }).run({
      action: 'save',
      workspace: preview.body.workspace,
    });
    assert.equal(racing.status, 409);
  },
);
await check(
  'Apply reloads current faculty and history so approval changes cannot be bypassed by a preview',
  async () => {
    const f = fixture();
    const preview = await harness(f).run();
    const changed = structuredClone(f.faculty);
    const added = preview.body.workspace.terms[0].sections[3];
    changed.find((p) => p.facultyId === added.facultyId).prohibitedCourses = [
      added.courseCode,
    ];
    const bad = await harness(f, { profiles: changed }).run({
      action: 'save',
      workspace: preview.body.workspace,
    });
    assert.equal(bad.status, 422);
    assert.equal(bad.writes, 0);
    assert.equal(bad.profileReads, 1);
    const historyFixture = fixture();
    historyFixture.faculty.forEach((p) => {
      p.approvedCourses = [];
      p.maximumLevel = 'Needs Review';
    });
    historyFixture.t.sections.forEach((s) => {
      if (s.facultyId) s.assignmentBasis = 'history';
    });
    const historyPreview = await harness(historyFixture).run({
      matchMode: 'history',
    });
    const vanished = await harness(historyFixture, { noHistory: true }).run({
      action: 'save',
      workspace: historyPreview.body.workspace,
      matchMode: 'history',
      history: historyFixture.history,
    });
    assert.equal(vanished.status, 422);
    assert.equal(vanished.writes, 0);
    assert.equal(vanished.historyReads, 1);
  },
);
await check(
  'Locked assignments including history basis and all other-term state remain untouched in preview',
  async () => {
    const f = fixture();
    f.t.sections[0].locked = true;
    f.t.sections[0].assignmentBasis = 'history';
    f.w.terms.push({
      id: 'old',
      season: 'Fall',
      year: 2025,
      academicYear: '2025-2026',
      sections: [
        {
          ...structuredClone(f.t.sections[0]),
          id: 'OLD',
          assignmentBasis: 'history',
        },
      ],
      reviewedAt: '2025-01-01T00:00:00Z',
      reviewedFingerprint: 'unchanged-source',
    });
    const before = structuredClone(f.w);
    const r = await harness(f).run();
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.deepEqual(
      r.body.workspace.terms[0].sections[0],
      plain(before.terms[0].sections[0]),
    );
    assert.deepEqual(r.body.workspace.terms[1], plain(before.terms[1]));
    assert.equal(r.writes, 0);
  },
);
await check(
  'Locked empty sections are preserved byte-for-byte and cannot be filled by a preview',
  async () => {
    const f = fixture();
    f.t.sections = [f.t.sections[3]];
    f.t.sections[0].locked = true;
    f.t.sections[0].assignmentBasis = 'history';
    f.t.sections[0].placement.locked = true;
    const before = structuredClone(f.t.sections);
    const r = await harness(f).run();
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.deepEqual(r.body.workspace.terms[0].sections, plain(before));
    assert.equal(r.body.matchSummary.optimization.status, 'no_open_sections');
    assert.equal(r.body.matchSummary.optimization.optimizedAssignments, 0);
    assert.equal(r.writes, 0);
  },
);
await check(
  'A valid incumbent better than greedy survives a zero-search budget',
  () => {
    const f = fixture();
    f.t.sections[2].facultyId = 'F3';
    f.t.sections[3].facultyId = 'F2';
    f.t.sections[3].assignmentBasis = 'approved';
    const r = optimizeTerm(f.w, f.t.id, f.faculty, {
      reassignUnlocked: true,
      search: { nodeLimit: 0, workLimit: 0 },
    });
    assert.equal(total(r.workspace), 4);
    assert.equal(r.optimization.greedyAssigned, 3);
    assert.equal(r.optimization.optimizedAssignments, 4);
    assert.equal(r.optimization.newlyAssigned, 0);
    assert.equal(r.optimization.reassignedCount, 0);
    assert.equal(r.optimization.status, 'budget_limited');
    assert.deepEqual(plain(r.workspace.terms[0].sections), plain(f.t.sections));
  },
);
await check(
  'Equal objective solutions do not churn existing professor assignments',
  () => {
    const f = fixture();
    f.t.sections = f.t.sections.slice(0, 2);
    f.t.sections[0].facultyId = 'F1';
    f.t.sections[1].facultyId = 'F0';
    const r = optimizeTerm(f.w, f.t.id, f.faculty, { reassignUnlocked: true });
    assert.equal(r.optimization.status, 'optimal');
    assert.equal(r.optimization.reassignedCount, 0);
    assert.deepEqual(plain(r.workspace.terms[0].sections), plain(f.t.sections));
  },
);
await check(
  'Invalid unlocked existing assignments are removed and counted, never seeded as feasible',
  async () => {
    const f = fixture();
    f.faculty.forEach((p) => {
      p.approvedCourses = [];
    });
    const r = await harness(f).run();
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(total(r.body.workspace), 0);
    assert.equal(r.body.matchSummary.optimization.reassignedCount, 3);
    assert.equal(r.body.matchSummary.preservedAssignments, 0);
    assert.equal(r.body.matchSummary.reassignedAssignments, 0);
    assert.equal(r.body.matchSummary.clearedAssignments, 3);
    assert.equal(r.writes, 0);
    const summary = summarizeMatch(f.w, r.body.workspace, f.t.id, f.faculty);
    assert.equal(summary.preservedAssignments, 0);
  },
);
console.log(
  `${checks} reoptimization regression groups passed. Preview and apply are isolated; all fixtures and persistence responses are synthetic.`,
);
