import type { FacultyProfile } from './faculty-profile-data';
import type { HistorySection } from './history-data';

/** A reviewed identity link. It is not a qualification or a current assignment. */
export type HistoryFacultyLink = {
  sourceName: string;
  facultyId: string;
  method: 'normalized_name' | 'user_confirmed';
  note: string;
};
export type FacultyHistorySource = { file: string; sheet: string; row: number };
export type FacultyHistorySection = {
  sectionId: string;
  term: HistorySection['term'];
  year: number;
  crn: string;
  courseCode: string | null;
  title: string | null;
  instructorNames: string[];
  sources: FacultyHistorySource[];
  instructorConflict: boolean;
  currentOrFuture: boolean;
};
export type FacultyHistoryProfile = {
  facultyId: string;
  /** All distinct linked sections, including explicitly disputed source rows. */
  sectionCount: number;
  unambiguousSectionCount: number;
  instructorConflictSectionCount: number;
  /** Unambiguous 3000/4000-level schedule evidence, never a credential approval. */
  upperLevelSectionCount: number;
  aliases: string[];
  /** Distinct unambiguous course codes; disputed instructors are excluded. */
  courses: string[];
  courseCount: number;
  sections: FacultyHistorySection[];
};
export type FacultyHistoryUnlinked = {
  sourceName: string;
  sectionCount: number;
  reason: string;
};
export type FacultyHistorySummary = {
  totalProfiles: number;
  linkedProfiles: number;
  noHistoryProfiles: number;
  linkedSections: number;
  unambiguousLinkedSections: number;
  conflictedSections: number;
  sourceSections: number;
  unlinkedSections: number;
  missingInstructorSections: number;
  unlinkedNames: number;
};
export type FacultyHistoryResponse = {
  collectionId?: string | null;
  linkedAt?: string | null;
  profiles: FacultyHistoryProfile[];
  unlinked: FacultyHistoryUnlinked[];
  summary: FacultyHistorySummary;
};
export type FacultyHistoryLinkOptions = {
  /** Department-scoped, explicitly confirmed names supplied by the caller. */
  confirmedAliases?: { sourceName: string; email: string }[];
  deferredEmails?: string[];
};

function emailKey(value: string) {
  return value.trim().toLowerCase();
}

/** Comparison key only. Display and evidence retain the source spelling. */
export function facultyHistoryNameKey(value: string) {
  return value
    .normalize('NFKC')
    .trim()
    .toLocaleLowerCase('en-US')
    .replace(/\s+/g, ' ');
}

