export type DegreePlanTerm = 'Fall' | 'Spring' | 'Summer';

export type CatalogCourse = {
  code: string;
  title: string;
  credits: number;
  level: 'Associate' | 'Bachelor';
};

export type DegreePlanRequirement = {
  planId: DegreePlanId;
  courseCode: string;
  year: 1 | 2 | 3 | 4;
  term: DegreePlanTerm;
  requirementType: 'required' | 'choose_one';
  choiceGroup?: string;
};

export type DegreePlanAuditItem = {
  id: string;
  planId: DegreePlanId;
  code: string;
  title: string;
  credits: number;
  year: 1 | 2 | 3 | 4;
  term: DegreePlanTerm;
  classification: 'needs_review' | 'excluded';
  reason: string;
};

export type DegreePlanId = 'ai-aas-2025-26' | 'ai-bat-2025-26';

export type DegreePlan = {
  id: DegreePlanId;
  program: 'Artificial Intelligence';
  award: 'A.A.S.' | 'B.A.T.';
  fullName: string;
  catalogYear: '2025-26';
  catalogStatus: 'Archived catalog';
  totalCredits: number;
  includedItaiCredits: number;
  needsReviewCredits: number;
  excludedCredits: number;
  sourceUrl: string;
  sourceNote: string;
};

export const ITAI_COURSES: CatalogCourse[] = [
  {
    code: 'ITAI 1370',
    title: 'Artificial Intelligence (A I) History, Theory, and Platforms',
    credits: 3,
    level: 'Associate',
  },
  {
    code: 'ITAI 1371',
    title: 'Introduction to Machine Learning',
    credits: 3,
    level: 'Associate',
  },
  {
    code: 'ITAI 1372',
    title: 'Artificial Intelligence (A I) in Cybersecurity',
    credits: 3,
    level: 'Associate',
  },
  {
    code: 'ITAI 1378',
    title: 'Computer Vision for Artificial Intelligence (A I)',
    credits: 3,
    level: 'Associate',
  },
  {
    code: 'ITAI 2275',
    title: 'Cooperative Education-Artificial Intelligence (A I)',
    credits: 2,
    level: 'Associate',
  },
  {
    code: 'ITAI 2277',
    title: 'Artificial Intelligence (A I) Resources & References',
    credits: 2,
    level: 'Associate',
  },
  {
    code: 'ITAI 2372',
    title: 'Artificial Intelligence (A I) Applications & Case Histories',
    credits: 3,
    level: 'Associate',
  },
  {
    code: 'ITAI 2373',
    title: 'Natural Language Processing (NLP)',
    credits: 3,
    level: 'Associate',
  },
  {
    code: 'ITAI 2374',
    title:
      'Robot Operating System & Platforms in Artificial Intelligence (A I)',
    credits: 3,
    level: 'Associate',
  },
  {
    code: 'ITAI 2376',
    title: 'Deep Learning in Artificial Intelligence (A I)',
    credits: 3,
    level: 'Associate',
  },
  {
    code: 'ITAI 2377',
    title: 'Data Science in Artificial Intelligence (A I)',
    credits: 3,
    level: 'Associate',
  },
  {
    code: 'ITAI 3371',
    title: 'Cloud Configurations & Resources for A.I.',
    credits: 3,
    level: 'Bachelor',
  },
  {
    code: 'ITAI 3374',
    title: 'On-Premises A.I. Hardware Platforms',
    credits: 3,
    level: 'Bachelor',
  },
  {
    code: 'ITAI 3375',
    title: 'Curating DATA for A.I. Optimization',
    credits: 3,
    level: 'Bachelor',
  },
  {
    code: 'ITAI 3377',
    title: 'A.I. at the Edge and IIOT Environments',
    credits: 3,
    level: 'Bachelor',
  },
  {
    code: 'ITAI 3378',
    title: 'Finance and Business A.I.',
    credits: 3,
    level: 'Bachelor',
  },
  {
    code: 'ITAI 3379',
    title: 'Artificial Intelligence in Robotics',
    credits: 3,
    level: 'Bachelor',
  },
  {
    code: 'ITAI 4370',
    title: 'A.I. 5/6G Communications & ORAN Networks',
    credits: 3,
    level: 'Bachelor',
  },
  {
    code: 'ITAI 4371',
    title: 'Digital Twins & Virtual Simulation in A.I.',
    credits: 3,
    level: 'Bachelor',
  },
  {
    code: 'ITAI 4372',
    title: 'A.I. Policies, Procedures and Governance',
    credits: 3,
    level: 'Bachelor',
  },
  {
    code: 'ITAI 4373',
    title: 'The New Nature of Work in A.I.',
    credits: 3,
    level: 'Bachelor',
  },
  {
    code: 'ITAI 4374',
    title: 'Neuroscience as a Model for A.I. Systems',
    credits: 3,
    level: 'Bachelor',
  },
  {
    code: 'ITAI 4375',
    title: 'Artificial Intelligence (A.I.) in Healthcare',
    credits: 3,
    level: 'Bachelor',
  },
  {
    code: 'ITAI 4376',
    title: 'A.I. Controls for Robotics',
    credits: 3,
    level: 'Bachelor',
  },
  {
    code: 'ITAI 4377',
    title: 'A.I. & Robotics Planning Cooperative Education',
    credits: 3,
    level: 'Bachelor',
  },
];

