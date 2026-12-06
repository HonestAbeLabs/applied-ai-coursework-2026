// Exercises the actual assistant route and grounding modules without network,
// credentials, a running Worker, or production writes. Access/session, D1,
// current-profile lookup, Worker environment, and OpenAI fetch are substituted.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import ts from 'typescript';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const fakeKey = 'synthetic-test-key-never-a-real-credential';
const sourceRow = {
  Subj: 'ITAI',
  Catalog: '1370',
  Mode: 'WW',
  EmpName: 'Synthetic Faculty',
  'Start Date': '2025-08-25',
  'End Date': '2025-12-14',
  Days: 'M',
  'Facil ID': 'TEST-101',
  Cap: 20,
  Enrl: 12,
  'HR Class': 'PRIVATE_HR_CLASS_SENTINEL',
  EmplID: 'PRIVATE_EMPLOYEE_SENTINEL',
  Email: 'PRIVATE_EMAIL_SENTINEL@example.invalid',
  Notes: 'PRIVATE_NOTE_SENTINEL',
};
const fixtureSection = {
  id: 'Fall-2025-20001',
  term: 'Fall',
  year: 2025,
  crn: '20001',
  courseCode: 'ITAI 1370',
  title: 'Synthetic AI course',
  group: 'AI Associate',
  values: Object.fromEntries(
    Object.entries(sourceRow).map(([key, value]) => [key, [value]]),
  ),
  observations: [
    {
      file: 'Synthetic history.xlsx',
      sheet: '463',
      row: 4,
      hidden: false,
      values: sourceRow,
    },
  ],
  meetings: [
    {
      values: {
        Days: 'M',
        'Mtg Start': '10:00',
        'Mtg End': '11:20',
        'Facil ID': 'TEST-101',
      },
      sources: [{ file: 'Synthetic history.xlsx', sheet: '463', row: 4 }],
    },
  ],
  issues: [],
};
const fixtureManifest = {
  version: 1,
  importedAt: '2026-10-09T00:00:00.000Z',
  workbooks: [
    {
      file: 'Synthetic history.xlsx',
      sha256: 'test',
      term: 'Fall',
      year: 2025,
      sectionCount: 1,
      sheets: [{ name: '463' }],
    },
  ],
  unresolved: [],
  summary: {
    sectionCount: 1,
    observationCount: 1,
    unresolvedCount: 0,
    worksheetCount: 1,
  },
};
const syntheticProfile = {
  facultyId: 'SYNTHETIC-FACULTY',
  fullName: 'synthetic.faculty',
  email: 'synthetic.faculty@example.invalid',
  employmentType: 'FT',
  maximumLevel: 'Bachelor',
  activeStatus: 'active',
  programs: ['AI'],
  approvedCourses: [],
  annualUsed: 0,
  notes: '',
};
async function sha256(value) {
  const bytes = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(JSON.stringify(value)),
  );
  return Array.from(new Uint8Array(bytes), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
}
class AccessError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function harness(options = {}) {
  const trace = { access: [], queries: [], profiles: [], upstream: [] };
  const historySections = options.historySections ?? [fixtureSection];
  const historyManifest = {
    ...fixtureManifest,
    workbooks: fixtureManifest.workbooks.map((workbook) => ({
      ...workbook,
      sectionCount: historySections.length,
    })),
    summary: {
      ...fixtureManifest.summary,
      sectionCount: historySections.length,
      observationCount: historySections.reduce(
        (total, section) => total + section.observations.length,
        0,
      ),
    },
  };
  const env = {
    OPENAI_API_KEY: options.key === false ? undefined : fakeKey,
    OPENAI_MODEL: 'synthetic-test-model',
  };
  const scope = {
    user: { id: 'synthetic-user' },
    role: 'chair',
    department: { id: 'allowed-department', datasetId: 'allowed-dataset' },
  };
  const db = {
    prepare(sql) {
      let bindings = [];
      const query = {
        bind(...args) {
          bindings = args;
          return query;
        },
        async first() {
          trace.queries.push({ sql, bindings });
          if (/INSERT INTO assistant_usage/i.test(sql))
            return { count: options.rateCount ?? 1 };
          if (/FROM history_collections/i.test(sql)) {
            assert.deepEqual(
              bindings,
              ['allowed-department'],
              'History collection must use authorized department, never body department',
            );
            if (options.historyError) throw new Error('Synthetic DB outage');
            if (options.noHistory) return null;
            return {
              id: 'allowed-history',
              manifest_json: JSON.stringify(historyManifest),
            };
          }
          if (/FROM data_intakes/i.test(sql)) {
            assert.deepEqual(bindings, [
              'allowed-department',
              'allowed-dataset',
              'allowed-history',
            ]);
            if (options.noHistoryLinks) return null;
            return {
              source_json: JSON.stringify({
                schemaVersion: 1,
                status: 'complete',
                datasetId: 'allowed-dataset',
                collectionId: 'allowed-history',
                manifestFingerprint: options.staleHistoryLinks
                  ? 'stale-fingerprint'
                  : await sha256(historyManifest),
                links: options.historyLinks ?? [
                  {
                    sourceName: 'Synthetic Faculty',
                    facultyId: 'SYNTHETIC-FACULTY',
                    method: 'user_confirmed',
                    note: 'Synthetic verified link',
                  },
                ],
                unlinked: [],
              }),
            };
          }
          throw new Error(`Unhandled test first query: ${sql}`);
        },
        async all() {
          trace.queries.push({ sql, bindings });
          if (/FROM history_records/i.test(sql)) {
            assert.deepEqual(
              bindings,
              ['allowed-history'],
              'History records must use authorized collection',
            );
            return {
              results: options.incompleteHistory
                ? []
                : historySections.map((section) => ({
                    record_json: JSON.stringify(section),
                  })),
            };
          }
          // Optional current-profile snapshot: an empty authorized roster is
          // enough to ensure the route never borrows a different department.
          if (
            /faculty_profiles|faculty_qualifications|FROM faculty\b/i.test(sql)
          ) {
            assert(
              bindings.includes('allowed-department') ||
                bindings.includes('allowed-dataset'),
              'Faculty read must be department-scoped',
            );
            return { results: [] };
          }
          throw new Error(`Unhandled test all query: ${sql}`);
        },
        async run() {
          trace.queries.push({ sql, bindings });
          assert.match(
            sql,
            /^\s*DELETE FROM assistant_usage/i,
            'No business-data writes are permitted in the assistant',
          );
          return { success: true };
        },
      };
      return query;
    },
  };
  const stubs = {
    'cloudflare:workers': { env },
    '@/lib/access': {
      AccessError,
      async requireAccess(request, mode) {
        trace.access.push({ method: request.method, mode });
        if (options.accessStatus)
          throw new AccessError(
            options.accessStatus,
            'testAccessDenied',
            'Access denied for this test',
          );
        return scope;
      },
    },
    '@/db': { getDatabaseBinding: () => db },
    '@/lib/planning-server': {
      async planningProfiles(profileScope) {
        assert.equal(profileScope.department.id, 'allowed-department');
        trace.profiles.push(profileScope.department.id);
        return options.profiles ?? [syntheticProfile];
      },
    },
  };
  const cache = new Map();
  const sandbox = {
    Request,
    Response,
    Headers,
    URL,
    URLSearchParams,
    AbortSignal,
    TextDecoder,
    TextEncoder,
    Uint8Array,
    Date,
    crypto: globalThis.crypto,
    console: { error() {}, warn() {}, log() {} },
    async fetch(url, init) {
      assert.equal(url, 'https://api.openai.com/v1/responses');
      const body = JSON.parse(init.body);
      trace.upstream.push(body);
      assert.equal(init.headers.authorization, `Bearer ${fakeKey}`);
      assert.equal(body.store, false);
      assert.equal(
        body.tools,
        undefined,
        'Read-only advice must not gain write tools',
      );
      if (options.fetchError) throw new Error('Synthetic timeout');
      if (options.upstreamStatus)
        return Response.json(
          { error: { message: 'PRIVATE_PROVIDER_ERROR_SENTINEL' } },
          { status: options.upstreamStatus },
        );
      const factText = Array.isArray(body.input) ? body.input[0].content : '';
      const facts = JSON.parse(factText.slice(factText.indexOf('\n') + 1));
      const knownId = facts.auditedHistory?.citations?.[0]?.id;
      const payload = (typeof options.modelPayload === 'function'
        ? options.modelPayload(facts)
        : options.modelPayload) ?? {
        status: 'completed',
        output: [
          {
            type: 'message',
            content: [
              {
                type: 'output_text',
                text: JSON.stringify({
                  answer: `The source lists this course with raw code WW${knownId ? ` [${knownId}]` : ''}.`,
                  details: [],
                  citationIds: knownId ? [knownId] : [],
                }),
              },
            ],
          },
        ],
      };
      return Response.json(payload);
    },
  };
  const context = vm.createContext(sandbox);
  function load(path) {
    if (cache.has(path)) return cache.get(path).exports;
    const compiledModule = { exports: {} };
    cache.set(path, compiledModule);
    const result = ts.transpileModule(readFileSync(path, 'utf8'), {
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.CommonJS,
      },
      fileName: path,
    });
    const customRequire = (specifier) => {
      const alias = specifier.startsWith('.')
        ? `@/${resolve(dirname(path), specifier).slice(root.length + 1)}`
        : specifier;
      if (stubs[alias]) return stubs[alias];
      assert(
        alias.startsWith('@/'),
        `Unexpected external import in assistant test: ${specifier}`,
      );
      const target = resolve(root, alias.slice(2));
      return load(/\.[cm]?[jt]s$/.test(target) ? target : `${target}.ts`);
    };
    const factory = vm.runInContext(
      `(function(require,module,exports){${result.outputText}\n})`,
      context,
      { filename: path },
    );
    factory(customRequire, compiledModule, compiledModule.exports);
    return compiledModule.exports;
  }
  const route = load(resolve(root, 'app/api/assistant/route.ts'));
  return {
    trace,
    async request(payload = {}, requestOptions = {}) {
      const request = new Request('https://facultyplan.example/api/assistant', {
        method: 'POST',
        headers: {
          origin: 'https://facultyplan.example',
          'content-type': requestOptions.contentType ?? 'application/json',
          'X-FacultyPlan-Department': 'allowed-department',
        },
        body:
          requestOptions.rawBody ??
          JSON.stringify({
            question: 'What does history show for ITAI 1370?',
            context: {},
            ...payload,
          }),
      });
      const response = await route.POST(request);
      const body = await response.json();
      return { response, body };
    },
  };
}

