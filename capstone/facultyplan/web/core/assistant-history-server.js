import { buildHistoryEvidence, resolveHistoryInstructor, } from './assistant-history.js';
import { buildFacultyHistory, } from './faculty-history.js';
import { planningProfiles } from './planning-server.js';
import { getPilotDatabase } from './server-data.js';
async function fingerprint(value) {
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(value)));
    return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('');
}
/** The access scope is authoritative; request bodies never select a department. */
export async function readAssistantHistory(scope, question, selectedCourse) {
    const db = getPilotDatabase();
    const [profiles, collection] = await Promise.all([
        planningProfiles(scope),
        db
            .prepare("SELECT id, manifest_json FROM history_collections WHERE department_id = ? AND status = 'ready' ORDER BY created_at DESC, id DESC LIMIT 1")
            .bind(scope.department.id)
            .first(),
    ]);
    if (!collection)
        return buildHistoryEvidence([], null, question, selectedCourse);
    const [rows, intake] = await Promise.all([
        db
            .prepare('SELECT record_json FROM history_records WHERE collection_id = ? ORDER BY section_id')
            .bind(collection.id)
            .all(),
        db
            .prepare("SELECT source_json FROM data_intakes WHERE department_id = ? AND kind = 'faculty_history_links' AND json_extract(source_json, '$.status') = 'complete' AND json_extract(source_json, '$.datasetId') = ? AND json_extract(source_json, '$.collectionId') = ? ORDER BY created_at DESC, id DESC LIMIT 1")
            .bind(scope.department.id, scope.department.datasetId, collection.id)
            .first(),
    ]);
    const manifest = JSON.parse(collection.manifest_json);
    const sections = rows.results.map((row) => JSON.parse(row.record_json));
    if (sections.length !== manifest.summary.sectionCount ||
        new Set(sections.map((section) => section.id)).size !== sections.length)
        throw new Error('Incomplete history collection');
    let links = [];
    let linksAvailable = false;
    if (intake) {
        const saved = JSON.parse(intake.source_json);
        if (saved.schemaVersion !== 1 ||
            saved.status !== 'complete' ||
            saved.datasetId !== scope.department.datasetId ||
            saved.collectionId !== collection.id ||
            !Array.isArray(saved.links) ||
            !Array.isArray(saved.unlinked) ||
            saved.links.some((link) => !link ||
                typeof link !== 'object' ||
                Array.isArray(link) ||
                typeof link.sourceName !== 'string' ||
                !link.sourceName.trim() ||
                typeof link.facultyId !== 'string' ||
                !['normalized_name', 'user_confirmed'].includes(link.method)))
            throw new Error('Invalid saved history links');
        if (saved.manifestFingerprint === (await fingerprint(manifest))) {
            links = saved.links;
            linksAvailable = true;
        }
    }
    const linked = buildFacultyHistory(sections, profiles, links);
    const linkedByFaculty = new Map(linked.profiles.map((profile) => [profile.facultyId, profile]));
    const identities = profiles
        .filter((profile) => !profile.facultyId.startsWith('DEMO-') &&
        (profile.activeStatus !== 'inactive' ||
            Boolean(linkedByFaculty.get(profile.facultyId)?.aliases.length)))
        .map((profile) => ({
        facultyId: profile.facultyId,
        profileName: profile.fullName,
        sourceNames: linkedByFaculty.get(profile.facultyId)?.aliases ?? [],
    }));
    const instructor = resolveHistoryInstructor(question, identities, linksAvailable);
    return buildHistoryEvidence(sections, manifest, question, selectedCourse, undefined, instructor);
}