export const DEGREE_PLANS: DegreePlan[] = [
  {
    id: 'ai-aas-2025-26',
    program: 'Artificial Intelligence',
    award: 'A.A.S.',
    fullName: 'Artificial Intelligence, A.A.S.',
    catalogYear: '2025-26',
    catalogStatus: 'Archived catalog',
    totalCredits: 60,
    includedItaiCredits: 29,
    needsReviewCredits: 13,
    excludedCredits: 18,
    sourceUrl:
      'https://catalog.hccs.edu/preview_program.php?catoid=24&poid=10738&returnto=1674',
    sourceNote:
      'The complete three-page attachment was visually checked against the official HCC catalog page. Printed page 3 is blank.',
  },
  {
    id: 'ai-bat-2025-26',
    program: 'Artificial Intelligence',
    award: 'B.A.T.',
    fullName: 'Artificial Intelligence & Robotics, B.A.T.',
    catalogYear: '2025-26',
    catalogStatus: 'Archived catalog',
    totalCredits: 120,
    includedItaiCredits: 60,
    needsReviewCredits: 18,
    excludedCredits: 42,
    sourceUrl:
      'https://catalog.hccs.edu/preview_program.php?catoid=24&poid=11002&returnto=1692',
    sourceNote:
      'The uploaded PDF contains printed pages 3-4 only. Missing pages 1-2 were recovered and checked on the official HCC catalog page.',
  },
];