let passed = 0;
const failures = [];
async function check(label, run) {
  try {
    await run();
    passed++;
    console.log(`PASS: ${label}`);
  } catch (error) {
    failures.push(label);
    console.error(`FAIL: ${label}: ${error.message}`);
  }
}
function privateResponse(response) {
  assert.match(response.headers.get('cache-control') ?? '', /private/);
  assert.match(response.headers.get('cache-control') ?? '', /no-store/);
}
function modelPayload(answer, citationIds, status = 'completed', details = []) {
  return {
    status,
    output: [
      {
        type: 'message',
        content: [
          {
            type: 'output_text',
            text: JSON.stringify({ answer, details, citationIds }),
          },
        ],
      },
    ],
  };
}

await check(
  'Live route uses authorized history, a private response, and known source references',
  async () => {
    const app = harness();
    const { response, body } = await app.request({
      departmentId: 'forged-department',
    });
    assert.equal(response.status, 200);
    assert.equal(body.mode, 'live');
    privateResponse(response);
    assert.equal(app.trace.access.length, 1);
    assert(app.trace.queries.some((q) => /history_collections/.test(q.sql)));
    assert.equal(app.trace.upstream.length, 1);
    assert.equal(app.trace.upstream[0].text.format.type, 'json_schema');
    assert.equal(app.trace.upstream[0].text.format.strict, true);
    assert(
      app.trace.upstream[0].text.format.schema.required.includes('details'),
    );
    assert.equal(
      app.trace.upstream[0].text.format.schema.properties.details.items
        .additionalProperties,
      false,
    );
    assert.equal(
      app.trace.profiles.length,
      1,
      'History instructor filters must use the authorized current roster',
    );
    assert(body.citations?.some((citation) => citation.id.startsWith('H-')));
    assert.deepEqual(body.details, []);
  },
);

