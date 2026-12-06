import { emptyPlacement, } from './planning-workspace.js';
// Preserve the workbook's codes; a session code is not a delivery mode.
export function fieldValues(s, field) {
    return s.values[field] ?? [];
}
export function fieldText(s, field) {
    const values = fieldValues(s, field);
    return values.length ? values.map(String).join(' / ') : 'Not recorded';
}
export function hasConflict(s) {
    return s.issues.some((i) => i.severity === 'conflict');
}
export function snapshotIsCurrent(s, today = new Date().toISOString().slice(0, 10)) {
    const ends = fieldValues(s, 'End Date')
        .map(String)
        .filter((d) => /^\d{4}-\d\d-\d\d/.test(d));
    // Missing end dates cannot prove a snapshot is completed.
    return !ends.length || ends.some((d) => d.slice(0, 10) >= today);
}
export function historicalPatterns(sections, field) {
    const courses = new Map();
    for (const section of sections) {
        if (!section.courseCode)
            continue;
        courses.set(section.courseCode, [
            ...(courses.get(section.courseCode) ?? []),
            section,
        ]);
    }
    return [...courses]
        .map(([course, rows]) => {
        const counts = new Map();
        let missing = 0, conflicting = 0;
        for (const s of rows) {
            const values = fieldValues(s, field);
            if (!values.length)
                missing++;
            else if (values.length !== 1 ||
                s.issues.some((i) => i.field === field && i.severity === 'conflict'))
                conflicting++;
            else
                counts.set(String(values[0]), (counts.get(String(values[0])) ?? 0) + 1);
        }
        return {
            course,
            total: rows.length,
            usable: rows.length - missing - conflicting,
            missing,
            conflicting,
            counts: [...counts]
                .map(([value, count]) => ({ value, count }))
                .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value)),
            terms: new Set(rows.map((s) => `${s.term} ${s.year}`)).size,
        };
    })
        .sort((a, b) => a.course.localeCompare(b.course));
}
function termKey(value) {
    // Stable bounded identifier, not a security token. A collision is skipped, never overwritten.
    let hash = BigInt('14695981039346656037');
    for (const char of value)
        hash = BigInt.asUintN(64, (hash ^ BigInt(char.codePointAt(0))) * BigInt('1099511628211'));
    return hash.toString(16);
}
export function previewHistoryCopy(workspace, termId, sections) {
    const term = workspace.terms.find((t) => t.id === termId);
    const result = { additions: [], skipped: [] };
    const seen = new Set();
    for (const s of sections) {
        const course = workspace.courses.find((c) => c.code === s.courseCode);
        const id = `hist:${termKey(termId)}:${s.id}`;
        const number = `H-${s.crn}`;
        const identity = `${s.courseCode}/${number}`;
        let reason = '';
        if (!term)
            reason = 'Choose an existing destination term.';
        else if (!s.courseCode || !s.title)
            reason = 'Missing or conflicting course identity.';
        else if (!course || course.status !== 'included')
            reason =
                'Include this course in Courses & plans first; degree ownership needs chair review.';
        else if (hasConflict(s))
            reason = 'Conflicting source facts require review before planning reuse.';
        else if (workspace.terms.some((t) => t.sections.some((o) => o.id === id)) ||
            term.sections.some((o) => o.courseCode === s.courseCode &&
                (o.number === number || o.number === s.crn)) ||
            seen.has(identity))
            reason = 'Already present, or destination course/section number exists.';
        else if (term.sections.length + result.additions.length >= 200)
            reason = 'Destination reached the 200-section limit.';
        if (reason)
            result.skipped.push({ source: s, reason });
        else {
            seen.add(identity);
            result.additions.push({
                source: s,
                offering: {
                    id,
                    courseCode: s.courseCode,
                    number,
                    enrollment: 0,
                    equipment: '',
                    facultyId: null,
                    locked: false,
                    placement: emptyPlacement(),
                },
            });
        }
    }
    return result;
}