export const DEGREE_PLAN_REQUIREMENTS: DegreePlanRequirement[] = [
  {
    planId: 'ai-aas-2025-26',
    courseCode: 'ITAI 1370',
    year: 1,
    term: 'Fall',
    requirementType: 'required',
  },
  ...['ITAI 1371', 'ITAI 1372', 'ITAI 1378'].map(
    (courseCode) =>
      ({
        planId: 'ai-aas-2025-26',
        courseCode,
        year: 1,
        term: 'Spring',
        requirementType: 'required',
      }) satisfies DegreePlanRequirement,
  ),
  ...['ITAI 2374', 'ITAI 2373', 'ITAI 2372'].map(
    (courseCode) =>
      ({
        planId: 'ai-aas-2025-26',
        courseCode,
        year: 2,
        term: 'Fall',
        requirementType: 'required',
      }) satisfies DegreePlanRequirement,
  ),
  ...['ITAI 2377', 'ITAI 2376'].map(
    (courseCode) =>
      ({
        planId: 'ai-aas-2025-26',
        courseCode,
        year: 2,
        term: 'Spring',
        requirementType: 'required',
      }) satisfies DegreePlanRequirement,
  ),
  ...['ITAI 2275', 'ITAI 2277'].map(
    (courseCode) =>
      ({
        planId: 'ai-aas-2025-26',
        courseCode,
        year: 2,
        term: 'Spring',
        requirementType: 'choose_one',
        choiceGroup: 'AAS-SPRING-CHOICE',
      }) satisfies DegreePlanRequirement,
  ),
  {
    planId: 'ai-bat-2025-26',
    courseCode: 'ITAI 1370',
    year: 1,
    term: 'Fall',
    requirementType: 'required',
  },
  ...['ITAI 1371', 'ITAI 1378'].map(
    (courseCode) =>
      ({
        planId: 'ai-bat-2025-26',
        courseCode,
        year: 1,
        term: 'Spring',
        requirementType: 'required',
      }) satisfies DegreePlanRequirement,
  ),
  ...['ITAI 1372', 'ITAI 2372', 'ITAI 2373'].map(
    (courseCode) =>
      ({
        planId: 'ai-bat-2025-26',
        courseCode,
        year: 2,
        term: 'Fall',
        requirementType: 'required',
      }) satisfies DegreePlanRequirement,
  ),
  {
    planId: 'ai-bat-2025-26',
    courseCode: 'ITAI 2374',
    year: 2,
    term: 'Spring',
    requirementType: 'required',
  },
  ...['ITAI 3371', 'ITAI 3374', 'ITAI 3375'].map(
    (courseCode) =>
      ({
        planId: 'ai-bat-2025-26',
        courseCode,
        year: 3,
        term: 'Fall',
        requirementType: 'required',
      }) satisfies DegreePlanRequirement,
  ),
  ...['ITAI 3377', 'ITAI 3378', 'ITAI 3379'].map(
    (courseCode) =>
      ({
        planId: 'ai-bat-2025-26',
        courseCode,
        year: 3,
        term: 'Spring',
        requirementType: 'required',
      }) satisfies DegreePlanRequirement,
  ),
  ...['ITAI 4370', 'ITAI 4371', 'ITAI 4372', 'ITAI 4373'].map(
    (courseCode) =>
      ({
        planId: 'ai-bat-2025-26',
        courseCode,
        year: 4,
        term: 'Fall',
        requirementType: 'required',
      }) satisfies DegreePlanRequirement,
  ),
  ...['ITAI 4374', 'ITAI 4375'].map(
    (courseCode) =>
      ({
        planId: 'ai-bat-2025-26',
        courseCode,
        year: 4,
        term: 'Spring',
        requirementType: 'required',
      }) satisfies DegreePlanRequirement,
  ),
  ...['ITAI 4377', 'ITAI 4376'].map(
    (courseCode) =>
      ({
        planId: 'ai-bat-2025-26',
        courseCode,
        year: 4,
        term: 'Spring',
        requirementType: 'choose_one',
        choiceGroup: 'BAT-CAPSTONE-CHOICE',
      }) satisfies DegreePlanRequirement,
  ),
];