await check(
  'Verified Alpha links return every Fall 2026 course in preview and live answers',
  async () => {
    const courseCodes = ['ITAI 2277', 'ITAI 2373', 'ITAI 2376', 'ITAI 4372'];
    const historySections = courseCodes.map((courseCode, index) => {
      const [subject, catalog] = courseCode.split(' ');
      const values = {
        ...sourceRow,
        Subject: subject,
        Catalog: catalog,
        EmpName: 'Example,Synthetic Alpha',
      };
      return {
        ...structuredClone(fixtureSection),
        id: `Fall-2026-${14000 + index}`,
        term: 'Fall',
        year: 2026,
        crn: String(14000 + index),
        courseCode,
        values: Object.fromEntries(
          Object.entries(values).map(([key, value]) => [key, [value]]),
        ),
        observations: [
          {
            ...structuredClone(fixtureSection.observations[0]),
            row: 10 + index,
            values,
          },
        ],
      };
    });
    const profiles = [
      {
        ...syntheticProfile,
        facultyId: 'ANNA',
        fullName: 'synthetic.alpha',
      },
    ];
    const historyLinks = [
      {
        sourceName: 'Example,Synthetic Alpha',
        facultyId: 'ANNA',
        method: 'user_confirmed',
        note: 'Synthetic confirmed alias',
      },
    ];
    const question =
      'in fall 2026 what classes does professor alpha have';
    const preview = harness({
      key: false,
      historySections,
      profiles,
      historyLinks,
    });
    const previewBody = (await preview.request({ question })).body;
    assert.equal(previewBody.mode, 'preview');
    assert.deepEqual(previewBody.sourceLabels, [
      'Imported workbook schedule records',
    ]);
    assert.match(previewBody.answer, /4 imported schedule sections/i);
    for (const code of courseCodes) assert(previewBody.answer.includes(code));

    const live = harness({
      historySections,
      profiles,
      historyLinks,
      modelPayload(facts) {
        const codes = facts.auditedHistory.matches.courseCodes;
        return modelPayload(
          `Alpha has four Fall 2026 schedule sections: ${codes.join(', ')}.`,
          [],
          'completed',
          [
            {
              title: 'Complete imported list',
              body: `Course codes shown ${codes.length}/${codes.length}: ${codes.join(', ')}.`,
            },
          ],
        );
      },
    });
    const liveBody = (await live.request({ question })).body;
    assert.equal(liveBody.mode, 'live');
    for (const code of courseCodes) assert(liveBody.answer.includes(code));

    const omitted = harness({
      historySections,
      profiles,
      historyLinks,
      modelPayload: modelPayload('Alpha has four courses.', []),
    });
    const omittedBody = (await omitted.request({ question })).body;
    assert.equal(omittedBody.mode, 'preview');
    for (const code of courseCodes) assert(omittedBody.answer.includes(code));
  },
);

