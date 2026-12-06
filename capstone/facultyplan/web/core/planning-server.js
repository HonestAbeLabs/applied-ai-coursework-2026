import { getPilotDatabase } from './server-data.js';
import { initialWorkspace, emptyWorkspace, } from './planning-workspace.js';
export async function planningProfiles(scope) {
    const db = getPilotDatabase();
    const [faculty, approvals] = await db.batch([
        db
            .prepare('SELECT * FROM faculty WHERE dataset_id = ?')
            .bind(scope.department.datasetId),
        db
            .prepare("SELECT faculty_id, course_code, approval_status FROM qualifications WHERE dataset_id = ? AND approval_status IN ('approved', 'prohibited', 'revoked')")
            .bind(scope.department.datasetId),
    ]);
    return faculty.results.map((r) => ({
        facultyId: String(r.faculty_id),
        fullName: String(r.full_name),
        email: String(r.email ?? ''),
        employmentType: r.employment_type,
        maximumLevel: r.maximum_level,
        activeStatus: r.active_status,
        programs: JSON.parse(String(r.programs_json ?? '[]')),
        annualUsed: Number(r.annual_used ?? 0),
        approvedCourses: approvals.results
            .filter((a) => a.faculty_id === r.faculty_id && a.approval_status === 'approved')
            .map((a) => String(a.course_code)),
        prohibitedCourses: approvals.results
            .filter((a) => a.faculty_id === r.faculty_id &&
            (a.approval_status === 'prohibited' ||
                a.approval_status === 'revoked'))
            .map((a) => String(a.course_code)),
        notes: String(r.notes ?? ''),
        updatedAt: String(r.updated_at),
    }));
}
export async function readWorkspace(scope) {
    const db = getPilotDatabase();
    await db
        .prepare('INSERT OR IGNORE INTO planning_workspace (id, revision, state_json, department_id) VALUES (?, 0, ?, ?)')
        .bind(scope.department.workspaceId, JSON.stringify(scope.department.isLegacy ? initialWorkspace() : emptyWorkspace()), scope.department.id)
        .run();
    const row = await db
        .prepare('SELECT revision, state_json, updated_at FROM planning_workspace WHERE id = ? AND department_id = ?')
        .bind(scope.department.workspaceId, scope.department.id)
        .first();
    if (!row)
        throw new Error('Planning workspace unavailable.');
    return {
        workspace: JSON.parse(row.state_json),
        revision: row.revision,
        updatedAt: row.updated_at,
    };
}
