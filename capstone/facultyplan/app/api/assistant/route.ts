import { readJsonBody } from '@/lib/request-body';
import { env } from 'cloudflare:workers';

import { databaseError, getPilotDatabase } from '@/lib/server-data';
import { requireAccess } from '@/lib/access';
import { planningProfiles } from '@/lib/planning-server';
import { readAssistantHistory } from '@/lib/assistant-history-server';
import {
  historyFallbackAnswer,
  isHistoryQuestion,
  type HistoryEvidence,
} from '@/lib/assistant-history';
import {
  assistantRequest,
  parseAssistantResponse,
  ruleBasedAssistantResponse,
} from '@/lib/assistant-model';

type AssistantContext = {
  selectedTerm?: string;
  hasLoadedSections?: boolean;
  dataSource?: string;
  patternSource?: string;
  assignedCount?: number;
  reviewCount?: number;
  unfilledCount?: number;
  assignmentConflictCount?: number;
  roomConflictCount?: number;
  activeSection?: {
    code?: string;
    status?: string;
    explanation?: string;
  };
  ptCapacity?: Array<{
    name?: string;
    priorTerms?: number;
    currentTerm?: number;
    total?: number;
    maximum?: number;
    remaining?: number;
    termMaximum?: number;
    termRemaining?: number;
    status?: string;
  }>;
  facultyProfiles?: Array<{
    name?: string;
    employmentType?: string;
    teachingLevel?: string;
    activeStatus?: string;
    programs?: string[];
    approvedCourses?: string[];
  }>;
  patternExamples?: string[];
  historicalPatterns?: Array<{
    courseCode?: string;
    observationCount?: number;
    terms?: string[];
    modality?: string;
    days?: string;
    campus?: string;
    room?: string;
    professor?: string;
  }>;
  degreePlans?: Array<{
    name?: string;
    award?: string;
    catalogYear?: string;
    catalogStatus?: string;
    totalCredits?: number;
    itaiCourseOptions?: number;
    itaiCourseCodes?: string[];
    includedItaiCredits?: number;
    needsReviewCredits?: number;
    excludedCredits?: number;
  }>;
};

type AssistantFacultyProfile = NonNullable<
  AssistantContext['facultyProfiles']
>[number];

function number(value: unknown, maximum = 1000) {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(0, Math.min(maximum, Math.trunc(value)))
    : 0;
}

function text(value: unknown, maximum = 500) {
  return typeof value === 'string'
    ? value
        .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, '[email omitted]')
        .trim()
        .slice(0, maximum)
    : '';
}