await check(
  'Missing, stale, and cross-profile history links fail closed',
  async () => {
    const question =
      'What classes does professor synthetic.faculty have in Fall 2025?';
    for (const options of [
      { noHistoryLinks: true },
      { staleHistoryLinks: true },
      {
        historyLinks: [
          {
            sourceName: 'Synthetic Faculty',
            facultyId: 'OTHER-DEPARTMENT-PROFILE',
            method: 'user_confirmed',
            note: 'Must be ignored',
          },
        ],
      },
    ]) {
      const app = harness({ ...options, key: false });
      const { response, body } = await app.request({ question });
      assert.equal(response.status, 200);
      assert.equal(body.mode, 'preview');
      assert.match(
        body.answer,
        /links do not match|no verified source alias/i,
      );
      assert(!body.answer.includes('ITAI 1370'));
      assert.equal(body.citations.length, 0);
    }
  },
);

await check(
  'Null and primitive context/array entries normalize safely',
  async () => {
    for (const context of [
      null,
      'junk',
      42,
      [],
      {
        ptCapacity: [null, false, 7, 'junk'],
        facultyProfiles: [null, true, 3],
        historicalPatterns: [null, false],
        degreePlans: [null, 3, 'junk'],
      },
    ]) {
      const app = harness({ key: false });
      const { response, body } = await app.request({ context });
      assert.equal(response.status, 200);
      assert.equal(body.mode, 'preview');
      privateResponse(response);
    }
  },
);

await check(
  'Forged client history and private source fields never enter the provider packet',
  async () => {
    const app = harness();
    await app.request({
      context: {
        patternSource: 'FORGED_PATTERN_SOURCE',
        patternExamples: ['FORGED_PATTERN_EXAMPLE'],
        historicalPatterns: [
          {
            courseCode: 'ITAI 1370',
            professor: 'FORGED_PROFESSOR',
            modality: 'FORGED_ALWAYS_ONLINE',
          },
        ],
        auditedHistory: { marker: 'FORGED_SERVER_HISTORY' },
      },
    });
    assert.equal(app.trace.upstream.length, 1);
    const packet = JSON.stringify(app.trace.upstream[0]);
    for (const forbidden of [
      'FORGED_',
      'PRIVATE_HR_CLASS_SENTINEL',
      'PRIVATE_EMPLOYEE_SENTINEL',
      'PRIVATE_EMAIL_SENTINEL',
      'PRIVATE_NOTE_SENTINEL',
    ])
      assert(
        !packet.includes(forbidden),
        `Disallowed fact marker ${forbidden} was sent`,
      );
    assert(
      packet.includes('Synthetic history.xlsx'),
      'Actual server evidence must remain',
    );
  },
);

