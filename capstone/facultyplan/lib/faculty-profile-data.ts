export const FACULTY_PROGRAMS = [
  'Artificial Intelligence',
  'Cybersecurity',
  'Networking',
] as const;

export type FacultyProgram = string;
export type FacultyEmploymentType = 'FT' | 'PT' | 'FTT' | 'Needs Review';
export type FacultyTeachingLevel = 'Associate' | 'Bachelor' | 'Needs Review';
export type FacultyActiveStatus = 'active' | 'inactive' | 'needs_review';

export type FacultyProfile = {
  facultyId: string;
  fullName: string;
  email: string;
  employmentType: FacultyEmploymentType;
  maximumLevel: FacultyTeachingLevel;
  activeStatus: FacultyActiveStatus;
  programs: FacultyProgram[];
  annualUsed: number;
  approvedCourses: string[];
  /** Server-sourced prohibitions and revoked approvals always override history. */
  prohibitedCourses?: string[];
  notes: string;
  updatedAt?: string;
  /** Opaque snapshot version required when updating a saved profile. */
  editVersion?: string;
};

export const DEMO_FACULTY_PROFILES: FacultyProfile[] = [
  {
    facultyId: 'DEMO-F01',
    fullName: 'Synthetic Faculty 01',
    email: '',
    employmentType: 'FT',
    maximumLevel: 'Bachelor',
    activeStatus: 'active',
    programs: ['Artificial Intelligence'],
    annualUsed: 0,
    approvedCourses: ['ITAI 1370', 'ITAI 1371', 'ITAI 3371'],
    notes: 'Fictional scheduling profile for the capstone demonstration.',
  },
  {
    facultyId: 'DEMO-F02',
    fullName: 'Synthetic Faculty 02',
    email: '',
    employmentType: 'FT',
    maximumLevel: 'Bachelor',
    activeStatus: 'active',
    programs: ['Networking', 'Cybersecurity'],
    annualUsed: 0,
    approvedCourses: ['ITCC 1414', 'ITCC 1444', 'ITNW 2335', 'ITSY 2401'],
    notes: 'Fictional scheduling profile for the capstone demonstration.',
  },
  {
    facultyId: 'DEMO-F03',
    fullName: 'Synthetic Faculty 03',
    email: '',
    employmentType: 'FT',
    maximumLevel: 'Bachelor',
    activeStatus: 'active',
    programs: ['Cybersecurity', 'Artificial Intelligence'],
    annualUsed: 0,
    approvedCourses: ['ITSY 1342', 'ITSY 2330', 'ITSY 2401', 'ITAI 4372'],
    notes: 'Fictional scheduling profile for the capstone demonstration.',
  },
  {
    facultyId: 'DEMO-F04',
    fullName: 'Synthetic Faculty 04',
    email: '',
    employmentType: 'FTT',
    maximumLevel: 'Associate',
    activeStatus: 'active',
    programs: ['Networking'],
    annualUsed: 0,
    approvedCourses: ['ITCC 1414', 'ITCC 1444', 'ITNW 2335'],
    notes: 'Fictional scheduling profile for the capstone demonstration.',
  },
  {
    facultyId: 'DEMO-F05',
    fullName: 'Synthetic Faculty 05',
    email: '',
    employmentType: 'PT',
    maximumLevel: 'Associate',
    activeStatus: 'active',
    programs: ['Artificial Intelligence'],
    annualUsed: 1,
    approvedCourses: ['ITAI 1370', 'ITAI 1371'],
    notes: 'Fictional scheduling profile for the capstone demonstration.',
  },
  {
    facultyId: 'DEMO-F06',
    fullName: 'Synthetic Faculty 06',
    email: '',
    employmentType: 'PT',
    maximumLevel: 'Associate',
    activeStatus: 'active',
    programs: ['Networking'],
    annualUsed: 1,
    approvedCourses: ['ITCC 1414', 'ITNW 2335'],
    notes: 'Fictional scheduling profile for the capstone demonstration.',
  },
  {
    facultyId: 'DEMO-F07',
    fullName: 'Synthetic Faculty 07',
    email: '',
    employmentType: 'PT',
    maximumLevel: 'Associate',
    activeStatus: 'active',
    programs: ['Cybersecurity'],
    annualUsed: 0,
    approvedCourses: ['ITSY 1342', 'ITSY 2330'],
    notes: 'Fictional scheduling profile for the capstone demonstration.',
  },
  {
    facultyId: 'DEMO-F08',
    fullName: 'Synthetic Faculty 08',
    email: '',
    employmentType: 'PT',
    maximumLevel: 'Bachelor',
    activeStatus: 'active',
    programs: ['Artificial Intelligence', 'Cybersecurity'],
    annualUsed: 1,
    approvedCourses: ['ITAI 3379', 'ITAI 4372'],
    notes: 'Fictional scheduling profile for the capstone demonstration.',
  },
];

export function normaliseCourseCode(value: string) {
  return value.trim().replace(/\s+/g, ' ').toUpperCase();
}

export function reconcileFacultyLocks(
  profiles: FacultyProfile[],
  locks: Record<string, string>,
) {
  const activeIds = new Set(
    profiles
      .filter((profile) => profile.activeStatus === 'active')
      .map((profile) => profile.facultyId),
  );
  const ptLimits = new Map(
    profiles
      .filter(
        (profile) =>
          profile.activeStatus === 'active' && profile.employmentType === 'PT',
      )
      .map((profile) => [
        profile.facultyId,
        Math.min(2, Math.max(0, 3 - profile.annualUsed)),
      ]),
  );
  const retainedCounts = new Map<string, number>();
  const reconciled: Record<string, string> = {};
  const removedSectionIds: string[] = [];

  for (const [sectionId, facultyId] of Object.entries(locks)) {
    const maximum = ptLimits.get(facultyId);
    const retained = retainedCounts.get(facultyId) ?? 0;
    if (
      !activeIds.has(facultyId) ||
      (maximum !== undefined && retained >= maximum)
    ) {
      removedSectionIds.push(sectionId);
      continue;
    }
    reconciled[sectionId] = facultyId;
    retainedCounts.set(facultyId, retained + 1);
  }

  return { locks: reconciled, removedSectionIds, activeIds };
}