function safeContext(input: unknown): AssistantContext {
  const value =
    input && typeof input === 'object' && !Array.isArray(input)
      ? (input as AssistantContext)
      : {};
  return {
    selectedTerm: text(value.selectedTerm, 40),
    hasLoadedSections: value.hasLoadedSections === true,
    dataSource:
      'Current browser draft (not independently verified or necessarily saved)',
    patternSource: '',
    assignedCount: number(value.assignedCount),
    reviewCount: number(value.reviewCount),
    unfilledCount: number(value.unfilledCount),
    assignmentConflictCount: number(value.assignmentConflictCount),
    roomConflictCount: number(value.roomConflictCount),
    activeSection: {
      code: text(value.activeSection?.code, 40),
      status: text(value.activeSection?.status, 40),
      explanation: text(value.activeSection?.explanation, 800),
    },
    ptCapacity: (Array.isArray(value.ptCapacity) ? value.ptCapacity : [])
      .filter(
        (item) => item && typeof item === 'object' && !Array.isArray(item),
      )
      .filter(
        (item) =>
          typeof item.total === 'number' &&
          Number.isFinite(item.total) &&
          item.total >= 0 &&
          typeof item.currentTerm === 'number' &&
          Number.isFinite(item.currentTerm) &&
          item.currentTerm >= 0 &&
          item.total >= item.currentTerm,
      )
      .slice(0, 50)
      .map((item) => ({
        name: text(item.name, 160),
        priorTerms: number(item.priorTerms, 20),
        currentTerm: number(item.currentTerm, 20),
        total: number(item.total, 20),
        maximum: 3,
        remaining: Math.max(0, 3 - number(item.total, 20)),
        termMaximum: 2,
        termRemaining: Math.max(0, 2 - number(item.currentTerm, 20)),
        status:
          number(item.total, 20) >= 3 || number(item.currentTerm, 20) >= 2
            ? 'full'
            : 'available',
      })),
    facultyProfiles: (Array.isArray(value.facultyProfiles)
      ? value.facultyProfiles
      : []
    )
      .filter(
        (item) => item && typeof item === 'object' && !Array.isArray(item),
      )
      .slice(0, 100)
      .map((item) => ({
        name: text(item.name, 160),
        employmentType: text(item.employmentType, 30),
        teachingLevel: text(item.teachingLevel, 30),
        activeStatus: text(item.activeStatus, 30),
        programs: (Array.isArray(item.programs) ? item.programs : [])
          .slice(0, 10)
          .map((program) => text(program, 80))
          .filter(Boolean),
        approvedCourses: (Array.isArray(item.approvedCourses)
          ? item.approvedCourses
          : []
        )
          .slice(0, 100)
          .map((course) => text(course, 40))
          .filter(Boolean),
      }))
      .filter((item) => item.name),
    // Never accept client-authored historical evidence or source labels.
    patternExamples: [],
    historicalPatterns: [],
    degreePlans: (Array.isArray(value.degreePlans) ? value.degreePlans : [])
      .filter((item) => item && typeof item === 'object')
      .slice(0, 10)
      .map((item) => ({
        name: text(item.name, 160),
        award: text(item.award, 40),
        catalogYear: text(item.catalogYear, 40),
        catalogStatus: text(item.catalogStatus, 80),
        totalCredits: number(item.totalCredits, 500),
        itaiCourseOptions: number(item.itaiCourseOptions, 500),
        itaiCourseCodes: (Array.isArray(item.itaiCourseCodes)
          ? item.itaiCourseCodes
          : []
        )
          .slice(0, 50)
          .map((code) => text(code, 40))
          .filter(Boolean),
        includedItaiCredits: number(item.includedItaiCredits, 500),
        needsReviewCredits: number(item.needsReviewCredits, 500),
        excludedCredits: number(item.excludedCredits, 500),
      }))
      .filter((item) => item.name || item.award),
  };
}

async function rateLimited(subject: string) {
  const db = getPilotDatabase();
  const now = Math.floor(Date.now() / 60000);
  const row = await db
    .prepare(`INSERT INTO assistant_usage (subject, window_start, count)
    VALUES (?, ?, 1) ON CONFLICT(subject, window_start) DO UPDATE SET count = count + 1
    RETURNING count`)
    .bind(subject, now)
    .first<{ count: number }>();
  await db
    .prepare('DELETE FROM assistant_usage WHERE window_start < ?')
    .bind(now - 1440)
    .run();
  return !row || row.count > 10;
}

function isDegreePlanQuestion(question: string) {
  return /degree|curriculum|course.*plan|plan.*course|\ba\.?a\.?s\.?\b|\bb\.?a\.?t\.?\b/i.test(
    question,
  );
}

function isFacultyProfileQuestion(question: string) {
  return /faculty profile|professor profile|who.*teach|who.*bachelor|who.*associate|inactive|employment status/i.test(
    question,
  );
}

function matchingFacultyProfiles(
  question: string,
  profiles: AssistantFacultyProfile[],
) {
  const lower = question.toLowerCase();
  const wantsBachelor = /bachelor/.test(lower);
  const wantsAssociate = /associate/.test(lower);
  const courseMatch = lower.match(/\b[a-z]{2,8}\s*\d{3,5}[a-z]?\b/i);
  const courseCode = courseMatch
    ? courseMatch[0].toUpperCase().replace(/([A-Z])(?=\d)/, '$1 ')
    : '';
  const matches = profiles.filter((profile) => {
    if (profile.activeStatus !== 'active') return false;
    if (wantsBachelor && profile.teachingLevel !== 'Bachelor') return false;
    if (
      wantsAssociate &&
      !['Associate', 'Bachelor'].includes(profile.teachingLevel ?? '')
    ) {
      return false;
    }
    if (courseCode && !(profile.approvedCourses ?? []).includes(courseCode)) {
      return false;
    }
    return true;
  });
  return { courseCode, matches };
}

