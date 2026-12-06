import assert from 'node:assert/strict';

import {
  applyHistoricalPlacementSuggestion,
  defaultPlacement,
  findPlacementConflicts,
  placementNeedsReview,
  ptCapacity,
  termHasLoadedSections,
  type SectionPlacement,
} from '../lib/planner-domain.ts';

assert.deepEqual(ptCapacity(1, 2), {
  priorTerms: 1,
  currentTerm: 2,
  academicYearTotal: 3,
  maximum: 3,
  remaining: 0,
  status: 'full',
});
assert.equal(ptCapacity(0, 2).remaining, 1);
assert.equal(ptCapacity(0, 0).status, 'available');
assert.equal(ptCapacity(0, 3).status, 'full');
assert.equal(ptCapacity(2, 2).status, 'over_cap');
assert.equal(termHasLoadedSections('Fall 2026'), true);
assert.equal(termHasLoadedSections('Spring 2027'), false);
assert.equal(
  defaultPlacement('W 6:00–8:50 · Online', 'Evening').startTime,
  '18:00',
);
assert.equal(
  defaultPlacement('W 6:00–8:50 · Online', 'Evening').endTime,
  '20:50',
);
assert.equal(
  defaultPlacement('TR 1:00–2:20 · Central', 'Afternoon').startTime,
  '13:00',
);

const base: SectionPlacement = {
  modality: 'In Person',
  campus: 'Central',
  room: 'C-101',
  days: 'Mon/Wed',
  startTime: '09:00',
  endTime: '10:20',
  locked: false,
  origin: 'chair',
};
const conflicts = findPlacementConflicts(
  [
    { id: 'S1', code: 'ITAI 1000', title: 'One' },
    { id: 'S2', code: 'ITSY 1000', title: 'Two' },
  ],
  {
    S1: base,
    S2: { ...base, startTime: '10:00', endTime: '11:20' },
  },
  {
    S1: { facultyId: 'F1' },
    S2: { facultyId: 'F1' },
  },
);
assert.equal(conflicts.filter((item) => item.kind === 'room').length, 2);
assert.equal(conflicts.filter((item) => item.kind === 'professor').length, 2);
assert.equal(
  placementNeedsReview({ ...base, room: '' }),
  'Assign a classroom.',
);
assert.equal(
  placementNeedsReview({ ...base, days: 'TBA' }),
  'Use recognized meeting days, such as Mon/Wed, Tue/Thu, or Sat.',
);
assert.equal(placementNeedsReview({ ...base, days: 'Tuesday/Thursday' }), null);
assert.equal(
  placementNeedsReview({
    ...base,
    modality: 'Online Asynchronous',
    campus: 'Online',
    room: '',
    days: '',
    startTime: '',
    endTime: '',
  }),
  null,
);
assert.deepEqual(
  applyHistoricalPlacementSuggestion(base, {
    modality: 'Online Asynchronous',
    campus: 'Central',
    room: 'C-101',
    days: 'Tue/Thu',
  }),
  {
    ...base,
    modality: 'Online Asynchronous',
    campus: 'Online',
    room: '',
    days: '',
    startTime: '',
    endTime: '',
    locked: false,
    origin: 'history',
  },
);

process.stdout.write('Planner domain verification passed.\n');
