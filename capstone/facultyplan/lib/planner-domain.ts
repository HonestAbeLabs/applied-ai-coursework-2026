export const PT_ACADEMIC_YEAR_MAXIMUM = 3;

export function termHasLoadedSections(
  selectedTerm: string,
  loadedTerms: readonly string[] = ['Fall 2026'],
) {
  return loadedTerms.includes(selectedTerm);
}

export type PlacementModality =
  | 'Needs Review'
  | 'In Person'
  | 'Online Synchronous'
  | 'Online Asynchronous'
  | 'Hybrid';

export type SectionPlacement = {
  modality: PlacementModality;
  campus: string;
  room: string;
  days: string;
  startTime: string;
  endTime: string;
  locked: boolean;
  origin: 'demo' | 'chair' | 'history';
};

export type PlacementSection = {
  id: string;
  code: string;
  title: string;
};

export type PlacementAssignment = {
  facultyId: string | null;
};

export type PlacementConflict = {
  sectionId: string;
  kind: 'room' | 'professor';
  message: string;
  otherSectionId: string;
};

export type PtCapacityStatus = {
  priorTerms: number;
  currentTerm: number;
  academicYearTotal: number;
  maximum: number;
  remaining: number;
  status: 'available' | 'full' | 'over_cap';
};

export function ptCapacity(
  priorTerms: number,
  currentTerm: number,
  maximum = PT_ACADEMIC_YEAR_MAXIMUM,
): PtCapacityStatus {
  const safePrior = Math.max(0, Math.trunc(priorTerms));
  const safeCurrent = Math.max(0, Math.trunc(currentTerm));
  const total = safePrior + safeCurrent;
  return {
    priorTerms: safePrior,
    currentTerm: safeCurrent,
    academicYearTotal: total,
    maximum,
    remaining: Math.max(0, maximum - total),
    status:
      total > maximum ? 'over_cap' : total === maximum ? 'full' : 'available',
  };
}

export function dayTokens(value: string) {
  const normalized = value
    .toLowerCase()
    .replace(/thursday|thurs|thu|th/g, ' r ')
    .replace(/tuesday|tues|tue/g, ' t ')
    .replace(/wednesday|weds|wed/g, ' w ')
    .replace(/monday|mon/g, ' m ')
    .replace(/friday|fri/g, ' f ')
    .replace(/saturday|sat/g, ' s ')
    .replace(/sunday|sun/g, ' u ')
    .replace(/\band\b/g, ' ')
    .replace(/[^a-z]+/g, ' ')
    .trim();

  if (!normalized || normalized.split(/\s+/).some((token) => !/^[mtwrfsu]+$/.test(token)))
    return new Set<string>();
  const tokens = new Set<string>();
  for (const token of normalized.split(/\s+/)) {
    if (/^[mtwrfsu]+$/.test(token)) {
      for (const character of token) tokens.add(character.toUpperCase());
    }
  }
  return tokens;
}

function minutes(value: string) {
  const match = value.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return hour * 60 + minute;
}

function overlaps(a: SectionPlacement, b: SectionPlacement) {
  const aDays = dayTokens(a.days);
  const bDays = dayTokens(b.days);
  if (![...aDays].some((day) => bDays.has(day))) return false;
  const aStart = minutes(a.startTime);
  const aEnd = minutes(a.endTime);
  const bStart = minutes(b.startTime);
  const bEnd = minutes(b.endTime);
  if ([aStart, aEnd, bStart, bEnd].some((value) => value === null))
    return false;
  return (
    (aStart as number) < (bEnd as number) &&
    (bStart as number) < (aEnd as number)
  );
}

function usesPhysicalRoom(placement: SectionPlacement) {
  return placement.modality === 'In Person' || placement.modality === 'Hybrid';
}

export function placementNeedsReview(placement: SectionPlacement) {
  if (placement.modality === 'Needs Review') return 'Choose a delivery mode.';
  if (usesPhysicalRoom(placement) && !placement.campus.trim()) {
    return 'Choose a campus.';
  }
  if (usesPhysicalRoom(placement) && !placement.room.trim()) {
    return 'Assign a classroom.';
  }
  if (
    placement.modality !== 'Online Asynchronous' &&
    (!placement.days.trim() || !placement.startTime || !placement.endTime)
  ) {
    return 'Add meeting days and times.';
  }
  if (
    placement.modality !== 'Online Asynchronous' &&
    dayTokens(placement.days).size === 0
  ) {
    return 'Use recognized meeting days, such as Mon/Wed, Tue/Thu, or Sat.';
  }
  const start = minutes(placement.startTime);
  const end = minutes(placement.endTime);
  if (start !== null && end !== null && start >= end) {
    return 'End time must be after start time.';
  }
  return null;
}