function previewAnswer(question: string, context: AssistantContext) {
  const lower = question.toLowerCase();
  const asksAboutHistory = /online|history|histor|pattern|usually|always/.test(
    lower,
  );
  const asksAboutFacultyProfiles = isFacultyProfileQuestion(lower);
  const asksAboutDegreePlans = isDegreePlanQuestion(lower);
  if (asksAboutDegreePlans) {
    const plans = context.degreePlans ?? [];
    if (!plans.length) {
      return 'No degree-plan summary was supplied to the assistant. Open Courses & plans to inspect the source and mappings; I will not infer a curriculum from the demo schedule.';
    }
    const wantsCourseList = /which|list|codes?|courses?\s+(?:are|in)/.test(
      lower,
    );
    const summaries = plans.map((plan) => {
      const title = plan.name || plan.award || 'Unnamed plan';
      const courseList =
        wantsCourseList && plan.itaiCourseCodes?.length
          ? ` Included codes: ${plan.itaiCourseCodes.join(', ')}.`
          : '';
      return `${title} (${plan.catalogStatus || 'verification not supplied'}): ${plan.itaiCourseOptions ?? 0} included course options, ${plan.includedItaiCredits ?? 0} included credits, ${plan.needsReviewCredits ?? 0} credits held for ownership review, and ${plan.excludedCredits ?? 0} excluded credits (${plan.totalCredits ?? 0} mapped credits).${courseList}`;
    });
    const catalogYears = Array.from(
      new Set(plans.map((plan) => plan.catalogYear).filter(Boolean)),
    );
    return `The current browser draft supplies these mappings${catalogYears.length ? ` (${catalogYears.join(', ')})` : ''}; I cannot independently verify them. ${summaries.join(' ')} Open Courses & plans for the course-by-course list and source details; items held for review are not treated as schedulable department courses.`;
  }
  if (
    !context.hasLoadedSections &&
    !asksAboutHistory &&
    !asksAboutFacultyProfiles
  ) {
    return `No sections are loaded for ${context.selectedTerm || 'the selected term'}, so I do not have current assignments, PT usage, or room conflicts to report. Choose a term with sections or load that term's section data first.`;
  }
  const pt = context.ptCapacity ?? [];
  if (/part.?time|\bpt\b|capacity|room.*year|full.*year/.test(lower)) {
    const available = pt.filter(
      (item) => (item.remaining ?? 0) > 0 && (item.termRemaining ?? 0) > 0,
    );
    const full = pt.filter((item) => (item.total ?? 0) >= 3);
    const termFull = pt.filter((item) => (item.currentTerm ?? 0) >= 2);
    const lines = available.map(
      (item) =>
        `${item.name}: ${item.total}/3 this academic year and ${item.currentTerm}/2 this term; up to ${Math.min(item.remaining ?? 0, item.termRemaining ?? 0)} more this term before other checks`,
    );
    return [
      available.length
        ? `PT professors with space under both limits in the current draft: ${lines.join('; ')}.`
        : 'No supplied PT workload record shows space under both the annual and term limits.',
      full.length
        ? `Full for the academic year: ${full.map((item) => item.name).join(', ')}.`
        : 'No PT professor is currently at the three-section cap.',
      termFull.length
        ? `At or above the two-section term cap: ${termFull.map((item) => item.name).join(', ')}.`
        : '',
      'These are unverified draft counts shared across all programs, not permission to assign. Missing sections or outside workload can change capacity. Explicit course approval, availability, and conflict checks still apply.',
    ].join(' ');
  }
  if (asksAboutFacultyProfiles) {
    const profiles = context.facultyProfiles ?? [];
    if (!profiles.length) {
      return 'No faculty profiles were supplied. Open Faculty profiles to add or review the roster; I will not infer qualifications from teaching history.';
    }
    const { courseCode, matches } = matchingFacultyProfiles(lower, profiles);
    if (!matches.length) {
      return `No active saved profile matches the requested recorded authorization${courseCode ? ` for ${courseCode}` : ''}. Open Faculty profiles to review the record; I will not infer an approval.`;
    }
    return `Active saved profiles matching that request: ${matches
      .map(
        (profile) =>
          `${profile.name} (${profile.employmentType}, ${profile.teachingLevel}, ${(profile.programs ?? []).join('/') || 'program not selected'})`,
      )
      .join(
        '; ',
      )}. These are stored profile approvals, not independently verified credentials. Open Faculty profiles to confirm; history alone never establishes qualification.`;
  }
  if (asksAboutHistory) {
    const normalizedQuestion = lower.replace(/[^a-z0-9]/g, '');
    const requestedCourse = (context.historicalPatterns ?? []).find((item) =>
      normalizedQuestion.includes(
        (item.courseCode ?? '').toLowerCase().replace(/[^a-z0-9]/g, ''),
      ),
    )?.courseCode;
    const selectedCourse = /this course|selected course/.test(lower)
      ? context.activeSection?.code
      : undefined;
    const courseFilter = requestedCourse || selectedCourse;
    const facts = (context.historicalPatterns ?? []).filter(
      (item) => !courseFilter || item.courseCode === courseFilter,
    );
    const field = /professor|instructor|teach/.test(lower)
      ? 'professor'
      : /classroom|\broom\b/.test(lower)
        ? 'room'
        : /campus/.test(lower)
          ? 'campus'
          : /\bday|monday|tuesday|wednesday|thursday|friday|week/.test(lower)
            ? 'days'
            : 'modality';
    const detailed = facts
      .map((item) => {
        const summary = item[field];
        return summary
          ? `${item.courseCode}: ${summary}; source terms ${item.terms?.join(', ') || 'not supplied'}`
          : '';
      })
      .filter(Boolean)
      .slice(0, 6);
    const examples = context.patternExamples ?? [];
    const evidence = detailed.length ? detailed : examples;
    return evidence.length
      ? `The selected history source (${context.patternSource || 'current evidence source'}) shows: ${evidence.join(' ')} Open History & patterns to inspect every count and source term. History is evidence only, not a qualification.`
      : 'No historical pattern facts were supplied. Import the Past Schedules sheet, then open History & patterns. I will not guess from missing semesters.';
  }
  if (/why|suggest|match|professor/.test(lower)) {
    return (
      context.activeSection?.explanation ||
      'Select a course in Faculty assignments so I can explain the current match. I will not invent a teaching qualification.'
    );
  }
  if (/room|classroom|overlap|conflict/.test(lower)) {
    const count = context.roomConflictCount ?? 0;
    return count
      ? `The current ${context.selectedTerm} draft has ${count} room or professor meeting conflict${count === 1 ? '' : 's'}. Open Rooms & delivery to see the affected sections.`
      : `No room or professor meeting overlaps are currently detected for ${context.selectedTerm}. Some physical sections may still need a real classroom; capacity and equipment are not loaded.`;
  }
  if (/missing|review|approve|issue|unfilled/.test(lower)) {
    return `For ${context.selectedTerm}: ${context.reviewCount} assignment${context.reviewCount === 1 ? '' : 's'} need chair review, ${context.unfilledCount} are unfilled, ${context.assignmentConflictCount} assignment conflicts are open, and ${context.roomConflictCount} placement conflicts are open. Qualifications and real room capabilities still require chair-confirmed data.`;
  }
  return `I can explain the selected match, PT academic-year capacity, room conflicts, and imported historical patterns for ${context.selectedTerm}. This preview is grounded in the current ${context.dataSource || 'demo data'} and will say when information is missing.`;
}