export const DEGREE_PLAN_AUDIT_ITEMS: DegreePlanAuditItem[] = [
  ...[
    ['EDUC 1300', 'Learning Framework', 3, 1, 'Fall', 'Institutional course'],
    ['MATH 1314', 'College Algebra', 3, 1, 'Fall', 'Mathematics'],
    ['ENGL 1301', 'Composition I', 3, 1, 'Fall', 'English'],
    [
      'XXXX #3##',
      'General Education Elective',
      3,
      1,
      'Fall',
      'Unspecified general education elective',
    ],
    [
      'XXXX #3##',
      'Humanities/Fine Arts Elective',
      3,
      2,
      'Fall',
      'Unspecified core elective',
    ],
    ['PHIL 1301', 'Introduction to Philosophy', 3, 2, 'Spring', 'Philosophy'],
  ].map(
    ([code, title, credits, year, term, reason], index) =>
      ({
        id: `AAS-EXCLUDED-${index + 1}`,
        planId: 'ai-aas-2025-26',
        code,
        title,
        credits,
        year,
        term,
        classification: 'excluded',
        reason,
      }) as DegreePlanAuditItem,
  ),
  ...[
    [
      'COSC 1436',
      'Programming Fundamentals I (Python)',
      4,
      1,
      'Spring',
      'Required technical course; department ownership is not established by the degree plan.',
    ],
    [
      'ITSC 1307',
      'UNIX Operating System I',
      3,
      1,
      'Summer',
      'Required technical course; confirm whether this chair schedules the ITSC prefix.',
    ],
    [
      'ITNW 1313',
      'Computer Virtualization',
      3,
      1,
      'Summer',
      'Required technical course; confirm whether this chair schedules the ITNW prefix.',
    ],
    [
      'ITSE 1346',
      'Database Theory and Design',
      3,
      2,
      'Fall',
      'Required technical course; confirm whether this chair schedules the ITSE prefix.',
    ],
  ].map(
    ([code, title, credits, year, term, reason], index) =>
      ({
        id: `AAS-REVIEW-${index + 1}`,
        planId: 'ai-aas-2025-26',
        code,
        title,
        credits,
        year,
        term,
        classification: 'needs_review',
        reason,
      }) as DegreePlanAuditItem,
  ),
  ...[
    ['EDUC 1300', 'Learning Framework', 3, 1, 'Fall', 'Institutional course'],
    ['MATH 1314', 'College Algebra', 3, 1, 'Fall', 'Mathematics'],
    ['ENGL 1301', 'Composition I', 3, 1, 'Fall', 'English'],
    ['PHIL 2303', 'Introduction to Formal Logic', 3, 1, 'Spring', 'Philosophy'],
    [
      'XXXX #3##',
      'Social & Behavioral Science Elective',
      3,
      2,
      'Fall',
      'Unspecified general education elective',
    ],
    ['GOVT 2305', 'Federal Government', 3, 2, 'Spring', 'Government'],
    ['ENGL 2311', 'Technical & Business Writing', 3, 3, 'Fall', 'English'],
    [
      'XXXX #3##',
      'Creative Arts Elective',
      3,
      3,
      'Fall',
      'Unspecified general education elective',
    ],
    ['GEOL 1305', 'Environmental Science (Lecture)', 3, 3, 'Spring', 'Geology'],
    [
      'BIOL 1308',
      'Biology for Non-Science Majors I (Lecture)',
      3,
      3,
      'Spring',
      'Biology',
    ],
    ['PHIL 2306', 'Introduction to Ethics', 3, 4, 'Fall', 'Philosophy'],
    [
      'HIST #3##',
      'American History Elective',
      3,
      4,
      'Fall',
      'History elective',
    ],
    [
      'HIST #3##',
      'American History Elective',
      3,
      4,
      'Spring',
      'History elective',
    ],
    ['GOVT 2306', 'Texas Government', 3, 4, 'Spring', 'Government'],
  ].map(
    ([code, title, credits, year, term, reason], index) =>
      ({
        id: `BAT-EXCLUDED-${index + 1}`,
        planId: 'ai-bat-2025-26',
        code,
        title,
        credits,
        year,
        term,
        classification: 'excluded',
        reason,
      }) as DegreePlanAuditItem,
  ),
  ...[
    [1, 'Spring'],
    [1, 'Spring'],
    [2, 'Fall'],
    [2, 'Spring'],
    [2, 'Spring'],
    [2, 'Spring'],
  ].map(
    ([year, term], index) =>
      ({
        id: `BAT-REVIEW-${index + 1}`,
        planId: 'ai-bat-2025-26',
        code: 'XXXX #3##',
        title: `Program Elective slot ${index + 1}`,
        credits: 3,
        year,
        term,
        classification: 'needs_review',
        reason:
          'The catalog does not name an eligible course. Do not create or schedule a placeholder course.',
      }) as DegreePlanAuditItem,
  ),
];

export const COURSE_BY_CODE = Object.fromEntries(
  ITAI_COURSES.map((course) => [course.code, course]),
);