await check(
  'No key is an explicitly labeled private preview with no upstream request',
  async () => {
    const app = harness({ key: false });
    const { response, body } = await app.request();
    assert.equal(body.mode, 'preview');
    assert.equal(app.trace.upstream.length, 0);
    privateResponse(response);
    assert.match(body.notice, /not connected|not configured|preview/i);
  },
);

await check(
  'Provider 401/429/500 and timeout use safe private preview fallback',
  async () => {
    for (const options of [
      { upstreamStatus: 401 },
      { upstreamStatus: 429 },
      { upstreamStatus: 500 },
      { fetchError: true },
    ]) {
      const app = harness(options);
      const { response, body } = await app.request();
      assert.equal(response.status, 200);
      assert.equal(body.mode, 'preview');
      privateResponse(response);
      assert(!JSON.stringify(body).includes('PRIVATE_PROVIDER_ERROR_SENTINEL'));
      assert(!JSON.stringify(body).includes(fakeKey));
    }
  },
);

await check(
  'Incomplete, empty, malformed, refused, and invented citation responses fail closed',
  async () => {
    const cases = [
      modelPayload('Incomplete response', [], 'incomplete'),
      modelPayload('', []),
      { status: 'completed', output_text: 'not JSON' },
      {
        status: 'completed',
        output: [{ content: [{ type: 'refusal', refusal: 'No' }] }],
      },
      modelPayload('Invented source [H999]', ['H999']),
      modelPayload('Undeclared reference [H1]', []),
      modelPayload('Inline invented reference [H999]', ['H1']),
      (facts) =>
        modelPayload('Inline invented reference [H999]', [
          facts.auditedHistory.citations[0].id,
        ]),
      (facts) =>
        modelPayload(
          `Undeclared real reference [${facts.auditedHistory.citations[0].id}]`,
          [],
        ),
      (facts) =>
        modelPayload(
          'See details.',
          [facts.auditedHistory.citations[0].id],
          'completed',
          [{ title: 'Evidence', body: 'Invented source [H999].' }],
        ),
      (facts) =>
        modelPayload('See details.', [], 'completed', [
          {
            title: `Source [${facts.auditedHistory.citations[0].id}]`,
            body: 'Known row.',
          },
        ]),
      modelPayload('word '.repeat(61).trim(), []),
      modelPayload('Answer.', [], 'completed', [
        { title: 'x'.repeat(61), body: 'Body' },
      ]),
      modelPayload('Answer.', [], 'completed', [
        { title: 'Evidence', body: 'x'.repeat(2001) },
      ]),
      modelPayload(
        'Answer.',
        [],
        'completed',
        Array.from({ length: 5 }, (_, index) => ({
          title: `Detail ${index}`,
          body: 'Body',
        })),
      ),
    ];
    for (const modelPayload of cases) {
      const app = harness({ modelPayload });
      const { response, body } = await app.request();
      assert.equal(body.mode, 'preview');
      privateResponse(response);
      assert(!body.answer.includes('H999'));
    }
  },
);

await check(
  'Access rejection is returned before history or provider access',
  async () => {
    for (const accessStatus of [401, 403, 409]) {
      const app = harness({ accessStatus });
      const { response } = await app.request();
      assert.equal(response.status, accessStatus);
      privateResponse(response);
      assert.equal(app.trace.queries.length, 0);
      assert.equal(app.trace.upstream.length, 0);
    }
  },
);

await check(
  'Persistent rate limit prevents provider requests and is private',
  async () => {
    const app = harness({ rateCount: 11 });
    const { response } = await app.request();
    assert.equal(response.status, 429);
    privateResponse(response);
    assert.equal(app.trace.upstream.length, 0);
  },
);

await check(
  'Invalid body/question/content-type and oversized requests are controlled client errors',
  async () => {
    const variants = [
      [{ question: '' }, {}, 400],
      [{}, { rawBody: '[' }, 400],
      [{}, { contentType: 'text/plain' }, 415],
      [{ context: { padding: 'x'.repeat(66 * 1024) } }, {}, 413],
    ];
    for (const [payload, options, status] of variants) {
      const app = harness();
      const { response } = await app.request(payload, options);
      assert.equal(response.status, status);
      privateResponse(response);
      assert.equal(app.trace.upstream.length, 0);
    }
  },
);

