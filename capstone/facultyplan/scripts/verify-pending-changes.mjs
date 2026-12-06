// Pure guard/readiness regression checks. Synthetic events only; no browser,
// network, faculty data, credentials, or database writes.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import ts from 'typescript';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
function load(relativePath) {
  const loaded = { exports: {} };
  const js = ts.transpileModule(
    readFileSync(resolve(root, relativePath), 'utf8'),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    },
  ).outputText;
  vm.runInNewContext(`(function(require,module,exports){${js}\n})`)(
    (specifier) => {
      assert.equal(specifier, 'react');
      return {
        useEffect() {
          throw new Error(
            'This test uses the pure coordinator, not React effects.',
          );
        },
      };
    },
    loaded,
    loaded.exports,
  );
  return loaded.exports;
}
const { createPendingChangesProtection, hasUnappliedChanges } = load(
  'lib/pending-changes.ts',
);
const { isMatchReady, needsMatchingReview } = load('lib/faculty-readiness.ts');
let checks = 0;
function check(name, fn) {
  fn();
  checks++;
  console.log(`PASS: ${name}`);
}
function harness(answer = false) {
  const target = new EventTarget();
  const prompts = [];
  const protection = createPendingChangesProtection(target, (message) => {
    prompts.push(message);
    return answer;
  });
  return {
    prompts,
    protection,
    event(type) {
      const event = new Event(type, { cancelable: true });
      if (type === 'beforeunload')
        Object.defineProperty(event, 'returnValue', {
          value: undefined,
          writable: true,
        });
      target.dispatchEvent(event);
      return event;
    },
  };
}

check(
  'Opening unchanged editors, closing them, or reverting edits is clean',
  () => {
    const editor = {
      kind: 'course',
      value: { code: 'TEST 1234', title: 'Original' },
      isNew: false,
    };
    const before = JSON.stringify(editor);
    assert.equal(hasUnappliedChanges(editor, before), false);
    assert.equal(hasUnappliedChanges(null, before), false);
    const edited = structuredClone(editor);
    edited.value.title = 'Edited';
    assert.equal(hasUnappliedChanges(edited, before), true);
    edited.value.title = 'Original';
    assert.equal(hasUnappliedChanges(edited, before), false);
    const availability = { status: 'review', note: '' };
    assert.equal(
      hasUnappliedChanges(
        { ...availability, note: 'Edit' },
        JSON.stringify(availability),
      ),
      true,
    );
  },
);
check('Clean state never prompts or blocks navigation', () => {
  const h = harness();
  const cleanup = h.protection.register({ dirty: false, label: 'profile' });
  for (const type of [
    'beforeunload',
    'facultyplan:before-department-change',
    'facultyplan:before-sign-out',
  ])
    assert.equal(h.event(type).defaultPrevented, false);
  assert.equal(h.prompts.length, 0);
  cleanup();
});
check(
  'Changed editor prompts on reload, department switch, and sign-out; rejection preserves protection',
  () => {
    const h = harness();
    const cleanup = h.protection.register({ dirty: true, label: 'profile' });
    assert.equal(h.event('beforeunload').defaultPrevented, true);
    assert.equal(
      h.event('facultyplan:before-department-change').defaultPrevented,
      true,
    );
    assert.equal(h.event('facultyplan:before-sign-out').defaultPrevented, true);
    assert.equal(h.event('beforeunload').defaultPrevented, true);
    assert.equal(h.prompts.length, 2);
    assert.match(h.prompts[0], /switch departments/);
    assert.match(h.prompts[1], /sign out/);
    cleanup();
  },
);
check(
  'Multiple draft owners produce one combined confirmation and independent cleanup',
  () => {
    const h = harness();
    const clearWorkspace = h.protection.register({
      dirty: true,
      label: 'workspace',
    });
    const clearProfile = h.protection.register({
      dirty: true,
      label: 'profile',
    });
    h.event('facultyplan:before-department-change');
    assert.equal(h.prompts.length, 1);
    assert.match(h.prompts[0], /workspace and profile/);
    clearWorkspace();
    assert.equal(h.event('beforeunload').defaultPrevented, true);
    clearProfile();
    assert.equal(h.event('beforeunload').defaultPrevented, false);
  },
);
check(
  'In-flight saves block account changes without a discard prompt and still warn on reload',
  () => {
    const h = harness(true);
    const messages = [];
    const cleanup = h.protection.register({
      dirty: false,
      saving: true,
      label: 'profile',
      onBlocked: (message) => messages.push(message),
    });
    assert.equal(
      h.event('facultyplan:before-department-change').defaultPrevented,
      true,
    );
    assert.equal(h.event('facultyplan:before-sign-out').defaultPrevented, true);
    assert.equal(h.event('beforeunload').defaultPrevented, true);
    assert.equal(h.prompts.length, 0);
    assert.equal(messages.length, 2);
    cleanup();
  },
);
check(
  'Accepting a switch/sign-out does not suppress warnings if its API later fails',
  () => {
    for (const type of [
      'facultyplan:before-department-change',
      'facultyplan:before-sign-out',
    ]) {
      const h = harness(true);
      const cleanup = h.protection.register({ dirty: true, label: 'profile' });
      assert.equal(h.event(type).defaultPrevented, false);
      // No committed event means the navigation request failed.
      assert.equal(h.event('beforeunload').defaultPrevented, true);
      cleanup();
    }
  },
);
check(
  'Only successful account changes suppress the final reload warning; new lifecycle resets suppression',
  () => {
    for (const type of [
      'facultyplan:department-change-committed',
      'facultyplan:sign-out-committed',
    ]) {
      const h = harness(true);
      const cleanup = h.protection.register({ dirty: true, label: 'profile' });
      h.event(type);
      assert.equal(h.event('beforeunload').defaultPrevented, false);
      cleanup();
      const clearNext = h.protection.register({
        dirty: true,
        label: 'next profile',
      });
      assert.equal(h.event('beforeunload').defaultPrevented, true);
      clearNext();
    }
  },
);
check(
  'Matching review includes active incomplete profiles, excludes inactive, and matches ready count predicate',
  () => {
    const complete = {
      activeStatus: 'active',
      employmentType: 'PT',
      maximumLevel: 'Bachelor',
      programs: ['Test program'],
      approvedCourses: ['TEST 1234'],
    };
    assert.equal(isMatchReady(complete), true);
    assert.equal(needsMatchingReview(complete), false);
    for (const change of [
      { approvedCourses: [] },
      { programs: [] },
      { maximumLevel: 'Needs Review' },
      { employmentType: 'Needs Review' },
      { activeStatus: 'needs_review' },
    ]) {
      const incomplete = { ...complete, ...change };
      assert.equal(isMatchReady(incomplete), false);
      assert.equal(needsMatchingReview(incomplete), true);
    }
    const inactive = {
      ...complete,
      activeStatus: 'inactive',
      approvedCourses: [],
    };
    assert.equal(isMatchReady(inactive), false);
    assert.equal(needsMatchingReview(inactive), false);
  },
);

console.log(`${checks} pending-change/readiness regression groups passed.`);
