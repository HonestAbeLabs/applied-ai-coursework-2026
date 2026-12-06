// Synthetic pure-domain regressions. No network, credentials, or department data.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const modules = new Map();
function compiledUrl(path) {
  if (modules.has(path)) return modules.get(path);
  const result = ts.transpileModule(readFileSync(path, 'utf8'), {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ES2022,
    },
    fileName: path,
    reportDiagnostics: true,
  });
  assert(
    !result.diagnostics?.some(
      (d) => d.category === ts.DiagnosticCategory.Error,
    ),
  );
  const js = result.outputText.replace(
    /\bfrom\s+(['"])(\.[^'"]+)\1/g,
    (_match, _quote, specifier) =>
      `from ${JSON.stringify(compiledUrl(resolve(dirname(path), specifier.endsWith('.ts') ? specifier : `${specifier}.ts`)))}`,
  );
  const url = `data:text/javascript;base64,${Buffer.from(js).toString('base64')}`;
  modules.set(path, url);
  return url;
}
const {
  initialWorkspace,
  createNextPlanningTerm,
  emptyPlacement,
  yearLabel,
  validateWorkspace,
  assessTerm,
  candidateReasons,
  facultyLoad,
  matchTerm,
  reviewFingerprint,
  termIsReviewed,
} = await import(compiledUrl(resolve(root, 'lib/planning-workspace.ts')));
let checks = 0;
function check(label, run) {
  run();
  checks++;
  console.log(`PASS: ${label}`);
}
const faculty = (id, employmentType = 'PT', extra = {}) => ({
  facultyId: id,
  fullName: `Synthetic ${id}`,
  email: `${id}@example.test`,
  employmentType,
  maximumLevel: 'Bachelor',
  activeStatus: 'active',
  programs: ['Artificial Intelligence'],
  annualUsed: 0,
  approvedCourses: ['ITAI 1370', 'ITAI 3371'],
  notes: '',
  ...extra,
});
const section = (id, facultyId = null, extra = {}) => ({
  id,
  courseCode: 'ITAI 1370',
  number: id,
  enrollment: 10,
  equipment: '',
  facultyId,
  locked: false,
  placement: {
    ...emptyPlacement(),
    modality: 'Online Asynchronous',
    campus: 'Online',
  },
  ...extra,
});
function fixture(extraProfiles = []) {
  const w = initialWorkspace();
  w.rules.confirmed = true;
  w.rules.ftMinimum = { Fall: 0, Spring: 0, Summer: 0 };
  w.rules.ftMaximum = { Fall: 6, Spring: 6, Summer: 6 };
  w.rules.fttMinimum = { Fall: 0, Spring: 0, Summer: 0 };
  w.rules.fttMaximum = { Fall: 4, Spring: 4, Summer: 4 };
  w.rules.ptAnnualMax = 3;
  w.rules.ptTermMax = 2;
  w.terms = [
    ['fall', 'Fall', 2026],
    ['spring', 'Spring', 2027],
    ['summer', 'Summer', 2027],
    ['prior', 'Summer', 2026],
  ].map(([id, season, year]) => ({
    id,
    season,
    year,
    academicYear: yearLabel(season, year),
    sections: [],
    reviewedAt: null,
    reviewedFingerprint: null,
  }));
  w.terms[0].sections = [section('base', 'FT')];
  const profiles = [faculty('FT', 'FT'), ...extraProfiles];
  w.availability = profiles.map((p) => ({
    facultyId: p.facultyId,
    termId: 'fall',
    status: 'available',
    blockedDays: '',
    startTime: '',
    endTime: '',
    preferredModality: '',
    note: '',
  }));
  w.externalLoads = [];
  return { w, t: w.terms[0], profiles };
}
const outside = (w, facultyId, count, termId = 'fall') =>
  w.externalLoads.push({
    facultyId,
    termId,
    count,
    note: 'Synthetic outside load',
  });
const issuesFor = (f, id) =>
  assessTerm(f.w, f.t, f.profiles).filter((x) => x.facultyId === id);

check('New semesters continue chronologically with an empty draft', () => {
  const terms = [
    { season: 'Summer', year: 2027 },
    { season: 'Fall', year: 2026 },
    { season: 'Spring', year: 2027 },
  ];
  const next = createNextPlanningTerm(terms, 'next');
  assert.deepEqual(next, {
    id: 'next',
    season: 'Fall',
    year: 2027,
    academicYear: '2027-2028',
    sections: [],
    reviewedAt: null,
    reviewedFingerprint: null,
  });
});
check('Semester defaults wrap Fall to Spring and retain academic year', () => {
  const next = createNextPlanningTerm([{ season: 'Fall', year: 2027 }], 'next');
  assert.equal(`${next.season}/${next.year}`, 'Spring/2028');
  assert.equal(next.academicYear, '2027-2028');
});
check('Semester defaults wrap Summer to Fall and advance academic year', () => {
  const next = createNextPlanningTerm(
    [{ season: 'Summer', year: 2028 }],
    'next',
  );
  assert.equal(`${next.season}/${next.year}`, 'Fall/2028');
  assert.equal(next.academicYear, '2028-2029');
});
check('Semester defaults stop at the supported calendar-year boundary', () => {
  assert.throws(
    () => createNextPlanningTerm([{ season: 'Fall', year: 2100 }], 'next'),
    /Fall 2100/,
  );
});
check(
  'Adding a generated semester preserves saved terms and rejects duplicates',
  () => {
    const f = fixture();
    const before = structuredClone(f.w.terms);
    const generated = createNextPlanningTerm(f.w.terms, 'next');
    f.w.terms.push(generated);
    validateWorkspace(f.w);
    assert.deepEqual(f.w.terms.slice(0, before.length), before);
    f.w.terms.push({ ...generated, id: 'duplicate' });
    assert.throws(() => validateWorkspace(f.w), /Duplicate terms/);
  },
);
check('Semester controls remain global and writer-gated in the header', () => {
  const source = readFileSync(
    resolve(root, 'components/planning-console.tsx'),
    'utf8',
  );
  const header = source.slice(
    source.indexOf('<header'),
    source.indexOf('</header>'),
  );
  assert(header.includes('label="Planning term"'));
  assert(header.includes('Add semester'));
  assert(header.includes('{canWrite &&'));
  assert(!header.includes('{termPage &&'));
});

check('Baseline validated asynchronous assignment has no review issues', () => {
  const f = fixture();
  validateWorkspace(f.w);
  assert.deepEqual(assessTerm(f.w, f.t, f.profiles), []);
});
check(
  'PT outside-only term overload blocks approval without inventing an annual overload',
  () => {
    const f = fixture([faculty('PT')]);
    outside(f.w, 'PT', 3);
    validateWorkspace(f.w);
    assert.equal(facultyLoad(f.w, f.t, 'PT').termTotal, 3);
    const issues = issuesFor(f, 'PT');
    assert.equal(issues.length, 1);
    assert.equal(issues[0].severity, 'error');
    assert.match(issues[0].message, /term limit of 2/);
  },
);
check(
  'PT outside-only annual overload is checked across fall, spring, and summer',
  () => {
    const f = fixture([faculty('PT')]);
    outside(f.w, 'PT', 2);
    outside(f.w, 'PT', 2, 'spring');
    const issues = issuesFor(f, 'PT');
    assert.equal(issues.length, 1);
    assert.match(issues[0].message, /academic-year limit of 3/);
  },
);
check(
  'Annual overload remains visible in a term with zero local or outside work',
  () => {
    const f = fixture([faculty('PT')]);
    outside(f.w, 'PT', 2, 'spring');
    outside(f.w, 'PT', 2, 'summer');
    assert.match(issuesFor(f, 'PT')[0].message, /academic-year limit/);
  },
);
check('Four outside sections surface both PT cap violations', () => {
  const f = fixture([faculty('PT')]);
  outside(f.w, 'PT', 4);
  assert.equal(
    issuesFor(f, 'PT').filter((x) => x.severity === 'error').length,
    2,
  );
});
check(
  'FT and FTT outside-only term caps use their separate configured maximums',
  () => {
    for (const [employment, count, limit] of [
      ['FT', 7, 6],
      ['FTT', 5, 4],
    ]) {
      const f = fixture([faculty('OUT', employment)]);
      outside(f.w, 'OUT', count);
      assert.match(
        issuesFor(f, 'OUT')[0].message,
        new RegExp(`term limit of ${limit}`),
      );
    }
  },
);
check(
  'Inactive or needs-review status cannot hide existing PT outside workload',
  () => {
    for (const activeStatus of ['inactive', 'needs_review']) {
      const f = fixture([faculty('PT', 'PT', { activeStatus })]);
      outside(f.w, 'PT', 4);
      assert.equal(issuesFor(f, 'PT').length, 2);
    }
  },
);
check(
  'Unknown employment with outside work requests review rather than assuming a zero cap',
  () => {
    const f = fixture([faculty('UNKNOWN', 'Needs Review')]);
    outside(f.w, 'UNKNOWN', 1);
    const issues = issuesFor(f, 'UNKNOWN');
    assert.equal(issues.length, 1);
    assert.equal(issues[0].severity, 'review');
    assert.match(issues[0].message, /confirm employment status/);
  },
);
check('At-limit PT and FT outside work remains acceptable', () => {
  const f = fixture([faculty('PT'), faculty('OUT', 'FT')]);
  outside(f.w, 'PT', 2);
  outside(f.w, 'PT', 1, 'summer');
  outside(f.w, 'OUT', 6);
  assert.deepEqual(assessTerm(f.w, f.t, f.profiles), []);
});
check('Previous academic-year work does not consume this year’s PT cap', () => {
  const f = fixture([faculty('PT')]);
  outside(f.w, 'PT', 2);
  outside(f.w, 'PT', 4, 'prior');
  assert.equal(facultyLoad(f.w, f.t, 'PT').total, 2);
  assert.deepEqual(assessTerm(f.w, f.t, f.profiles), []);
});
check(
  'Mixed local/outside overloads keep section diagnostics without duplicate faculty errors',
  () => {
    const f = fixture([faculty('PT')]);
    f.t.sections.push(section('pt1', 'PT'));
    outside(f.w, 'PT', 2);
    outside(f.w, 'PT', 1, 'spring');
    const issues = assessTerm(f.w, f.t, f.profiles);
    assert.equal(issues.filter((x) => x.sectionId === 'pt1').length, 2);
    assert.equal(issuesFor(f, 'PT').length, 0);
  },
);
check(
  'Term limit applies jointly across programs, not once per program',
  () => {
    const p = faculty('PT', 'PT', {
      programs: ['Artificial Intelligence', 'Networking'],
      approvedCourses: ['ITAI 1370', 'ITCC 1414'],
    });
    const f = fixture([p]);
    f.t.sections.push(
      section('ai', 'PT'),
      section('network', 'PT', { courseCode: 'ITCC 1414' }),
    );
    assert.match(
      candidateReasons(f.w, f.t, section('new'), p).join(' '),
      /Term limit of 2/,
    );
  },
);
check(
  'Maximum teaching level and explicit course approval remain independent from employment',
  () => {
    const f = fixture();
    const bachelor = section('bachelor', null, { courseCode: 'ITAI 3371' });
    assert.deepEqual(candidateReasons(f.w, f.t, bachelor, faculty('PT')), []);
    assert(
      candidateReasons(
        f.w,
        f.t,
        bachelor,
        faculty('FULL', 'FT', { maximumLevel: 'Associate' }),
      ).some((x) => /Teaching-level/.test(x)),
    );
    assert(
      candidateReasons(
        f.w,
        f.t,
        bachelor,
        faculty('FULL', 'FT', { approvedCourses: [] }),
      ).some((x) => /Explicit course/.test(x)),
    );
  },
);
check(
  'Unconfirmed faculty and course information never silently grants assignment eligibility',
  () => {
    const f = fixture();
    f.w.courses.find((x) => x.code === 'ITAI 1370').status = 'review';
    assert(
      candidateReasons(
        f.w,
        f.t,
        section('new'),
        faculty('PT', 'PT', { activeStatus: 'needs_review' }),
      ).length >= 2,
    );
  },
);
check(
  'Matching respects annual outside loads, locks, and does not mutate the input',
  () => {
    const p = faculty('PT');
    const f = fixture([p]);
    f.t.sections[0].locked = true;
    f.t.sections.push(section('new'));
    outside(f.w, 'PT', 2, 'spring');
    outside(f.w, 'PT', 1, 'summer');
    const before = JSON.stringify(f.w);
    const matched = matchTerm(f.w, f.t.id, [p]);
    assert.equal(JSON.stringify(f.w), before);
    assert.equal(matched.terms[0].sections[0].facultyId, 'FT');
    assert.equal(matched.terms[0].sections[1].facultyId, null);
  },
);
check(
  'Unavailable status does not waive workload maximums; it only excuses minimum review',
  () => {
    const f = fixture([faculty('OUT', 'FT')]);
    f.w.rules.ftMinimum.Fall = 3;
    f.w.availability.forEach((x) => (x.status = 'unavailable'));
    outside(f.w, 'OUT', 7);
    assert(issuesFor(f, 'OUT').some((x) => x.severity === 'error'));
    assert(!issuesFor(f, 'OUT').some((x) => /required/.test(x.message)));
  },
);
check(
  'Faculty approvals and cross-term outside-load changes invalidate chair review',
  () => {
    const f = fixture();
    f.t.reviewedAt = '2026-10-09T00:00:00Z';
    f.t.reviewedFingerprint = reviewFingerprint(f.w, f.t, f.profiles);
    assert(termIsReviewed(f.w, f.t, f.profiles));
    outside(f.w, 'FT', 1, 'spring');
    assert(!termIsReviewed(f.w, f.t, f.profiles));
    f.w.externalLoads = [];
    f.profiles[0].approvedCourses = [];
    assert(!termIsReviewed(f.w, f.t, f.profiles));
  },
);
console.log(`Workspace safety verification passed: ${checks} groups.`);