await check(
  'Absent history never becomes invented audited evidence',
  async () => {
    const app = harness({ noHistory: true, key: false });
    const { response, body } = await app.request();
    assert.equal(response.status, 200);
    assert.equal(body.mode, 'preview');
    privateResponse(response);
    assert.match(body.answer, /no|not|unavailable/i);
    assert.equal(body.citations?.length ?? 0, 0);
  },
);

await check(
  'Failed or incomplete saved history never reaches the provider as complete evidence',
  async () => {
    for (const options of [
      { historyError: true },
      { incompleteHistory: true },
    ]) {
      const app = harness(options);
      const { response } = await app.request();
      assert(response.status >= 500);
      privateResponse(response);
      assert.equal(app.trace.upstream.length, 0);
    }
  },
);

await check(
  'PT fallback respects two per term even with annual space and forged remaining fields',
  async () => {
    const app = harness({ key: false });
    const { response, body } = await app.request({
      question: 'Which PT professors still have room this academic year?',
      context: {
        hasLoadedSections: true,
        selectedTerm: 'Fall 2026',
        ptCapacity: [
          {
            name: 'Term Full Faculty',
            currentTerm: 2,
            total: 2,
            remaining: 99,
            maximum: 99,
            termRemaining: 99,
          },
        ],
      },
    });
    assert.equal(response.status, 200);
    assert.equal(body.mode, 'preview');
    privateResponse(response);
    assert.match(body.answer, /two.section term cap: Term Full Faculty/i);
    assert.match(body.answer, /No supplied PT workload record shows space/i);
    assert(!body.answer.includes('up to 2 more'));
    assert(
      !body.answer.includes('Full for the academic year: Term Full Faculty'),
    );
  },
);

await check(
  'Actual planner context counts current-term outside work toward the PT term cap exactly once',
  async () => {
    const path = resolve(root, 'components/planning-console.tsx');
    const source = ts.createSourceFile(
      path,
      readFileSync(path, 'utf8'),
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    );
    const properties = [];
    function visit(node) {
      if (
        ts.isPropertyAssignment(node) &&
        node.name.getText(source) === 'ptCapacity'
      )
        properties.push(node);
      ts.forEachChild(node, visit);
    }
    visit(source);
    assert.equal(
      properties.length,
      1,
      'Exercise the actual planner PT context expression, not a copied implementation',
    );
    const expression = properties[0].initializer.getText(source);
    const faculty = {
      facultyId: 'PT1',
      fullName: 'Outside Load Faculty',
      employmentType: 'PT',
      activeStatus: 'active',
    };
    const cases = [
      {
        load: {
          current: 1,
          elsewhere: 0,
          external: 1,
          externalCurrent: 1,
          termTotal: 2,
          total: 2,
        },
        currentTerm: 2,
        priorTerms: 0,
        status: 'full',
      },
      {
        load: {
          current: 0,
          elsewhere: 0,
          external: 2,
          externalCurrent: 2,
          termTotal: 2,
          total: 2,
        },
        currentTerm: 2,
        priorTerms: 0,
        status: 'full',
      },
      {
        load: {
          current: 0,
          elsewhere: 1,
          external: 2,
          externalCurrent: 1,
          termTotal: 1,
          total: 3,
        },
        currentTerm: 1,
        priorTerms: 2,
        status: 'full',
      },
      {
        load: {
          current: 1,
          elsewhere: 0,
          external: 2,
          externalCurrent: 2,
          termTotal: 3,
          total: 3,
        },
        currentTerm: 3,
        priorTerms: 0,
        status: 'over_cap',
      },
    ];
    for (const expected of cases) {
      const capacity = vm.runInNewContext(`(${expression})`, {
        profiles: [
          faculty,
          { ...faculty, employmentType: 'FT' },
          { ...faculty, activeStatus: 'inactive' },
        ],
        w: {},
        term: {},
        facultyLoad: () => expected.load,
      });
      assert.equal(capacity.length, 1);
      assert.equal(capacity[0].currentTerm, expected.currentTerm);
      assert.equal(capacity[0].priorTerms, expected.priorTerms);
      assert.equal(capacity[0].total, expected.load.total);
      assert.equal(
        capacity[0].currentTerm + capacity[0].priorTerms,
        capacity[0].total,
      );
      assert.equal(capacity[0].status, expected.status);
      const app = harness({ key: false });
      const { response, body } = await app.request({
        question: 'Which PT professors still have room this academic year?',
        context: {
          hasLoadedSections: true,
          selectedTerm: 'Fall 2026',
          ptCapacity: capacity,
        },
      });
      assert.equal(response.status, 200);
      assert.match(body.answer, /No supplied PT workload record shows space/i);
      if (expected.currentTerm >= 2)
        assert.match(
          body.answer,
          /two.section term cap: Outside Load Faculty/i,
        );
      assert.equal(
        app.trace.upstream.length,
        0,
        'Focused context regression must not call the provider',
      );
    }
  },
);

