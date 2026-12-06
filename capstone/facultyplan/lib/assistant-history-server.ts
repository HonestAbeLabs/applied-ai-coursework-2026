import type { AccessContext } from './access';
import {
  buildHistoryEvidence,
  resolveHistoryInstructor,
} from './assistant-history';
import {
  buildFacultyHistory,
  type HistoryFacultyLink,
} from './faculty-history';
import type { HistoryManifest, HistorySection } from './history-data';
import { planningProfiles } from './planning-server';
import { getPilotDatabase } from './server-data';

async function fingerprint(value: unknown) {
  const bytes = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(JSON.stringify(value)),
  );
  return Array.from(new Uint8Array(bytes), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
}

/** The access scope is authoritative; request bodies never select a department. */
export async function readAssistantHistory(
  scope: AccessContext,
  question: string,
  selectedCourse?: string,
) {
  const db = getPilotDatabase();
  const [profiles, collection] = await Promise.all([
    planningProfiles(scope),
    db
      .prepare(
        "SELECT id, manifest_json FROM history_collections WHERE department_id = ? AND status = 'ready' ORDER BY created_at DESC, id DESC LIMIT 1",
      )
      .bind(scope.department.id)
      .first<{ id: string; manifest_json: string }>(),
  ]);
  if (!collection)
    return buildHistoryEvidence([], null, question, selectedCourse);

  const [rows, intake] = await Promise.all([
    db
      .prepare(
        'SELECT record_json FROM history_records WHERE collection_id = ? ORDER BY section_id',
      )
      .bind(collection.id)
      .all<{ record_json: string }>(),
    db
      .prepare(
        "SELECT source_json FROM data_intakes WHERE department_id = ? AND kind = 'faculty_history_links' AND json_extract(source_json, '$.status') = 'complete' AND json_extract(source_json, '$.datasetId') = ? AND json_extract(source_json, '$.collectionId') = ? ORDER BY created_at DESC, id DESC LIMIT 1",
      )
      .bind(
        scope.department.id,
        scope.department.datasetId,
        collection.id,
      )
      .first<{ source_json: string }>(),
  ]);
  const manifest = JSON.parse(collection.manifest_json) as HistoryManifest;
  const sections = rows.results.map(
    (row) => JSON.parse(row.record_json) as HistorySection,
  );
  if (
    sections.length !== manifest.summary.sectionCount ||
    new Set(sections.map((section) => section.id)).size !== sections.length
  )
    throw new Error('Incomplete history collection');

  let links: HistoryFacultyLink[] = [];
  let linksAvailable = false;
  if (intake) {
    const saved = JSON.parse(intake.source_json) as {
      schemaVersion?: unknown;
      status?: unknown;
      datasetId?: unknown;
      collectionId?: unknown;
      manifestFingerprint?: unknown;
      links?: unknown;
      unlinked?: unknown;
    };
    if (
      saved.schemaVersion !== 1 ||
      saved.status !== 'complete' ||
      saved.datasetId !== scope.department.datasetId ||
      saved.collectionId !== collection.id ||
      !Array.isArray(saved.links) ||
      !Array.isArray(saved.unlinked) ||
      saved.links.some(
        (link) =>
          !link ||
          typeof link !== 'object' ||
          Array.isArray(link) ||
          typeof (link as HistoryFacultyLink).sourceName !== 'string' ||
          !(link as HistoryFacultyLink).sourceName.trim() ||
          typeof (link as HistoryFacultyLink).facultyId !== 'string' ||
          !['normalized_name', 'user_confirmed'].includes(
            (link as HistoryFacultyLink).method,
          ),
      )
    )
      throw new Error('Invalid saved history links');
    if (saved.manifestFingerprint === (await fingerprint(manifest))) {
      links = saved.links as HistoryFacultyLink[];
      linksAvailable = true;
    }
  }

  const linked = buildFacultyHistory(sections, profiles, links);
  const linkedByFaculty = new Map(
    linked.profiles.map((profile) => [profile.facultyId, profile]),
  );
  const identities = profiles
    .filter(
      (profile) =>
        !profile.facultyId.startsWith('DEMO-') &&
        (profile.activeStatus !== 'inactive' ||
          Boolean(linkedByFaculty.get(profile.facultyId)?.aliases.length)),
    )
    .map((profile) => ({
      facultyId: profile.facultyId,
      profileName: profile.fullName,
      sourceNames: linkedByFaculty.get(profile.facultyId)?.aliases ?? [],
    }));
  const instructor = resolveHistoryInstructor(
    question,
    identities,
    linksAvailable,
  );
  return buildHistoryEvidence(
    sections,
    manifest,
    question,
    selectedCourse,
    undefined,
    instructor,
  );
}