function displayInstructorName(value: unknown) {
  const raw = text(value, 160);
  if (!raw) return '';
  if (raw.includes(',')) {
    const [family, given = ''] = raw.split(',', 2).map((part) => part.trim());
    const first = given.split(/\s+/)[0];
    return [first, family].filter(Boolean).join(' ');
  }
  const words = raw.split(/\s+/);
  return words.length > 2 ? `${words[0]} ${words.at(-1)}` : raw;
}

function historyPreviewMain(evidence: HistoryEvidence, fullAnswer: string) {
  if (!evidence.available || !evidence.matches.sections) return fullAnswer;
  const detail = evidence.matches.sections === 1 ? evidence.details[0] : null;
  if (detail) {
    const instructorConflict = detail.issues.some(
      (issue) => issue.field === 'EmpName' && issue.severity === 'conflict',
    );
    const instructors = (detail.values.EmpName ?? [])
      .map(displayInstructorName)
      .filter(Boolean);
    if (instructorConflict && instructors.length > 1) {
      const count =
        instructors.length === 2 ? 'Two' : String(instructors.length);
      return `${count} instructors are listed: ${instructors.join(' and ')}. The file does not establish which assignment was final.`;
    }
  }
  if (
    evidence.scope.instructorScheduleQuestion &&
    evidence.scope.instructorResolution === 'matched'
  ) {
    const totalCodes =
      evidence.matches.courseCodesShown + evidence.matches.courseCodesOmitted;
    const mainCodeLimit =
      evidence.matches.conflictedSections ||
      evidence.matches.sectionsWithMissingFacts
        ? 4
        : 8;
    const mainCodes = evidence.matches.courseCodes.slice(0, mainCodeLimit);
    const termScope = evidence.scope.termYears.length
      ? evidence.scope.termYears.join(' and ')
      : 'the requested history scope';
    return `${evidence.scope.instructorProfileName} has ${evidence.matches.sections} imported schedule section${evidence.matches.sections === 1 ? '' : 's'} in ${termScope}. Course codes (${mainCodes.length}/${totalCodes}): ${mainCodes.join(', ') || 'not safely recorded'}${totalCodes > mainCodes.length ? '; see details' : ''}.${evidence.matches.conflictedSections ? ` ${evidence.matches.conflictedSections} section${evidence.matches.conflictedSections === 1 ? '' : 's'} have unresolved source conflicts.` : ''}${evidence.matches.sectionsWithMissingFacts ? ` ${evidence.matches.sectionsWithMissingFacts} section${evidence.matches.sectionsWithMissingFacts === 1 ? '' : 's'} have missing source facts.` : ''}`;
  }
  if (detail) {
    const missing = detail.issues.some((issue) => issue.severity === 'missing');
    const conflictFields = detail.issues
      .filter((issue) => issue.severity === 'conflict')
      .map((issue) => issue.field);
    return `CRN ${detail.crn} is one imported section with ${detail.meetingRecordCount} recorded meeting variant${detail.meetingRecordCount === 1 ? '' : 's'}${detail.meetingRecordCount > 1 ? ', not evidence of separate classes' : ''}.${conflictFields.length ? ` The source has unresolved conflicts in ${conflictFields.join(', ')}.` : ''}${missing ? ' Some source facts are missing.' : ''}`;
  }
  const omitted = evidence.limits.detailSectionsOmitted;
  return `Found ${evidence.matches.sections} matching unique sections. ${evidence.matches.conflictedSections} have unresolved conflicts and ${evidence.matches.sectionsWithMissingFacts} have missing facts.${omitted ? ` Only ${evidence.limits.detailSectionsShown} of ${evidence.matches.sections} section details are included.` : ''}`;
}