await check(
  'Unknown or contradictory PT loads never become available zero-load faculty',
  async () => {
    for (const item of [
      { name: 'Unknown Faculty' },
      { name: 'Unknown Faculty', currentTerm: 2 },
      { name: 'Unknown Faculty', total: 0, currentTerm: 1 },
      { name: 'Unknown Faculty', total: -1, currentTerm: 0 },
    ]) {
      const app = harness({ key: false });
      const { body } = await app.request({
        question: 'Which PT professors have capacity?',
        context: { hasLoadedSections: true, ptCapacity: [item] },
      });
      assert(!body.answer.includes('up to '));
      assert(!body.answer.includes('Unknown Faculty: 0/3'));
    }
  },
);

await check(
  'Editable degree-plan fallback retains draft provenance rather than inventing archived catalog authority',
  async () => {
    const app = harness({ key: false });
    const { body } = await app.request({
      question: 'List courses in the networking degree plan',
      context: {
        degreePlans: [
          {
            name: 'Synthetic Networking',
            catalogYear: 'Chair workspace',
            catalogStatus: 'Editable prototype mapping',
            itaiCourseCodes: ['ITNW 1234'],
            totalCredits: 3,
            itaiCourseOptions: 1,
            includedItaiCredits: 3,
          },
        ],
      },
    });
    const visible = [
      body.answer,
      ...(body.details ?? []).map((detail) => `${detail.title} ${detail.body}`),
    ].join(' ');
    assert.match(visible, /Editable prototype mapping/);
    assert.match(visible, /ITNW 1234/);
    assert(!/archived|2025.26|completed path/.test(visible));
  },
);

await check(
  'Rule fallback keeps conflicting instructors in the concise answer and support in details',
  async () => {
    const conflict = structuredClone(fixtureSection);
    conflict.values.EmpName = ['Beta,Synthetic K', 'Gamma,Example K'];
    conflict.issues = [{ field: 'EmpName', severity: 'conflict' }];
    const app = harness({ key: false, historySections: [conflict] });
    const { body } = await app.request({
      question: 'Who taught ITAI 1370? Tell me if the source conflicts.',
    });
    assert.equal(body.mode, 'preview');
    assert.equal(
      body.answer,
      'Two instructors are listed: Synthetic Beta and Example Gamma. The file does not establish which assignment was final.',
    );
    assert(body.answer.split(/\s+/).length <= 60);
    assert(body.details?.some((detail) => /CRN 20001/.test(detail.body)));
    assert(
      body.details?.some((detail) =>
        /Source end dates as of/.test(detail.body),
      ),
    );
    assert(body.details?.some((detail) => /\[H-[0-9a-f]+\]/.test(detail.body)));

    const named = harness({
      key: false,
      historySections: [conflict],
      profiles: [
        {
          ...syntheticProfile,
          facultyId: 'SANDRA',
          fullName: 'synthetic.beta',
        },
      ],
      historyLinks: [
        {
          sourceName: 'Beta,Synthetic K',
          facultyId: 'SANDRA',
          method: 'normalized_name',
          note: 'Synthetic verified link',
        },
      ],
    });
    const namedBody = (
      await named.request({
        question:
          'What classes did professor Beta have in Fall 2025? Include conflicts.',
      })
    ).body;
    assert.equal(
      namedBody.answer,
      'Two instructors are listed: Synthetic Beta and Example Gamma. The file does not establish which assignment was final.',
    );
  },
);

await check(
  'Rule fallback keeps non-instructor source conflicts in the concise answer',
  async () => {
    const conflict = structuredClone(fixtureSection);
    conflict.issues = [{ field: 'Cap', severity: 'conflict' }];
    const app = harness({ key: false, historySections: [conflict] });
    const { body } = await app.request({
      question: 'What does the source say about CRN 20001?',
    });
    assert.match(body.answer, /unresolved conflicts in Cap/i);
    assert.match(body.answer, /one imported section/i);
    assert(body.answer.split(/\s+/).length <= 60);
  },
);

