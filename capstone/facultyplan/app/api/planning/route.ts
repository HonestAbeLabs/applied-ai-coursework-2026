import { readJsonBody } from '@/lib/request-body';
import { AccessError, requireAccess } from '@/lib/access';
import { env } from 'cloudflare:workers';
import { databaseError, getPilotDatabase } from '@/lib/server-data';
import { planningProfiles, readWorkspace } from '@/lib/planning-server';
import { readFacultyHistory } from '@/lib/faculty-history-server';
import {
  assessTerm,
  candidateReasons,
  draftCandidateReasons,
  optimizeTerm,
  summarizeMatch,
  reviewFingerprint,
  validateWorkspace,
  type MatchOptions,
  type MatchSummary,
} from '@/lib/planning-workspace';

function serializeWorkspace(workspace: unknown) {
  const serialized = JSON.stringify(workspace);
  // D1 caps the whole row at 2 MB; reserve room for IDs and revision metadata.
  if (new TextEncoder().encode(serialized).byteLength > 1_900_000) {
    throw new AccessError(
      413,
      'workspace_too_large',
      'This plan is too large to save. Download your draft, then remove older terms or shorten course and availability notes before saving again.',
    );
  }
  return serialized;
}

export async function GET(request: Request) {
  try {
    const scope = await requireAccess(request, 'read');
    const data = await readWorkspace(scope);
    const revision = new URL(request.url).searchParams.get('revision');
    if (revision) {
      const r = await getPilotDatabase()
        .prepare(
          'SELECT state_json, revision FROM planning_revisions WHERE id = ? AND workspace_id = ?',
        )
        .bind(revision, scope.department.workspaceId)
        .first<{ state_json: string; revision: number }>();
      if (!r)
        return Response.json(
          { error: 'Saved revision not found.' },
          { status: 404 },
        );
      return Response.json(
        { workspace: JSON.parse(r.state_json), revision: r.revision },
        { headers: { 'Cache-Control': 'private, no-store' } },
      );
    }
    const revisions = await getPilotDatabase()
      .prepare(
        'SELECT id, revision, reason, created_at FROM planning_revisions WHERE workspace_id = ? ORDER BY revision DESC LIMIT 20',
      )
      .bind(scope.department.workspaceId)
      .all();
    return Response.json(
      {
        ...data,
        revisions: revisions.results,
        aiConfigured: !!env.OPENAI_API_KEY,
      },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (e) {
    return databaseError(e);
  }
}

export async function PUT(request: Request) {
  try {
    const scope = await requireAccess(request, 'write');
    const body = await readJsonBody(
      request,
      2_500_000,
      'Workspace is too large. Export it and reduce the number of terms.',
    );
    const previewReoptimization = body.action === 'preview-reoptimization';
    let w;
    try {
      w = validateWorkspace(body.workspace);
    } catch (e) {
      return Response.json(
        { error: e instanceof Error ? e.message : 'Invalid workspace.' },
        { status: 400 },
      );
    }
    serializeWorkspace(w);
    const { workspace: previous, revision } = await readWorkspace(scope);
    if (body.revision !== revision)
      return Response.json(
        {
          error:
            'Another tab saved a newer version. Download your unsaved draft, then reload before saving again.',
        },
        { status: 409 },
      );
    if (body.action === 'review' && !scope.isOwner && scope.role !== 'chair')
      return Response.json(
        { error: 'Only a department chair can approve a term.' },
        { status: 403 },
      );
    const profiles = await planningProfiles(scope);
    if (
      body.action !== undefined &&
      body.action !== 'save' &&
      body.action !== 'review' &&
      body.action !== 'match' &&
      !previewReoptimization
    )
      return Response.json(
        { error: 'Unknown planning action.' },
        { status: 400 },
      );
    if (
      (body.action === 'review' ||
        body.action === 'match' ||
        previewReoptimization) &&
      !w.terms.some((t) => t.id === body.termId)
    )
      return Response.json(
        { error: 'Select an existing term.' },
        { status: 400 },
      );
    if (
      [...w.availability, ...w.externalLoads].some(
        (a) => !profiles.some((p) => p.facultyId === a.facultyId),
      )
    )
      return Response.json(
        {
          error:
            'Availability or outside work references an unknown professor. Update those records before saving.',
        },
        { status: 400 },
      );
    if (
      body.matchMode !== undefined &&
      body.matchMode !== 'approved' &&
      body.matchMode !== 'history'
    )
      return Response.json(
        {
          error:
            'Choose approved matching or history-supported draft matching.',
        },
        { status: 400 },
      );
    const needsHistory =
      ((body.action === 'match' || previewReoptimization) &&
        body.matchMode === 'history') ||
      w.terms.some((t) =>
        t.sections.some((s) => s.facultyId && s.assignmentBasis === 'history'),
      );
    const history = needsHistory
      ? await readFacultyHistory(scope, profiles)
      : null;
    const matchOptions: MatchOptions = {
      mode: body.matchMode === 'history' ? 'history' : 'approved',
      history: history?.profiles ?? [],
    };
    let matchSummary: MatchSummary | undefined;
    if (body.action === 'match' || previewReoptimization) {
      if (
        typeof body.termId !== 'string' ||
        !w.terms.some((t) => t.id === body.termId)
      )
        return Response.json(
          { error: 'Select an existing term.' },
          { status: 400 },
        );
      const beforeMatching = w;
      // Reassignment is available only through this explicit, non-saving
      // preview action. Never accept request-supplied bounds or solver options.
      const optimized = optimizeTerm(w, body.termId, profiles, {
        ...matchOptions,
        reassignUnlocked: previewReoptimization,
      });
      w = optimized.workspace;
      matchSummary = summarizeMatch(
        beforeMatching,
        w,
        body.termId,
        profiles,
        matchOptions,
      );
      matchSummary.optimization = optimized.optimization;
    }
    for (const t of w.terms) {
      const old = previous.terms.find((x) => x.id === t.id);
      for (const s of t.sections) {
        const prior = old?.sections.find((x) => x.id === s.id);
        const assignmentChanged =
          s.facultyId !== prior?.facultyId ||
          s.courseCode !== prior?.courseCode ||
          s.assignmentBasis !== prior?.assignmentBasis ||
          t.year !== old?.year ||
          t.season !== old?.season ||
          JSON.stringify(s.placement) !== JSON.stringify(prior?.placement);
        if (
          s.facultyId &&
          (assignmentChanged || s.assignmentBasis === 'history')
        ) {
          const p = profiles.find((p) => p.facultyId === s.facultyId);
          const strictReasons = p
            ? candidateReasons(w, t, s, p)
            : ['Unknown professor.'];
          // Never trust a client's 'history' label as authorization. Evidence is
          // loaded above from this department's verified, persisted link receipt.
          const reasons =
            p && s.assignmentBasis === 'history'
              ? draftCandidateReasons(w, t, s, p, history?.profiles ?? [])
              : strictReasons;
          if (reasons.length)
            return Response.json(
              { error: `${s.courseCode} ${s.number}: ${reasons.join(' ')}` },
              { status: 422 },
            );
          // Once the chair has genuinely supplied the missing authorizations,
          // a routine save can graduate the proposal without rerunning matching.
          if (!previewReoptimization && !strictReasons.length)
            s.assignmentBasis = 'approved';
        }
        if (!s.facultyId && !previewReoptimization) delete s.assignmentBasis;
      }
      // The optimizer invalidates the selected draft's review. A preview must
      // not rewrite unrelated term metadata or create a chair approval.
      if (previewReoptimization) continue;
      if (body.action === 'review' && t.id === body.termId) {
        const issues = assessTerm(w, t, profiles);
        if (issues.length)
          return Response.json(
            {
              error: `Resolve ${issues.length} review items before marking this term reviewed.`,
              issues,
            },
            { status: 422 },
          );
        t.reviewedAt = new Date().toISOString();
        t.reviewedFingerprint = reviewFingerprint(w, t, profiles);
      } else if (
        !old?.reviewedAt ||
        old.reviewedFingerprint !== reviewFingerprint(w, t, profiles)
      ) {
        t.reviewedAt = null;
        t.reviewedFingerprint = null;
      } else {
        t.reviewedAt = old.reviewedAt;
        t.reviewedFingerprint = old.reviewedFingerprint;
      }
    }
    const workspaceJson = serializeWorkspace(w);
    if (previewReoptimization)
      return Response.json(
        { workspace: w, revision, matchSummary, preview: true },
        { headers: { 'Cache-Control': 'private, no-store' } },
      );
    const db = getPilotDatabase();
    const reason =
      typeof body.reason === 'string'
        ? body.reason.slice(0, 200)
        : 'Workspace saved';
    const results = await db.batch([
      db
        .prepare(
          'INSERT INTO planning_revisions (id, revision, state_json, reason, workspace_id) SELECT ?, revision, state_json, ?, id FROM planning_workspace WHERE id = ? AND revision = ?',
        )
        .bind(
          crypto.randomUUID(),
          reason,
          scope.department.workspaceId,
          revision,
        ),
      db
        .prepare(
          'UPDATE planning_workspace SET state_json = ?, revision = revision + 1, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND revision = ?',
        )
        .bind(workspaceJson, scope.department.workspaceId, revision),
    ]);
    if (results[1].meta.changes !== 1)
      return Response.json(
        {
          error:
            'A newer version was saved while this request was running. Reload after downloading your draft.',
        },
        { status: 409 },
      );
    return Response.json({
      workspace: w,
      revision: revision + 1,
      updatedAt: new Date().toISOString(),
      ...(matchSummary ? { matchSummary } : {}),
    });
  } catch (e) {
    return databaseError(e);
  }
}
