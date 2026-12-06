import assert from 'node:assert/strict';

import {
  DEMO_FACULTY_PROFILES,
  normaliseCourseCode,
  reconcileFacultyLocks,
  type FacultyProfile,
} from '../lib/faculty-profile-data';

const ids = DEMO_FACULTY_PROFILES.map((profile) => profile.facultyId);
assert.equal(new Set(ids).size, ids.length, 'Demo faculty IDs must be unique.');
assert.equal(normaliseCourseCode('  itai   1370 '), 'ITAI 1370');

const partTime: FacultyProfile = {
  ...DEMO_FACULTY_PROFILES.find((profile) => profile.facultyId === 'DEMO-F05')!,
  annualUsed: 2,
};
const fullTime = DEMO_FACULTY_PROFILES.find(
  (profile) => profile.facultyId === 'DEMO-F01',
)!;
const locks = {
  'DEMO-S01': partTime.facultyId,
  'DEMO-S02': partTime.facultyId,
  'DEMO-S03': fullTime.facultyId,
  'DEMO-S04': fullTime.facultyId,
  'DEMO-S05': fullTime.facultyId,
};

const reducedCapacity = reconcileFacultyLocks([partTime, fullTime], locks);
assert.equal(reducedCapacity.locks['DEMO-S01'], partTime.facultyId);
assert.equal(
  reducedCapacity.locks['DEMO-S02'],
  undefined,
  'A second PT lock must be removed when only one annual slot remains.',
);
assert.deepEqual(reducedCapacity.removedSectionIds, ['DEMO-S02']);
assert.equal(
  Object.values(reducedCapacity.locks).filter(
    (facultyId) => facultyId === fullTime.facultyId,
  ).length,
  3,
  'FT locks should not be pruned by the PT rule.',
);

const atAnnualCap = reconcileFacultyLocks([{ ...partTime, annualUsed: 3 }], {
  'DEMO-S01': partTime.facultyId,
});
assert.deepEqual(atAnnualCap.locks, {});
assert.deepEqual(atAnnualCap.removedSectionIds, ['DEMO-S01']);

const inactive = reconcileFacultyLocks(
  [{ ...fullTime, activeStatus: 'inactive' }],
  { 'DEMO-S01': fullTime.facultyId },
);
assert.deepEqual(inactive.locks, {});
assert.equal(inactive.activeIds.has(fullTime.facultyId), false);

console.log(
  `Faculty profile verification passed for ${DEMO_FACULTY_PROFILES.length} fictional profiles.`,
);