await check(
  'Unloaded sections never turn a supplied PT record into known capacity',
  async () => {
    const app = harness({ key: false });
    const { body } = await app.request({
      question: 'Which PT professors still have room?',
      context: {
        hasLoadedSections: false,
        selectedTerm: 'Fall 2026',
        ptCapacity: [{ name: 'Unknown Capacity', currentTerm: 0, total: 0 }],
      },
    });
    assert.match(body.answer, /No sections are loaded/i);
    assert(!/show space|Unknown Capacity/.test(body.answer));
  },
);

await check(
  'Dotted faculty names stay intact in the concise saved-profile answer',
  async () => {
    const app = harness({
      key: false,
      profiles: [
        {
          fullName: 'synthetic.alpha',
          employmentType: 'FT',
          maximumLevel: 'Bachelor',
          activeStatus: 'active',
          programs: ['AI'],
          approvedCourses: ['ITAI 1370'],
        },
      ],
    });
    const { body } = await app.request({
      question: 'Who is approved to teach ITAI 1370?',
    });
    assert.match(body.answer, /synthetic\.alpha/);
    assert(!/profiles matching.*synthetic\.\s/i.test(body.answer));
  },
);

await check(
  'Large PT lists use main-answer counts and retain every name in details',
  async () => {
    const ptCapacity = Array.from({ length: 10 }, (_, index) => ({
      name: `Term Full Faculty ${index + 1}`,
      currentTerm: 2,
      total: 2,
    }));
    const app = harness({ key: false });
    const { body } = await app.request({
      question: 'Which PT professors still have room?',
      context: {
        hasLoadedSections: true,
        selectedTerm: 'Fall 2026',
        ptCapacity,
      },
    });
    assert.match(body.answer, /two-section term cap: 10 supplied records/i);
    assert(!body.answer.includes('…'));
    assert(body.answer.split(/\s+/).length <= 60);
    assert(
      body.details?.some((detail) =>
        detail.body.includes('Term Full Faculty 10'),
      ),
    );
  },
);

await check(
  'Rule fallback keeps bounded-result counts in the concise answer',
  async () => {
    const historySections = Array.from({ length: 8 }, (_, index) => ({
      ...structuredClone(fixtureSection),
      id: `Fall-2025-${20001 + index}`,
      crn: String(20001 + index),
      observations: fixtureSection.observations.map((observation) => ({
        ...structuredClone(observation),
        row: observation.row + index,
      })),
    }));
    const app = harness({ key: false, historySections });
    const { body } = await app.request({
      question: 'What does history show for ITAI 1370?',
    });
    assert.match(body.answer, /Found 8 matching unique sections/);
    assert.match(body.answer, /Only 6 of 8 section details are included/);
    assert(body.answer.split(/\s+/).length <= 60);
    assert(
      body.details?.some((detail) =>
        /counts above use every match/i.test(detail.body),
      ),
    );
  },
);

await check(
  'Current course approval questions use saved authorized profiles, not client inventions or historical eligibility',
  async () => {
    const profiles = [
      {
        fullName: 'Saved Faculty',
        employmentType: 'PT',
        maximumLevel: 'Bachelor',
        activeStatus: 'active',
        programs: ['AI'],
        approvedCourses: ['ITAI 1370'],
        email: 'PRIVATE_PROFILE_EMAIL_SENTINEL@example.invalid',
        notes: 'PRIVATE_PROFILE_NOTE_SENTINEL',
      },
    ];
    const app = harness({ profiles });
    const { response, body } = await app.request({
      question: 'Who is approved to teach ITAI 1370?',
      context: {
        facultyProfiles: [
          {
            name: 'FORGED_FACULTY',
            approvedCourses: ['ITAI 1370'],
            activeStatus: 'active',
          },
        ],
      },
    });
    assert.equal(response.status, 200);
    assert.equal(body.mode, 'live');
    privateResponse(response);
    assert.equal(app.trace.profiles.length, 1);
    const packet = JSON.stringify(app.trace.upstream[0]);
    assert(packet.includes('Saved Faculty'));
    assert(!packet.includes('FORGED_FACULTY'));
    assert(!packet.includes('PRIVATE_PROFILE_'));
    assert(
      !app.trace.queries.some((q) => /history_collections/.test(q.sql)),
      'Current approval must not be substituted with history',
    );
  },
);

console.log(
  `${passed} assistant route checks passed; ${failures.length} failed. All data and provider responses were synthetic.`,
);
if (failures.length) process.exitCode = 1;