function previewMain(
  question: string,
  context: AssistantContext,
  fullAnswer: string,
) {
  const lower = question.toLowerCase();
  if (/part.?time|\bpt\b|capacity|room.*year|full.*year/.test(lower)) {
    if (!context.hasLoadedSections) return fullAnswer;
    const pt = context.ptCapacity ?? [];
    const available = pt.filter(
      (item) => (item.remaining ?? 0) > 0 && (item.termRemaining ?? 0) > 0,
    );
    const annualFull = pt.filter((item) => (item.total ?? 0) >= 3);
    const termFull = pt.filter((item) => (item.currentTerm ?? 0) >= 2);
    const namesOrCount = (items: typeof pt) => {
      const names = items
        .map((item) => item.name)
        .filter(Boolean)
        .join(', ');
      return items.length <= 3 && names.split(/\s+/).length <= 12
        ? names
        : `${items.length} supplied records`;
    };
    return [
      available.length
        ? `${available.length} supplied PT record${available.length === 1 ? '' : 's'} show space under both the three-section annual and two-section term limits.`
        : 'No supplied PT workload record shows space under both the three-section annual and two-section term limits.',
      annualFull.length
        ? `Full for the academic year: ${namesOrCount(annualFull)}.`
        : '',
      termFull.length
        ? `At the two-section term cap: ${namesOrCount(termFull)}.`
        : '',
    ]
      .filter(Boolean)
      .join(' ');
  }
  if (isFacultyProfileQuestion(lower)) {
    const { courseCode, matches } = matchingFacultyProfiles(
      lower,
      context.facultyProfiles ?? [],
    );
    if (!matches.length) return fullAnswer;
    const names = matches.map((profile) => profile.name).filter(Boolean);
    const listed = names.join(', ');
    return names.length <= 5 && listed.split(/\s+/).length <= 20
      ? `Recorded active profiles matching${courseCode ? ` ${courseCode}` : ' this request'}: ${listed}. These saved approvals are not independently verified credentials.`
      : `${matches.length} active saved profiles match${courseCode ? ` ${courseCode}` : ' this request'}. Their names and recorded approval fields are in the supporting details; the credentials are not independently verified.`;
  }
  const sentences = fullAnswer.match(/.*?[.!?](?=\s|$)|.+$/g) ?? [fullAnswer];
  const first = sentences[0]?.trim() ?? fullAnswer;
  if (first.split(/\s+/).length >= 45) return first;
  const critical = sentences
    .slice(1)
    .map((sentence) => sentence.trim())
    .find((sentence) =>
      /\b(no|not|cannot|conflict|missing|unknown|unverified|unsaved|omitted|only|limit|cap)\b/i.test(
        sentence,
      ),
    );
  return critical ? `${first} ${critical}` : first;
}

