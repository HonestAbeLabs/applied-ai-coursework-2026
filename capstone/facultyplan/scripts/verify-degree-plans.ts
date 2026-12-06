import assert from 'node:assert/strict';

import {
  DEGREE_PLAN_AUDIT_ITEMS,
  DEGREE_PLAN_REQUIREMENTS,
  DEGREE_PLANS,
  ITAI_COURSES,
  type DegreePlanId,
  type DegreePlanRequirement,
} from '../lib/degree-plan-data.ts';

const expectedPlans: Record<
  DegreePlanId,
  {
    optionCount: number;
    completedPathCredits: number;
    needsReviewCredits: number;
    excludedCredits: number;
    totalCredits: number;
  }
> = {
  'ai-aas-2025-26': {
    optionCount: 11,
    completedPathCredits: 29,
    needsReviewCredits: 13,
    excludedCredits: 18,
    totalCredits: 60,
  },
  'ai-bat-2025-26': {
    optionCount: 21,
    completedPathCredits: 60,
    needsReviewCredits: 18,
    excludedCredits: 42,
    totalCredits: 120,
  },
};

const coursesByCode = new Map(
  ITAI_COURSES.map((course) => [course.code, course]),
);
const courseCodes = ITAI_COURSES.map((course) => course.code);

assert.equal(
  ITAI_COURSES.length,
  25,
  'The catalog must contain exactly 25 ITAI courses.',
);
assert.equal(
  new Set(courseCodes).size,
  25,
  'All 25 ITAI catalog course codes must be unique.',
);
assert.ok(
  courseCodes.every((code) => code.startsWith('ITAI ')),
  'Every included catalog course code must begin with "ITAI ".',
);

for (const requirement of DEGREE_PLAN_REQUIREMENTS) {
  assert.ok(
    requirement.courseCode.startsWith('ITAI '),
    `${requirement.planId} includes a non-ITAI requirement: ${requirement.courseCode}.`,
  );
  assert.ok(
    coursesByCode.has(requirement.courseCode),
    `${requirement.planId} references missing course ${requirement.courseCode}.`,
  );
}

function courseCredits(requirement: DegreePlanRequirement): number {
  const course = coursesByCode.get(requirement.courseCode);
  assert.ok(course, `Missing course data for ${requirement.courseCode}.`);
  return course.credits;
}

function completedPathCredits(requirements: DegreePlanRequirement[]): number {
  const requiredCredits = requirements
    .filter((requirement) => requirement.requirementType === 'required')
    .reduce((sum, requirement) => sum + courseCredits(requirement), 0);

  const choiceGroups = new Map<string, DegreePlanRequirement[]>();
  for (const requirement of requirements.filter(
    (item) => item.requirementType === 'choose_one',
  )) {
    assert.ok(
      requirement.choiceGroup,
      `${requirement.planId} ${requirement.courseCode} is choose-one but has no choice group.`,
    );
    const choices = choiceGroups.get(requirement.choiceGroup) ?? [];
    choices.push(requirement);
    choiceGroups.set(requirement.choiceGroup, choices);
  }

  const choiceCredits = [...choiceGroups.entries()].reduce(
    (sum, [groupName, choices]) => {
      assert.equal(
        choices.length,
        2,
        `Choose-one group ${groupName} must contain exactly two course options.`,
      );
      const credits = choices.map(courseCredits);
      assert.equal(
        new Set(credits).size,
        1,
        `Choose-one group ${groupName} must contain options with equal credits.`,
      );
      return sum + credits[0];
    },
    0,
  );

  return requiredCredits + choiceCredits;
}

for (const plan of DEGREE_PLANS) {
  const expected = expectedPlans[plan.id];
  assert.ok(
    expected,
    `No verification expectations are defined for ${plan.id}.`,
  );

  const requirements = DEGREE_PLAN_REQUIREMENTS.filter(
    (requirement) => requirement.planId === plan.id,
  );
  assert.equal(
    requirements.length,
    expected.optionCount,
    `${plan.award} must contain ${expected.optionCount} ITAI course options.`,
  );

  const pathCredits = completedPathCredits(requirements);
  assert.equal(
    pathCredits,
    expected.completedPathCredits,
    `${plan.award} completed ITAI path must total ${expected.completedPathCredits} credits.`,
  );

  const auditItems = DEGREE_PLAN_AUDIT_ITEMS.filter(
    (item) => item.planId === plan.id,
  );
  const needsReviewCredits = auditItems
    .filter((item) => item.classification === 'needs_review')
    .reduce((sum, item) => sum + item.credits, 0);
  const excludedCredits = auditItems
    .filter((item) => item.classification === 'excluded')
    .reduce((sum, item) => sum + item.credits, 0);

  assert.equal(needsReviewCredits, expected.needsReviewCredits);
  assert.equal(excludedCredits, expected.excludedCredits);
  assert.equal(
    pathCredits + needsReviewCredits + excludedCredits,
    expected.totalCredits,
  );
  assert.equal(plan.includedItaiCredits, pathCredits);
  assert.equal(plan.needsReviewCredits, needsReviewCredits);
  assert.equal(plan.excludedCredits, excludedCredits);
  assert.equal(plan.totalCredits, expected.totalCredits);

  process.stdout.write(
    `${plan.award}: ${requirements.length} ITAI options; ` +
      `${pathCredits} included + ${needsReviewCredits} review + ` +
      `${excludedCredits} excluded = ${plan.totalCredits} credits.\n`,
  );
}

assert.equal(
  DEGREE_PLAN_REQUIREMENTS.length,
  Object.values(expectedPlans).reduce((sum, plan) => sum + plan.optionCount, 0),
  'Every degree-plan requirement must belong to one of the verified plans.',
);

process.stdout.write('Degree plan verification passed.\n');