function letters(value: string) {
  return value
    .normalize('NFKC')
    .toLocaleLowerCase('en-US')
    .replace(/[\s.'’-]/g, '');
}

function emailName(email: string) {
  const local = emailKey(email).split('@')[0];
  const parts = local.split('.');
  if (parts.length !== 2) return null;
  const first = letters(parts[0]);
  const last = letters(parts[1].replace(/\d+$/, ''));
  if (!/^\p{L}{2,}$/u.test(first) || !/^\p{L}+$/u.test(last)) return null;
  return { first, last };
}

function instructorName(value: string) {
  const parts = value.trim().split(',');
  // Source is explicitly Last,First Middle. Do not guess a different name order.
  if (parts.length !== 2) return null;
  const first = letters(parts[1].trim().split(/\s+/)[0] ?? '');
  const last = letters(parts[0]);
  if (!/^\p{L}{2,}$/u.test(first) || !/^\p{L}+$/u.test(last)) return null;
  return { first, last };
}

function eligibleIdentityProfiles(profiles: FacultyProfile[]) {
  // Example IDs are excluded even if an old demonstration marked them active.
  return profiles.filter(
    (p) =>
      p.activeStatus !== 'inactive' &&
      !p.facultyId.startsWith('DEMO-') &&
      emailKey(p.email),
  );
}

function sectionKey(
  section: Pick<HistorySection, 'term' | 'year' | 'crn' | 'id'>,
) {
  return section.crn.trim()
    ? `${section.term}|${section.year}|${section.crn.trim()}`
    : `id:${section.id}`;
}

function namesForSection(section: HistorySection) {
  return [
    ...new Set(
      [
        ...(section.values.EmpName ?? []),
        ...section.observations.map((o) => o.values.EmpName),
      ]
        .filter((v): v is string => typeof v === 'string' && Boolean(v.trim()))
        .map((v) => v.trim()),
    ),
  ];
}

function sourceNames(sections: HistorySection[]) {
  const names = new Map<string, Set<string>>();
  for (const section of sections) {
    for (const name of namesForSection(section)) {
      const ids = names.get(name) ?? new Set<string>();
      ids.add(sectionKey(section));
      names.set(name, ids);
    }
  }
  return [...names].sort(([a], [b]) => a.localeCompare(b));
}

/** Offline proposal helper. The API must consume saved links, not run this on reads. */
export function proposeFacultyHistoryLinks(
  sections: HistorySection[],
  profiles: FacultyProfile[],
  options: FacultyHistoryLinkOptions = {},
) {
  const identityProfiles = eligibleIdentityProfiles(profiles);
  const deferred = new Set((options.deferredEmails ?? []).map(emailKey));
  const aliases = options.confirmedAliases ?? [];
  const links: HistoryFacultyLink[] = [];
  const unlinked: FacultyHistoryUnlinked[] = [];
  for (const [sourceName, ids] of sourceNames(sections)) {
    const nameKey = facultyHistoryNameKey(sourceName);
    const confirmations = aliases.filter(
      (a) => facultyHistoryNameKey(a.sourceName) === nameKey,
    );
    let candidates: FacultyProfile[] = [];
    let method: HistoryFacultyLink['method'] = 'normalized_name';
    let reason = 'No unique current roster identity matches this source name.';
    if (confirmations.length) {
      const emails = new Set(confirmations.map((a) => emailKey(a.email)));
      if (emails.size !== 1) {
        unlinked.push({
          sourceName,
          sectionCount: ids.size,
          reason: 'Conflicting identity confirmations require review.',
        });
        continue;
      }
      candidates = identityProfiles.filter((p) =>
        emails.has(emailKey(p.email)),
      );
      method = 'user_confirmed';
      reason =
        'The confirmed identity is not an available current roster profile.';
      if ([...emails].some((email) => deferred.has(email)))
        reason = 'Identity linking is deferred at the user’s request.';
    } else {
      const parsed = instructorName(sourceName);
      if (parsed) {
        candidates = identityProfiles.filter((p) => {
          const email = emailName(p.email);
          return email?.first === parsed.first && email.last === parsed.last;
        });
      }
      // Deferred source handles can exist without a imported faculty profile.
      const directDeferred = [...deferred].some((email) => {
        if (email.split('@')[0] === nameKey) return true;
        const emailParts = emailName(email);
        return (
          parsed &&
          emailParts?.first === parsed.first &&
          emailParts.last === parsed.last
        );
      });
      if (directDeferred) {
        unlinked.push({
          sourceName,
          sectionCount: ids.size,
          reason: 'Identity linking is deferred at the user’s request.',
        });
        continue;
      }
    }
    if (candidates.some((p) => deferred.has(emailKey(p.email)))) {
      unlinked.push({
        sourceName,
        sectionCount: ids.size,
        reason: 'Identity linking is deferred at the user’s request.',
      });
    } else if (candidates.length === 1) {
      links.push({
        sourceName,
        facultyId: candidates[0].facultyId,
        method,
        note:
          method === 'user_confirmed'
            ? 'User explicitly confirmed this source name and roster email are the same person.'
            : 'Unique exact first-name and surname match to roster email; middle names, surname separators and numeric email suffixes normalized. No fuzzy name substitutions.',
      });
    } else {
      unlinked.push({
        sourceName,
        sectionCount: ids.size,
        reason:
          candidates.length > 1
            ? 'Multiple current roster profiles match; identity confirmation is required.'
            : reason,
      });
    }
  }
  return {
    links,
    unlinked,
    summary: {
      sourceNames: links.length + unlinked.length,
      linkedNames: links.length,
      linkedProfiles: new Set(links.map((l) => l.facultyId)).size,
      unlinkedNames: unlinked.length,
    },
  };
}

/** Read model: applies only the department's persisted links and never approves anything. */
export function buildFacultyHistory(
  sections: HistorySection[],
  profiles: FacultyProfile[],
  links: HistoryFacultyLink[],
  asOfDate = new Date().toISOString().slice(0, 10),
): FacultyHistoryResponse {
  const profileIds = new Set(
    profiles
      .filter((p) => !p.facultyId.startsWith('DEMO-'))
      .map((p) => p.facultyId),
  );
  const linkCandidates = new Map<string, Set<string>>();
  for (const link of links) {
    if (!profileIds.has(link.facultyId)) continue;
    const key = facultyHistoryNameKey(link.sourceName);
    const ids = linkCandidates.get(key) ?? new Set<string>();
    ids.add(link.facultyId);
    linkCandidates.set(key, ids);
  }
  const resolvedLinks = new Map(
    [...linkCandidates]
      .filter(([, ids]) => ids.size === 1)
      .map(([name, ids]) => [name, [...ids][0]]),
  );
  const grouped = new Map<string, HistorySection[]>();
  for (const section of sections) {
    const key = sectionKey(section);
    grouped.set(key, [...(grouped.get(key) ?? []), section]);
  }
  const result: FacultyHistoryResponse = {
    profiles: profiles.map((p) => ({
      facultyId: p.facultyId,
      sectionCount: 0,
      unambiguousSectionCount: 0,
      instructorConflictSectionCount: 0,
      upperLevelSectionCount: 0,
      aliases: [],
      courses: [],
      courseCount: 0,
      sections: [],
    })),
    unlinked: [],
    summary: {
      totalProfiles: profiles.length,
      linkedProfiles: 0,
      noHistoryProfiles: 0,
      linkedSections: 0,
      unambiguousLinkedSections: 0,
      conflictedSections: 0,
      sourceSections: grouped.size,
      unlinkedSections: 0,
      missingInstructorSections: 0,
      unlinkedNames: 0,
    },
  };
  const profileResults = new Map(result.profiles.map((p) => [p.facultyId, p]));
  const unlinked = new Map<string, FacultyHistoryUnlinked>();
  for (const group of grouped.values()) {
    const first = group[0];
    const instructorNames = [...new Set(group.flatMap(namesForSection))].sort();
    const instructorConflict =
      new Set(instructorNames.map(facultyHistoryNameKey)).size > 1 ||
      group.some((s) =>
        s.issues.some(
          (i) => i.field === 'EmpName' && i.severity === 'conflict',
        ),
      );
    const codes = [
      ...new Set(
        group.map((s) => s.courseCode).filter((c): c is string => Boolean(c)),
      ),
    ];
    const codeConflict = group.some((s) =>
      s.issues.some(
        (i) =>
          ['Subject', 'Catalog', 'courseCode'].includes(i.field) &&
          i.severity === 'conflict',
      ),
    );
    const endDates = group
      .flatMap((s) => s.values['End Date'] ?? [])
      .map(String)
      .filter((v) => /^\d{4}-\d\d-\d\d/.test(v));
    const sourceMap = new Map<string, FacultyHistorySource>();
    for (const s of group)
      for (const o of s.observations) {
        const source = { file: o.file, sheet: o.sheet, row: o.row };
        sourceMap.set(JSON.stringify(source), source);
      }
    const section: FacultyHistorySection = {
      sectionId: first.id,
      term: first.term,
      year: first.year,
      crn: first.crn,
      courseCode: !codeConflict && codes.length === 1 ? codes[0] : null,
      title: first.title,
      instructorNames,
      sources: [...sourceMap.values()],
      instructorConflict,
      currentOrFuture:
        !endDates.length || endDates.some((d) => d.slice(0, 10) >= asOfDate),
    };
    const linkedIds = new Set<string>();
    for (const sourceName of instructorNames) {
      const facultyId = resolvedLinks.get(facultyHistoryNameKey(sourceName));
      if (facultyId) {
        linkedIds.add(facultyId);
        const profile = profileResults.get(facultyId)!;
        if (!profile.aliases.includes(sourceName))
          profile.aliases.push(sourceName);
      } else {
        const existing = unlinked.get(sourceName);
        unlinked.set(sourceName, {
          sourceName,
          sectionCount: (existing?.sectionCount ?? 0) + 1,
          reason:
            (linkCandidates.get(facultyHistoryNameKey(sourceName))?.size ?? 0) >
            1
              ? 'Conflicting saved identity links require review.'
              : 'No saved link to a profile in this department.',
        });
      }
    }
    if (instructorConflict) result.summary.conflictedSections++;
    if (!instructorNames.length) result.summary.missingInstructorSections++;
    if (linkedIds.size) {
      result.summary.linkedSections++;
      if (!instructorConflict) result.summary.unambiguousLinkedSections++;
    } else result.summary.unlinkedSections++;
    for (const facultyId of linkedIds) {
      const profile = profileResults.get(facultyId)!;
      profile.sections.push(section);
      profile.sectionCount++;
      if (instructorConflict) profile.instructorConflictSectionCount++;
      else {
        profile.unambiguousSectionCount++;
        if (section.courseCode) {
          if (!profile.courses.includes(section.courseCode))
            profile.courses.push(section.courseCode);
          if (/\b[34]\d{3}$/.test(section.courseCode))
            profile.upperLevelSectionCount++;
        }
      }
    }
  }
  for (const profile of result.profiles) {
    profile.aliases.sort();
    profile.courses.sort();
    profile.courseCount = profile.courses.length;
    profile.sections.sort(
      (a, b) =>
        b.year - a.year ||
        ['Fall', 'Summer', 'Spring'].indexOf(a.term) -
          ['Fall', 'Summer', 'Spring'].indexOf(b.term) ||
        a.crn.localeCompare(b.crn),
    );
  }
  result.unlinked = [...unlinked.values()].sort((a, b) =>
    a.sourceName.localeCompare(b.sourceName),
  );
  result.summary.unlinkedNames = result.unlinked.length;
  result.summary.linkedProfiles = result.profiles.filter(
    (p) => p.sectionCount > 0,
  ).length;
  result.summary.noHistoryProfiles =
    result.summary.totalProfiles - result.summary.linkedProfiles;
  return result;
}