const responseHeaders = { 'Cache-Control': 'private, no-store' };

export async function POST(request: Request) {
  try {
    const scope = await requireAccess(request, 'read');
    if (await rateLimited(scope.user.id)) {
      return Response.json(
        { error: 'Please wait a moment before asking another question.' },
        { status: 429, headers: { ...responseHeaders, 'Retry-After': '60' } },
      );
    }

    const payload = await readJsonBody<{
      question?: unknown;
      context?: AssistantContext;
    }>(request, 64 * 1024, 'Question context is too large.');
    const question = text(payload.question, 1000);
    if (!question) {
      return Response.json(
        { error: 'Type a question first.' },
        { status: 400, headers: responseHeaders },
      );
    }
    const context = safeContext(payload.context ?? {});
    const historyQuestion = isHistoryQuestion(question);
    const [auditedHistory, profiles] = await Promise.all([
      historyQuestion
        ? readAssistantHistory(
            scope,
            question,
            context.activeSection?.code,
          )
        : Promise.resolve(null),
      historyQuestion ? Promise.resolve([]) : planningProfiles(scope),
    ]);
    const savedFacultyProfiles = profiles.map((p) => ({
      name: text(p.fullName, 160),
      employmentType: p.employmentType,
      teachingLevel: p.maximumLevel,
      activeStatus: p.activeStatus,
      programs: p.programs,
      approvedCourses: p.approvedCourses,
    }));
    // Qualification questions use saved department profiles, never client claims.
    context.facultyProfiles = savedFacultyProfiles;
    let fallback = auditedHistory
      ? historyFallbackAnswer(auditedHistory)
      : previewAnswer(question, context);
    const fallbackCitationIds = auditedHistory
      ? auditedHistory.citations.map((citation) => citation.id)
      : [];
    if (auditedHistory && fallbackCitationIds.length) {
      fallback += `\n\nBounded source examples: ${fallbackCitationIds.map((id) => `[${id}]`).join(' ')}. Aggregate counts use every scoped imported section, not only these displayed examples.`;
    }
    const fallbackResponse = ruleBasedAssistantResponse(fallback, {
      answer: auditedHistory
        ? historyPreviewMain(auditedHistory, fallback)
        : previewMain(question, context, fallback),
      detailTitle: auditedHistory
        ? 'Evidence and limits'
        : 'Supporting details',
      citationIds: fallbackCitationIds,
    });
    const apiKey = env.OPENAI_API_KEY?.trim();
    const sourceLabels = auditedHistory
      ? ['Imported workbook schedule records']
      : [
          'Current browser draft (may be unsaved)',
          'Saved department faculty profiles',
        ];
    const citations = auditedHistory?.citations ?? [];
    const warnings = auditedHistory?.warnings ?? [];
    const preview = (notice: string) =>
      Response.json(
        {
          answer: fallbackResponse.answer,
          details: fallbackResponse.details,
          citationIds: fallbackResponse.citationIds,
          mode: 'preview',
          sourceLabels,
          citations: citations.filter((citation) =>
            fallbackResponse.citationIds.includes(citation.id),
          ),
          warnings,
          notice,
        },
        { headers: responseHeaders },
      );

    if (!apiKey) {
      return preview(
        'Live OpenAI model not connected; showing rule-based help from available records.',
      );
    }

    let unavailableNotice =
      'Live AI was unavailable or its answer could not be verified; showing rule-based help instead.';
    try {
      const openAIResponse = await fetch(
        'https://api.openai.com/v1/responses',
        {
          method: 'POST',
          signal: AbortSignal.timeout(30_000),
          headers: {
            authorization: `Bearer ${apiKey}`,
            'content-type': 'application/json',
          },
          body: JSON.stringify(
            assistantRequest(
              env.OPENAI_MODEL?.trim() || 'gpt-6-astra',
              // History questions do not send an unrelated roster or browser draft.
              auditedHistory
                ? { auditedHistory }
                : {
                    browserDraft: { ...context, facultyProfiles: undefined },
                    savedFacultyProfiles,
                    workloadRules: {
                      ptAcademicYearMaximum: 3,
                      ptTermMaximum: 2,
                    },
                  },
              question,
            ),
          ),
        },
      );
      if (!openAIResponse.ok) {
        if ([401, 403].includes(openAIResponse.status))
          unavailableNotice =
            'Live AI access needs the administrator’s attention; showing rule-based help.';
        else if (openAIResponse.status === 429)
          unavailableNotice =
            'Live AI reached a usage or rate limit; showing rule-based help. Ask the administrator to check API billing and limits.';
        throw new Error('model request failed');
      }
      const { answer, details, citationIds } = parseAssistantResponse(
        await openAIResponse.json(),
        citations.map((c) => c.id),
      );
      if (
        auditedHistory?.scope.instructorScheduleQuestion &&
        auditedHistory.scope.instructorResolution === 'matched'
      ) {
        const mainCodes = auditedHistory.matches.courseCodes.slice(0, 8);
        const answerKey = answer.toUpperCase();
        const completeText = [
          answer,
          ...details.flatMap((detail) => [detail.title, detail.body]),
        ]
          .join('\n')
          .toUpperCase();
        if (
          mainCodes.some((code) => !answerKey.includes(code.toUpperCase())) ||
          auditedHistory.matches.courseCodes.some(
            (code) => !completeText.includes(code.toUpperCase()),
          )
        )
          throw new Error('model omitted grounded schedule courses');
      }
      return Response.json(
        {
          answer,
          details,
          citationIds,
          mode: 'live',
          sourceLabels,
          citations: citations.filter((c) => citationIds.includes(c.id)),
          warnings,
          notice:
            'OpenAI advice from the supplied facts; confirm important decisions in the source records. No assignments were changed.',
        },
        { headers: responseHeaders },
      );
    } catch {
      return preview(unavailableNotice);
    }
  } catch (error) {
    const response = databaseError(error);
    if (response.status >= 500)
      return Response.json(
        {
          error:
            'Assistant facts are temporarily unavailable. No records were changed. Please try again.',
        },
        { status: response.status, headers: responseHeaders },
      );
    response.headers.set('Cache-Control', responseHeaders['Cache-Control']);
    return response;
  }
}