export function applyHistoricalPlacementSuggestion(
  current: SectionPlacement,
  suggestion: Partial<SectionPlacement>,
): SectionPlacement {
  const next: SectionPlacement = {
    ...current,
    ...suggestion,
    locked: false,
    origin: 'history',
  };

  if (
    next.modality === 'Online Synchronous' ||
    next.modality === 'Online Asynchronous'
  ) {
    next.campus = 'Online';
    next.room = '';
  }
  if (next.modality === 'Online Asynchronous') {
    next.days = '';
    next.startTime = '';
    next.endTime = '';
  }

  return next;
}

export function findPlacementConflicts(
  sections: PlacementSection[],
  placements: Record<string, SectionPlacement>,
  assignments: Record<string, PlacementAssignment>,
) {
  const conflicts: PlacementConflict[] = [];
  for (let leftIndex = 0; leftIndex < sections.length; leftIndex += 1) {
    for (
      let rightIndex = leftIndex + 1;
      rightIndex < sections.length;
      rightIndex += 1
    ) {
      const left = sections[leftIndex];
      const right = sections[rightIndex];
      const leftPlacement = placements[left.id];
      const rightPlacement = placements[right.id];
      if (
        !leftPlacement ||
        !rightPlacement ||
        !overlaps(leftPlacement, rightPlacement)
      ) {
        continue;
      }

      const sameRoom =
        usesPhysicalRoom(leftPlacement) &&
        usesPhysicalRoom(rightPlacement) &&
        Boolean(leftPlacement.room.trim()) &&
        leftPlacement.room.trim().toLowerCase() ===
          rightPlacement.room.trim().toLowerCase() &&
        leftPlacement.campus.trim().toLowerCase() ===
          rightPlacement.campus.trim().toLowerCase();
      if (sameRoom) {
        conflicts.push({
          sectionId: left.id,
          kind: 'room',
          otherSectionId: right.id,
          message: `${leftPlacement.room.trim()} overlaps with ${right.code}.`,
        });
        conflicts.push({
          sectionId: right.id,
          kind: 'room',
          otherSectionId: left.id,
          message: `${rightPlacement.room.trim()} overlaps with ${left.code}.`,
        });
      }

      const leftFaculty = assignments[left.id]?.facultyId;
      const rightFaculty = assignments[right.id]?.facultyId;
      if (leftFaculty && leftFaculty === rightFaculty) {
        conflicts.push({
          sectionId: left.id,
          kind: 'professor',
          otherSectionId: right.id,
          message: `Assigned professor overlaps with ${right.code}.`,
        });
        conflicts.push({
          sectionId: right.id,
          kind: 'professor',
          otherSectionId: left.id,
          message: `Assigned professor overlaps with ${left.code}.`,
        });
      }
    }
  }
  return conflicts;
}

export function defaultPlacement(
  meeting: string,
  period?: string,
): SectionPlacement {
  const [meetingPart = '', locationPart = ''] = meeting
    .split('·')
    .map((part) => part.trim());
  const range = meetingPart.match(/(\d{1,2}:\d{2})[–-](\d{1,2}:\d{2})/);
  const days = meetingPart.replace(/\d{1,2}:\d{2}.*$/, '').trim();
  const online = locationPart.toLowerCase().includes('online');
  const normalizedTime = (value: string | undefined) => {
    if (!value) return '';
    const [hour, minute] = value.split(':');
    let numericHour = Number(hour);
    if ((period === 'Afternoon' || period === 'Evening') && numericHour < 12) {
      numericHour += 12;
    }
    return `${String(numericHour).padStart(2, '0')}:${minute}`;
  };
  return {
    modality: online ? 'Online Synchronous' : 'In Person',
    campus: online ? 'Online' : locationPart,
    room: '',
    days,
    startTime: normalizedTime(range?.[1]),
    endTime: normalizedTime(range?.[2]),
    locked: false,
    origin: 'demo',
  };
}
