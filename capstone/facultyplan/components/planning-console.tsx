'use client';

import Link from 'next/link';
import { departmentFetch } from '@/lib/department-fetch';
import {
  hasUnappliedChanges,
  usePendingChangesProtection,
} from '@/lib/pending-changes';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Download,
  Save,
  Plus,
  Pencil,
  ShieldCheck,
  Building2,
  RotateCcw,
  AlertTriangle,
  Sparkles,
  Lock,
  Unlock,
  Printer,
  Database,
  LayoutDashboard,
  Users,
  SlidersHorizontal,
  Gauge,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import {
  NativeSelect,
  NativeSelectOption,
} from '@/components/ui/native-select';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from '@/components/ui/card';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet';
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@/components/ui/table';
import { FacultyProfilesTab } from '@/components/faculty-profiles-tab';
import { DegreePlansTab } from '@/components/degree-plans-tab';
import { HistoryWorkspace } from '@/components/history-workspace';
import { WorkspaceOverview } from '@/components/workspace-overview';
import { AccountBar } from '@/components/account-bar';
import './workspace-shell.css';
import { ScheduleWorkbookDialog } from '@/components/schedule-workbook-dialog';
import { MatchOptimizationSummary } from '@/components/match-optimization-summary';
import { ReoptimizationPreview } from '@/components/reoptimization-preview';
import { downloadScheduleWorkbook } from '@/lib/schedule-workbook';
import type {
  FacultyHistoryProfile,
  FacultyHistoryResponse,
} from '@/lib/faculty-history';
import { type PatternEvidenceSummary } from '@/components/pattern-insights-tab';
import {
  PlannerAssistant,
  type PlannerAssistantContext,
} from '@/components/planner-assistant';
import {
  FACULTY_PROGRAMS,
  type FacultyProfile,
} from '@/lib/faculty-profile-data';
import { type SectionPlacement } from '@/lib/planner-domain';
import {
  assessTerm,
  createNextPlanningTerm,
  csvForTerm,
  emptyPlacement,
  facultyLoad,
  rankedCandidates,
  SEASONS,
  termIsReviewed,
  termLabel,
  validateWorkspace,
  workloadBounds,
  yearLabel,
  type Workspace,
  type Course,
  type Offering,
  type Room,
  type Term,
  type Season,
  type Availability,
  type Plan,
  type MatchMode,
  type MatchSummary,
} from '@/lib/planning-workspace';

type Revision = {
  id: string;
  revision: number;
  reason: string;
  created_at: string;
};
type PlanningResponse = {
  workspace: Workspace;
  revision: number;
  revisions?: Revision[];
  aiConfigured?: boolean;
  matchSummary?: MatchSummary;
  preview?: boolean;
  error?: string;
};
type Editor =
  | { kind: 'course'; value: Course; isNew: boolean }
  | { kind: 'section'; value: Offering; isNew: boolean; count: number }
  | { kind: 'room'; value: Room; isNew: boolean }
  | { kind: 'term'; value: Term; isNew: boolean; copyFrom: string }
  | { kind: 'plan'; value: Plan; isNew: boolean }
  | null;
const id = () => crypto.randomUUID();
function download(name: string, value: unknown, mime = 'application/json') {
  const text =
    typeof value === 'string' ? value : JSON.stringify(value, null, 2);
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <label className="grid gap-1.5 text-sm font-medium">
      {label}
      {children}
      {hint && (
        <span className="text-sm font-normal text-muted-foreground">
          {hint}
        </span>
      )}
    </label>
  );
}
function Select({
  value,
  onChange,
  children,
  label,
  disabled = false,
}: {
  value: string;
  onChange: (v: string) => void;
  children: ReactNode;
  label?: string;
  disabled?: boolean;
}) {
  return (
    <NativeSelect
      aria-label={label}
      className="w-full"
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
    >
      {children}
    </NativeSelect>
  );
}
const Option = NativeSelectOption;
const WORKSPACE_PAGES = [
  { value: 'overview', label: 'Overview', icon: LayoutDashboard },
  { value: 'planner', label: 'Term planner', icon: CalendarDays },
  { value: 'faculty', label: 'Faculty profiles', icon: Users },
  { value: 'history', label: 'History', icon: Database },
  { value: 'courses', label: 'Courses & plans', icon: BookOpen },
  { value: 'workload', label: 'Workload', icon: Gauge },
  { value: 'rooms', label: 'Rooms', icon: Building2 },
  { value: 'settings', label: 'Settings', icon: SlidersHorizontal },
];
function Stat({
  label,
  value,
  detail,
}: {
  label: string;
  value: string | number;
  detail: string;
}) {
  return (
    <Card size="sm" className="fp-workspace-stat">
      <CardHeader>
        <CardDescription>{label}</CardDescription>
        <CardTitle className="text-3xl tabular-nums">{value}</CardTitle>
        <p className="text-sm text-muted-foreground">{detail}</p>
      </CardHeader>
    </Card>
  );
}
function Panel({
  title,
  description,
  children,
  action,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div>
          <CardTitle>{title}</CardTitle>
          {description && (
            <CardDescription className="mt-1.5 max-w-3xl">
              {description}
            </CardDescription>
          )}
        </div>
        {action}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

export function PlanningConsole({
  departmentName = 'Department',
  departmentId,
  isLegacy = false,
  canWrite = false,
  canReview = false,
}: {
  departmentName?: string;
  departmentId: string;
  isLegacy?: boolean;
  canWrite?: boolean;
  canReview?: boolean;
}) {
  const [w, setW] = useState<Workspace | null>(null),
    [profiles, setProfiles] = useState<FacultyProfile[]>([]),
    [revision, setRevision] = useState(0),
    [history, setHistory] = useState<Revision[]>([]);
  const [termId, setTermId] = useState('fall-2026'),
    [historySourceId, setHistorySourceId] = useState(''),
    [tab, setTab] = useState('overview'),
    [dirty, setDirty] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [loaded, setLoaded] = useState(false),
    [aiConfigured, setAiConfigured] = useState(false);
  const [editor, setEditor] = useState<Editor>(null),
    [editorFingerprint, setEditorFingerprint] = useState(''),
    [savingWorkspace, setSavingWorkspace] = useState(false),
    [editError, setEditError] = useState(''),
    [search, setSearch] = useState(''),
    [courseSearch, setCourseSearch] = useState(''),
    [courseStatus, setCourseStatus] = useState<'all' | Course['status']>('all'),
    [coursePage, setCoursePage] = useState(0),
    [program, setProgram] = useState('all'),
    [planFilter, setPlanFilter] = useState('all'),
    [selectedId, setSelectedId] = useState(''),
    [restorePreview, setRestorePreview] = useState<Workspace | null>(null);
  const [matchMode, setMatchMode] = useState<MatchMode>('history');
  const [optimizing, setOptimizing] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [reoptimization, setReoptimization] = useState<{
    beforeWorkspace: Workspace;
    workspace: Workspace;
    revision: number;
    termId: string;
    mode: MatchMode;
    profiles: FacultyProfile[];
    teachingHistory: FacultyHistoryProfile[];
    summary: MatchSummary;
  } | null>(null);
  const [matchResult, setMatchResult] = useState<{
    termId: string;
    summary: MatchSummary;
  } | null>(null);
  const [teachingHistory, setTeachingHistory] = useState<
    FacultyHistoryProfile[]
  >([]);
  const [historyError, setHistoryError] = useState('');
  const [exporting, setExporting] = useState(false);
  const [exportScope, setExportScope] = useState('current');
  const evidence: PatternEvidenceSummary = {
    sourceLabel:
      'Audited history is retrieved separately by the assistant server for this department.',
    examples: [],
    facts: [],
  };
  const [availabilityDraft, setAvailabilityDraft] =
    useState<Availability | null>(null);
  const [availabilityFingerprint, setAvailabilityFingerprint] = useState('');
  const [availabilityError, setAvailabilityError] = useState('');
  const editorDirty = hasUnappliedChanges(editor, editorFingerprint);
  const availabilityDirty = hasUnappliedChanges(
    availabilityDraft,
    availabilityFingerprint,
  );
  usePendingChangesProtection({
    dirty: dirty || editorDirty || availabilityDirty || !!reoptimization,
    saving: savingWorkspace,
    label: 'the planning draft or open editor',
    onBlocked: setError,
  });
  const courseDirectoryRef = useRef<HTMLDivElement>(null);
  const assignmentPanelRef = useRef<HTMLElement>(null);
  const sectionTriggerRef = useRef<HTMLButtonElement | null>(null);
  function chooseSection(sectionId: string, trigger: HTMLButtonElement) {
    sectionTriggerRef.current = trigger;
    setSelectedId(sectionId);
    requestAnimationFrame(() => {
      assignmentPanelRef.current?.focus({ preventScroll: true });
      assignmentPanelRef.current?.scrollIntoView({ block: 'start' });
    });
  }
  const editorErrorRef = useRef<HTMLDivElement>(null);
  const availabilityErrorRef = useRef<HTMLDivElement>(null);
  const load = useCallback(async () => {
    setBusy(true);
    setError('');
    try {
      const f = await departmentFetch('/api/faculty', { cache: 'no-store' });
      const fb = (await f.json()) as {
        profiles: FacultyProfile[];
        error?: string;
      };
      if (!f.ok) throw new Error(fb.error || 'Faculty could not be loaded.');
      const r = await departmentFetch('/api/planning', { cache: 'no-store' });
      const b = (await r.json()) as PlanningResponse;
      if (!r.ok) throw new Error(b.error || 'Workspace could not be loaded.');
      setProfiles(fb.profiles);
      setW(b.workspace);
      setRevision(b.revision);
      setHistory(b.revisions ?? []);
      setAiConfigured(b.aiConfigured === true);
      setDirty(false);
      setLoaded(true);
      try {
        const response = await departmentFetch('/api/faculty-history', {
          cache: 'no-store',
        });
        const report = (await response.json()) as FacultyHistoryResponse & {
          linkageAvailable?: boolean;
          linkageMessage?: string;
        };
        if (!response.ok || !report.linkageAvailable)
          throw new Error(
            report.linkageMessage ||
              'Teaching-history evidence is temporarily unavailable.',
          );
        setTeachingHistory(report.profiles);
        setHistoryError('');
      } catch (historyFailure) {
        setTeachingHistory([]);
        setHistoryError(
          historyFailure instanceof Error
            ? historyFailure.message
            : 'Teaching history could not be loaded.',
        );
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load.');
    } finally {
      setBusy(false);
    }
  }, []);
  useEffect(() => {
    queueMicrotask(() => void load());
  }, [load]);
  const programOptions = Array.from(
    new Set([
      ...(isLegacy ? FACULTY_PROGRAMS : []),
      departmentName,
      ...(w?.courses.map((c) => c.program) ?? []),
      ...(w?.plans.map((p) => p.program) ?? []),
      ...profiles.flatMap((p) => p.programs),
    ]),
  ).sort();
  const term = w?.terms.find((t) => t.id === termId) ?? w?.terms[0];
  const reoptimizationStale =
    !!reoptimization &&
    (reoptimization.beforeWorkspace !== w ||
      reoptimization.revision !== revision ||
      reoptimization.termId !== term?.id ||
      reoptimization.mode !== matchMode ||
      reoptimization.profiles !== profiles ||
      reoptimization.teachingHistory !== teachingHistory);
  const issues = useMemo(
    () => (w && term ? assessTerm(w, term, profiles) : []),
    [w, term, profiles],
  );
  const selected =
    term?.sections.find((s) => s.id === selectedId) ?? term?.sections[0];
  const ranked = useMemo(
    () =>
      w && term && selected
        ? rankedCandidates(w, term, selected, profiles, {
            mode: matchMode,
            history: teachingHistory,
          })
        : [],
    [w, term, selected, profiles, matchMode, teachingHistory],
  );
  const update = (fn: (draft: Workspace) => void) => {
    if (!w || busy || !canWrite) return;
    const n = structuredClone(w);
    fn(n);
    setW(n);
    setDirty(true);
    setMatchResult(null);
    setError('');
    setNotice('Unsaved changes. Save draft when ready.');
  };
  const save = async (
    action = 'save',
    replacement?: Workspace,
    reason = 'Draft saved',
  ) => {
    if (!w || !term || busy || !canWrite || (action === 'review' && !canReview))
      return false;
    if (editorDirty || availabilityDirty) {
      setError(
        'Apply or cancel your open editor before saving or running matching.',
      );
      return false;
    }
    setBusy(true);
    setSavingWorkspace(true);
    setOptimizing(action === 'match');
    setError('');
    try {
      const r = await departmentFetch('/api/planning', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          revision,
          workspace: replacement ?? w,
          action,
          termId: term.id,
          reason,
          matchMode,
        }),
      });
      const b = (await r.json()) as PlanningResponse;
      if (!r.ok)
        throw new Error(
          b.error || 'Save failed. Your edits are still on screen.',
        );
      setW(b.workspace);
      setRevision(b.revision);
      setDirty(false);
      setRestorePreview(null);
      setMatchResult(
        b.matchSummary ? { termId: term.id, summary: b.matchSummary } : null,
      );
      setNotice(
        action === 'match'
          ? b.matchSummary
            ? `${b.matchSummary.newlyAssigned} newly assigned · ${b.matchSummary.preservedAssignments} existing assignments kept · ${b.matchSummary.unassigned} left open. Draft saved; chair approval is separate.`
            : 'Draft matching saved. Review the assignments below.'
          : action === 'review'
            ? 'Term marked chair reviewed. Later changes will require a new review.'
            : 'Workspace saved. The previous version is available in Backups.',
      );
      // The PUT has committed. A failed auxiliary list refresh must never
      // report a failed save or leave an applied comparison open for retry.
      try {
        const h = await departmentFetch('/api/planning', { cache: 'no-store' });
        if (h.ok)
          setHistory(((await h.json()) as PlanningResponse).revisions ?? []);
      } catch {
        // Keep the existing revision list; Backups can refresh it later.
      }
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Save failed.');
      return false;
    } finally {
      setBusy(false);
      setSavingWorkspace(false);
      setOptimizing(false);
    }
  };
  const previewReoptimization = async () => {
    if (!w || !term || busy || !canWrite) return;
    if (editorDirty || availabilityDirty) {
      setError(
        'Apply or cancel your open editor before preparing a comparison.',
      );
      return;
    }
    setBusy(true);
    setPreviewing(true);
    setError('');
    try {
      const response = await departmentFetch('/api/planning', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'preview-reoptimization',
          workspace: w,
          revision,
          termId: term.id,
          matchMode,
        }),
      });
      const result = (await response.json()) as PlanningResponse;
      if (!response.ok)
        throw new Error(
          result.error ||
            'The comparison could not be prepared. Your draft is unchanged.',
        );
      if (
        !result.preview ||
        !result.matchSummary ||
        !result.workspace.terms.some((candidate) => candidate.id === term.id)
      )
        throw new Error(
          'No valid comparison was returned. Your draft is unchanged.',
        );
      setReoptimization({
        beforeWorkspace: w,
        workspace: result.workspace,
        revision: result.revision,
        termId: term.id,
        mode: matchMode,
        profiles,
        teachingHistory,
        summary: result.matchSummary,
      });
      setNotice('Comparison ready. Nothing has been saved.');
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : 'The comparison could not be prepared.',
      );
    } finally {
      setBusy(false);
      setPreviewing(false);
    }
  };
  const applyReoptimization = async () => {
    if (!reoptimization || reoptimizationStale || busy) return;
    const applied = await save(
      'save',
      reoptimization.workspace,
      'Re-optimized assignments after preview',
    );
    if (applied) {
      setReoptimization(null);
      setNotice(
        'Proposed assignments saved. The previous saved draft is available in Backups; chair approval remains separate.',
      );
    }
  };
  const openEditor = (e: Editor) => {
    if (!canWrite) return;
    setEditError('');
    setEditorFingerprint(JSON.stringify(e));
    setEditor(e);
  };
  const requestEditorClose = () => {
    if (
      editorDirty &&
      !window.confirm(
        'Discard the changes in this editor? They have not been applied to your draft.',
      )
    )
      return;
    setEditor(null);
    setEditError('');
  };
  const openAvailabilityEditor = (value: Availability) => {
    setAvailabilityFingerprint(JSON.stringify(value));
    setAvailabilityError('');
    setAvailabilityDraft(value);
  };
  const requestAvailabilityClose = () => {
    if (
      availabilityDirty &&
      !window.confirm(
        'Discard the unsaved availability changes? They have not been applied to your draft.',
      )
    )
      return;
    setAvailabilityDraft(null);
    setAvailabilityError('');
  };
  const changePlacement = (
    s: Offering,
    key: keyof SectionPlacement,
    value: string,
  ) => {
    const next = {
      ...s,
      placement: {
        ...s.placement,
        [key]: value,
        origin: 'chair' as const,
        locked: false,
      },
    };
    if (key === 'modality' && value.startsWith('Online')) {
      next.placement.campus = 'Online';
      next.placement.room = '';
      if (value === 'Online Asynchronous') {
        next.placement.days = '';
        next.placement.startTime = '';
        next.placement.endTime = '';
      }
    }
    return next;
  };
  const submitEditor = () => {
    if (!editor || !w || !term) return;
    try {
      const next = structuredClone(w);
      const t = next.terms.find((t) => t.id === term.id)!;
      let activatedTermId = '';
      let createdTermLabel = '';
      if (editor.kind === 'course') {
        const value = {
          ...editor.value,
          code: editor.value.code.trim().toUpperCase().replace(/\s+/g, ' '),
          title: editor.value.title.trim(),
        };
        if (editor.isNew) next.courses.push(value);
        else
          next.courses = next.courses.map((c) =>
            c.code === value.code ? value : c,
          );
      }
      if (editor.kind === 'plan') {
        if (editor.isNew) next.plans.push(editor.value);
        else
          next.plans = next.plans.map((p) =>
            p.id === editor.value.id ? editor.value : p,
          );
      }
      if (editor.kind === 'room') {
        if (editor.isNew) next.rooms.push(editor.value);
        else
          next.rooms = next.rooms.map((r) =>
            r.id === editor.value.id ? editor.value : r,
          );
      }
      if (editor.kind === 'term') {
        const value = structuredClone(editor.value);
        if (editor.isNew) {
          const source = next.terms.find((t) => t.id === editor.copyFrom);
          if (source)
            value.sections = source.sections.map((s) => ({
              ...s,
              id: id(),
              facultyId: null,
              locked: false,
              placement: { ...s.placement, locked: false },
            }));
          next.terms.push(value);
          createdTermLabel = termLabel(value);
        } else
          next.terms = next.terms.map((t) => (t.id === value.id ? value : t));
        activatedTermId = value.id;
      }
      if (editor.kind === 'section') {
        if (editor.isNew) {
          if (
            !Number.isInteger(editor.count) ||
            editor.count < 1 ||
            editor.count > 20
          )
            throw new Error('Create between 1 and 20 sections at a time.');
          const base = Number(editor.value.number);
          if (editor.count > 1 && !Number.isInteger(base))
            throw new Error(
              'Use a numeric section number when adding multiple sections.',
            );
          for (let i = 0; i < editor.count; i++)
            t.sections.push({
              ...structuredClone(editor.value),
              id: i === 0 ? editor.value.id : id(),
              number:
                editor.count === 1
                  ? editor.value.number
                  : String(base + i).padStart(3, '0'),
            });
        } else
          t.sections = t.sections.map((s) =>
            s.id === editor.value.id ? editor.value : s,
          );
      }
      validateWorkspace(next);
      setW(next);
      setDirty(true);
      if (activatedTermId) setTermId(activatedTermId);
      if (createdTermLabel) {
        setSelectedId('');
        setTab('planner');
      }
      setEditor(null);
      setNotice(
        createdTermLabel
          ? `${createdTermLabel} was added to this draft. Select Save draft to keep it.`
          : 'Change added to the draft. Save to keep it.',
      );
    } catch (e) {
      setEditError(e instanceof Error ? e.message : 'Check the form.');
      requestAnimationFrame(() => {
        editorErrorRef.current?.focus();
        editorErrorRef.current?.scrollIntoView({ block: 'nearest' });
      });
    }
  };
  const context: PlannerAssistantContext | undefined =
    w && term
      ? {
          selectedTerm: termLabel(term),
          hasLoadedSections: term.sections.length > 0,
          dataSource:
            'Chair planning workspace with provisional sample records',
          patternSource: evidence.sourceLabel,
          assignedCount: term.sections.filter((s) => s.facultyId).length,
          reviewCount: issues.filter((i) => i.severity === 'review').length,
          unfilledCount: term.sections.filter((s) => !s.facultyId).length,
          assignmentConflictCount: issues.filter((i) => i.severity === 'error')
            .length,
          roomConflictCount: issues.filter((i) =>
            i.message.includes('Classroom'),
          ).length,
          activeSection: {
            code: selected?.courseCode ?? '',
            status: selected?.facultyId ? 'Assigned draft' : 'Unfilled',
            explanation: selected
              ? `${selected.courseCode} section ${selected.number}. ${
                  issues
                    .filter((i) => i.sectionId === selected.id)
                    .map((i) => i.message)
                    .join(' ') ||
                  'Recorded course approval, workload and time rules pass.'
                }`
              : 'No selected section.',
          },
          ptCapacity: profiles
            .filter(
              (p) => p.employmentType === 'PT' && p.activeStatus === 'active',
            )
            .map((p) => {
              const l = facultyLoad(w, term, p.facultyId);
              return {
                name: p.fullName,
                priorTerms: l.elsewhere + l.external - l.externalCurrent,
                currentTerm: l.termTotal,
                total: l.total,
                maximum: 3,
                remaining: Math.max(0, 3 - l.total),
                status:
                  l.total > 3 || l.termTotal > 2
                    ? 'over_cap'
                    : l.total === 3 || l.termTotal === 2
                      ? 'full'
                      : 'available',
              };
            }),
          facultyProfiles: profiles.map((p) => ({
            name: p.fullName,
            employmentType: p.employmentType,
            teachingLevel: p.maximumLevel,
            activeStatus: p.activeStatus,
            programs: p.programs,
            approvedCourses: p.approvedCourses,
          })),
          patternExamples: evidence.examples,
          historicalPatterns: evidence.facts,
          degreePlans: w.plans.map((p) => {
            const courses = w.courses.filter((c) => c.planIds.includes(p.id));
            return {
              name: p.name,
              award: p.level,
              catalogYear: 'Chair workspace',
              catalogStatus: 'Editable prototype mapping',
              totalCredits: courses.reduce((n, c) => n + c.credits, 0),
              itaiCourseOptions: courses.filter((c) => c.status === 'included')
                .length,
              itaiCourseCodes: courses
                .filter((c) => c.status === 'included')
                .map((c) => c.code),
              includedItaiCredits: courses
                .filter((c) => c.status === 'included')
                .reduce((n, c) => n + c.credits, 0),
              needsReviewCredits: courses
                .filter((c) => c.status === 'review')
                .reduce((n, c) => n + c.credits, 0),
              excludedCredits: courses
                .filter((c) => c.status === 'excluded')
                .reduce((n, c) => n + c.credits, 0),
            };
          }),
        }
      : undefined;

  if (!w || !term)
    return (
      <main className="mx-auto max-w-3xl p-8">
        <h1 className="mb-4 text-2xl font-semibold">Faculty Planner</h1>
        {error ? (
          <Alert variant="destructive">
            <AlertTitle>Workspace could not be loaded</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : (
          <output>Loading your saved planning workspace…</output>
        )}
        <Button className="mt-4" disabled={busy} onClick={() => void load()}>
          Try again
        </Button>
      </main>
    );
  const reviewed = termIsReviewed(w, term, profiles);
  const workloadProfiles = profiles.filter(
    (profile) =>
      profile.activeStatus === 'active' &&
      profile.employmentType !== 'Needs Review',
  );
  const pendingWorkloadCount = profiles.filter(
    (profile) =>
      profile.activeStatus === 'needs_review' ||
      (profile.activeStatus === 'active' &&
        profile.employmentType === 'Needs Review'),
  ).length;
  const confirmedPtProfiles = workloadProfiles.filter(
    (profile) => profile.employmentType === 'PT',
  );
  const pendingPtCount = profiles.filter(
    (profile) =>
      profile.activeStatus === 'needs_review' &&
      profile.employmentType === 'PT',
  ).length;
  const filtered = term.sections.filter((s) => {
    const c = w.courses.find((c) => c.code === s.courseCode);
    return (
      (program === 'all' || c?.program === program) &&
      `${s.courseCode} ${c?.title} ${s.number}`
        .toLowerCase()
        .includes(search.toLowerCase())
    );
  });
  const courseStatusCounts = {
    all: w.courses.length,
    review: w.courses.filter((course) => course.status === 'review').length,
    included: w.courses.filter((course) => course.status === 'included').length,
    excluded: w.courses.filter((course) => course.status === 'excluded').length,
  };
  const filteredCourses = w.courses.filter(
    (course) =>
      (courseStatus === 'all' || course.status === courseStatus) &&
      (planFilter === 'all' ||
        (planFilter === 'unmapped'
          ? course.planIds.length === 0
          : course.planIds.includes(planFilter))) &&
      `${course.code} ${course.title} ${course.program}`
        .toLowerCase()
        .includes(courseSearch.trim().toLowerCase()),
  );
  const coursePageCount = Math.max(1, Math.ceil(filteredCourses.length / 20));
  const currentCoursePage = Math.min(coursePage, coursePageCount - 1);
  const visibleCourses = filteredCourses.slice(
    currentCoursePage * 20,
    currentCoursePage * 20 + 20,
  );
  const clearCourseFilters = () => {
    setCourseSearch('');
    setPlanFilter('all');
    setCourseStatus('all');
    setCoursePage(0);
  };
  const coursePlanNames = (course: Course) =>
    course.planIds
      .map((planId) => w.plans.find((plan) => plan.id === planId)?.name)
      .filter(Boolean)
      .join('; ') || 'Not mapped';
  const currentTerm = (n: Workspace) => n.terms.find((t) => t.id === term.id)!;
  const newCourse = (): Course => ({
    code: '',
    title: '',
    program: isLegacy ? 'Artificial Intelligence' : departmentName,
    level: 'Associate',
    credits: 3,
    planIds: [],
    status: 'review',
    notes: '',
  });
  const newTerm = (): Term => createNextPlanningTerm(w.terms, id());
  const openNewTermEditor = () => {
    if (busy || editorDirty || availabilityDirty || !canWrite) return;
    try {
      setError('');
      openEditor({
        kind: 'term',
        value: newTerm(),
        isNew: true,
        copyFrom: '',
      });
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'A new semester could not be started.',
      );
    }
  };
  const termPage = ['planner', 'workload', 'rooms'].includes(tab);
  const workspaceEditorPage = termPage || ['courses', 'settings'].includes(tab);
  const activeRankedCandidates = ranked.filter(
    (candidate) =>
      candidate.profile.activeStatus !== 'inactive' ||
      candidate.profile.facultyId === selected?.facultyId,
  );
  const eligibleCandidates = activeRankedCandidates.filter(
    (candidate) => candidate.reasons.length === 0,
  );
  const blockedCandidates = activeRankedCandidates.filter(
    (candidate) => candidate.reasons.length > 0,
  );

  return (
    <main data-department-id={departmentId} className="fp-workspace">
      <datalist id="department-programs">
        {programOptions.map((p) => (
          <option key={p} value={p}>
            {p}
          </option>
        ))}
      </datalist>
      <a href="#workspace-content" className="fp-skip-link">
        Skip to workspace
      </a>
      <Tabs
        className="fp-workspace-layout"
        orientation="vertical"
        value={tab}
        onValueChange={(v) => {
          setTab(String(v));
          setSearch('');
        }}
      >
        <aside className="fp-workspace-rail" aria-label="Department navigation">
          <AccountBar variant="sidebar">
            <TabsList aria-label="Workspace pages" className="fp-workspace-nav">
              {WORKSPACE_PAGES.map(({ value, label, icon: Icon }) => (
                <TabsTrigger
                  key={value}
                  value={value}
                  className="fp-workspace-nav-item"
                >
                  <Icon className="size-4" aria-hidden="true" />
                  {label}
                </TabsTrigger>
              ))}
            </TabsList>
          </AccountBar>
        </aside>
        <div className="fp-workspace-body">
          <header className="fp-workspace-toolbar">
            <div className="fp-workspace-location">
              <h1>
                {WORKSPACE_PAGES.find((page) => page.value === tab)?.label ??
                  'Workspace'}
              </h1>
              <p>
                {canWrite
                  ? departmentName
                  : `${departmentName} · View-only access`}
              </p>
            </div>
            <div className="fp-workspace-term-actions print:hidden">
              <div className="min-w-36 flex-1 sm:flex-none [&_select]:min-h-11">
                <Select
                  label="Planning term"
                  value={term.id}
                  disabled={busy || editorDirty || availabilityDirty}
                  onChange={(v) => {
                    setTermId(v);
                    setSelectedId('');
                  }}
                >
                  {w.terms.map((t) => (
                    <Option key={t.id} value={t.id}>
                      {termLabel(t)}
                    </Option>
                  ))}
                </Select>
              </div>
              {canWrite && (
                <Button
                  variant="outline"
                  className="min-h-11"
                  disabled={busy || editorDirty || availabilityDirty}
                  onClick={openNewTermEditor}
                >
                  <Plus />
                  Add semester
                </Button>
              )}
              {(workspaceEditorPage || dirty) && (
                <Button
                  className="min-h-11"
                  disabled={busy || !dirty || !canWrite}
                  onClick={() => void save()}
                >
                  <Save />
                  {previewing
                    ? 'Preparing comparison…'
                    : busy
                      ? 'Saving…'
                      : 'Save draft'}
                </Button>
              )}
            </div>
          </header>
          <div
            id="workspace-content"
            className="fp-workspace-content"
            tabIndex={-1}
          >
            <div className="fp-workspace-mobile-nav print:hidden">
              <Field label="Workspace page">
                <Select
                  label="Workspace page"
                  value={tab}
                  onChange={(value) => {
                    setTab(value);
                    setSearch('');
                  }}
                >
                  {WORKSPACE_PAGES.map((page) => (
                    <Option key={page.value} value={page.value}>
                      {page.label}
                    </Option>
                  ))}
                </Select>
              </Field>
            </div>
            <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
              {termPage && (
                <>
                  <Badge variant="secondary">{term.academicYear}</Badge>
                  <Badge variant={reviewed ? 'default' : 'outline'}>
                    {reviewed ? 'Chair reviewed' : 'Draft'}
                  </Badge>
                </>
              )}
              {(dirty || workspaceEditorPage) && (
                <output
                  className={
                    dirty ? 'text-warning-foreground' : 'text-muted-foreground'
                  }
                >
                  {dirty
                    ? 'Unsaved draft changes'
                    : `Draft saved · revision ${revision}`}
                </output>
              )}
              {tab === 'faculty' && (
                <span className="text-sm text-muted-foreground">
                  Faculty profiles save separately in the profile editor.
                </span>
              )}
              <span className="hidden text-xs text-muted-foreground sm:ml-auto sm:inline">
                {aiConfigured
                  ? 'AI assistant · connection configured'
                  : 'AI assistant · preview mode'}
              </span>
            </div>
            {error && (
              <Alert className="mb-4" variant="destructive">
                <AlertTriangle />
                <AlertTitle>Action could not be completed</AlertTitle>
                <AlertDescription>
                  {error} Your current draft remains on screen.
                </AlertDescription>
              </Alert>
            )}
            {notice && (
              <output className="mb-4 block rounded-lg border bg-card px-4 py-2 text-sm">
                {notice}
              </output>
            )}
            <TabsContent value="overview">
              <WorkspaceOverview
                workspace={w}
                term={term}
                profiles={profiles}
                dirty={dirty}
                canWrite={canWrite}
                onNavigate={(destination) => {
                  setTab(destination);
                  setSearch('');
                  if (destination === 'courses') {
                    setCourseStatus('review');
                    setCourseSearch('');
                    setPlanFilter('all');
                    setCoursePage(0);
                  }
                }}
              />
            </TabsContent>

            <TabsContent value="planner" className="fp-term-planner space-y-5">
              <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                <Stat
                  label="Sections planned"
                  value={term.sections.length}
                  detail={termLabel(term)}
                />
                <Stat
                  label="Sections assigned"
                  value={
                    term.sections.filter((section) => section.facultyId).length
                  }
                  detail={`${term.sections.filter((section) => !section.facultyId).length} still unfilled`}
                />
                <Stat
                  label="Needs attention"
                  value={issues.length}
                  detail={`${issues.filter((issue) => issue.severity === 'error').length} rule conflicts`}
                />
                <Stat
                  label="PT with recorded capacity"
                  value={
                    confirmedPtProfiles.length === 0 && pendingPtCount > 0
                      ? '—'
                      : confirmedPtProfiles.filter((profile) => {
                          const load = facultyLoad(w, term, profile.facultyId);
                          return (
                            load.total < w.rules.ptAnnualMax &&
                            load.termTotal < w.rules.ptTermMax
                          );
                        }).length
                  }
                  detail={
                    pendingPtCount > 0
                      ? `${pendingPtCount} PT profiles still await status review`
                      : `Below ${w.rules.ptTermMax}/term and ${w.rules.ptAnnualMax}/year; qualifications still apply`
                  }
                />
              </div>
              <Panel
                title={`${termLabel(term)} offerings`}
                description="Upload classes, match faculty, then review and export. Run matcher keeps existing professors; Re-optimize assignments previews changes to unlocked assignments."
                action={
                  <div className="flex flex-wrap gap-2 print:hidden [&_button]:min-h-11">
                    <ScheduleWorkbookDialog
                      workspace={w}
                      termId={term.id}
                      faculty={profiles}
                      disabled={
                        busy || !canWrite || editorDirty || availabilityDirty
                      }
                      onImport={async (next) => {
                        const destinations = next.terms.filter(
                          (target) =>
                            target.sections.length >
                            (w.terms.find(
                              (existing) => existing.id === target.id,
                            )?.sections.length ?? 0),
                        );
                        const saved = await save(
                          'save',
                          next,
                          'Excel schedule imported',
                        );
                        if (saved && destinations.length) {
                          setTermId(destinations[0].id);
                          setSelectedId('');
                          setNotice(
                            `Excel imported and saved: ${destinations.map((target) => `${termLabel(target)} (+${target.sections.length - (w.terms.find((existing) => existing.id === target.id)?.sections.length ?? 0)})`).join(', ')}. Run matching for each imported term using the term selector.`,
                          );
                        }
                        return saved;
                      }}
                    />
                    <Button
                      variant="outline"
                      disabled={
                        busy ||
                        exporting ||
                        !(exportScope === 'all'
                          ? w.terms.some((target) => target.sections.length > 0)
                          : term.sections.length > 0)
                      }
                      onClick={async () => {
                        setExporting(true);
                        setError('');
                        try {
                          await downloadScheduleWorkbook(
                            w,
                            exportScope === 'all' ? 'all' : term.id,
                            profiles,
                          );
                          setNotice(
                            `Excel exported for ${exportScope === 'all' ? 'all terms' : termLabel(term)}. ${dirty ? 'This includes your unsaved on-screen draft.' : 'Draft and review status are included.'}`,
                          );
                        } catch {
                          setError(
                            'Excel export failed. Your schedule is unchanged; please try again.',
                          );
                        } finally {
                          setExporting(false);
                        }
                      }}
                    >
                      <Download />
                      {exporting ? 'Preparing Excel…' : 'Export Excel'}
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() =>
                        download(
                          `${term.id}-schedule.csv`,
                          csvForTerm(w, term, profiles),
                          'text/csv;charset=utf-8',
                        )
                      }
                    >
                      <Download />
                      Export CSV
                    </Button>
                    <Button variant="outline" onClick={() => window.print()}>
                      <Printer />
                      Print
                    </Button>
                    <Button
                      disabled={busy || !term.sections.length || !canWrite}
                      onClick={() =>
                        void save('match', undefined, 'Schedule optimized')
                      }
                    >
                      <Sparkles />
                      {optimizing
                        ? 'Optimizing draft…'
                        : busy
                          ? 'Working…'
                          : 'Run matcher'}
                    </Button>
                    <Button
                      variant="outline"
                      disabled={
                        busy ||
                        !canWrite ||
                        editorDirty ||
                        availabilityDirty ||
                        !term.sections.some((section) => !section.locked)
                      }
                      onClick={() => void previewReoptimization()}
                    >
                      <RotateCcw />
                      {previewing
                        ? 'Preparing comparison…'
                        : 'Re-optimize assignments'}
                    </Button>
                    <Button
                      variant="outline"
                      disabled={busy || !canWrite}
                      onClick={() =>
                        openEditor({
                          kind: 'section',
                          value: {
                            id: id(),
                            courseCode:
                              w.courses.find((c) => c.status === 'included')
                                ?.code ?? '',
                            number: '001',
                            enrollment: 0,
                            equipment: '',
                            facultyId: null,
                            locked: false,
                            placement: emptyPlacement(),
                          },
                          isNew: true,
                          count: 1,
                        })
                      }
                    >
                      <Plus />
                      Add sections
                    </Button>
                  </div>
                }
              >
                <div className="mb-5 border-b pb-4 print:hidden">
                  <ol
                    className="grid gap-3 text-sm sm:grid-cols-3"
                    aria-label="Scheduling workflow"
                  >
                    <li>
                      <span className="font-semibold text-primary">
                        1 · Upload Excel
                      </span>
                      <p className="mt-1 text-muted-foreground">
                        Preview courses, terms and meeting details before adding
                        them.
                      </p>
                    </li>
                    <li>
                      <span className="font-semibold text-primary">
                        2 · Run matcher
                      </span>
                      <p className="mt-1 text-muted-foreground">
                        Compare assignment combinations while checking recorded
                        workload limits and meeting times.
                      </p>
                    </li>
                    <li>
                      <span className="font-semibold text-primary">
                        3 · Review & export
                      </span>
                      <p className="mt-1 text-muted-foreground">
                        Download an Excel draft. Final chair sign-off comes
                        later.
                      </p>
                    </li>
                  </ol>
                  <div className="mt-4 border-t pt-4">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field label="Matching mode">
                        <Select
                          label="Matching mode"
                          value={matchMode}
                          disabled={busy}
                          onChange={(value) => {
                            setMatchMode(value as MatchMode);
                            setMatchResult(null);
                          }}
                        >
                          <Option value="history">
                            History-supported draft (recommended)
                          </Option>
                          <Option value="approved">
                            Approved qualifications only
                          </Option>
                        </Select>
                      </Field>
                      <Field label="Excel export scope">
                        <Select
                          label="Excel export scope"
                          value={exportScope}
                          disabled={exporting}
                          onChange={setExportScope}
                        >
                          <Option value="current">
                            Selected term: {termLabel(term)}
                          </Option>
                          <Option value="all">
                            All terms in this workspace
                          </Option>
                        </Select>
                      </Field>
                    </div>
                    <details className="mt-3 text-sm text-muted-foreground">
                      <summary className="cursor-pointer font-medium text-foreground">
                        How matching uses history & scheduling limits
                      </summary>
                      <p className="mt-2 text-sm text-muted-foreground">
                        {matchMode === 'history'
                          ? 'Uses unambiguous same-course history when formal approvals are missing. These are proposals, not approved teaching credentials.'
                          : 'Only matches professors whose teaching level and specific course approval are already recorded.'}{' '}
                        Counts recorded planning assignments and outside loads;
                        history is evidence, not a complete current workload.
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Run matcher fills open sections. Re-optimize assignments
                        can also move existing, unlocked assignments and shows a
                        comparison before anything is saved.
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Matching fills {termLabel(term)} only. For multi-term
                        uploads, run it for each term. Campus travel time is not
                        yet checked; review back-to-back classes at different
                        campuses.
                      </p>
                    </details>
                    {historyError && matchMode === 'history' && (
                      <output className="mt-2 block text-sm text-warning-foreground">
                        {historyError} The server will recheck history when
                        matching runs.
                      </output>
                    )}
                  </div>
                </div>
                {matchResult?.termId === term.id && (
                  <section
                    aria-label="Matcher results"
                    className="mb-5 rounded-xl border border-primary/25 bg-primary/5 p-4"
                    aria-live="polite"
                  >
                    <h3 className="font-semibold">
                      {matchResult.summary.newlyAssigned
                        ? 'Your draft matches are saved'
                        : 'Matching complete — no new assignments'}
                    </h3>
                    <p className="mt-1 text-sm">
                      {matchResult.summary.newlyAssigned} newly assigned ·{' '}
                      {matchResult.summary.historyDrafts} based on history ·{' '}
                      {matchResult.summary.preservedAssignments} existing
                      assignments kept · {matchResult.summary.unassigned} left
                      open.
                    </p>
                    {matchResult.summary.optimization && (
                      <MatchOptimizationSummary
                        result={matchResult.summary.optimization}
                      />
                    )}
                    {matchResult.summary.unassigned > 0 && (
                      <details className="mt-3 text-sm">
                        <summary className="cursor-pointer font-medium">
                          Why some sections are still open
                        </summary>
                        <ul className="mt-2 max-h-64 space-y-2 overflow-auto">
                          {matchResult.summary.sections
                            .filter((result) => !result.facultyId)
                            .map((result) => (
                              <li key={result.sectionId}>
                                <button
                                  className="font-medium text-primary underline"
                                  onClick={(event) =>
                                    chooseSection(
                                      result.sectionId,
                                      event.currentTarget,
                                    )
                                  }
                                >
                                  {result.courseCode}
                                </button>
                                : {result.reasons.join(' ')}
                              </li>
                            ))}
                        </ul>
                      </details>
                    )}
                  </section>
                )}
                <div className="fp-planner-filters mb-4 flex flex-wrap items-end gap-3 print:hidden [&_input]:min-h-11 [&_select]:min-h-11 [&_button]:min-h-11">
                  <Field label="Find a section">
                    <Input
                      id="planner-section-search"
                      placeholder="Course code, title or section"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                  </Field>
                  <Field label="Program">
                    <Select value={program} onChange={setProgram}>
                      <Option value="all">All programs</Option>
                      {programOptions.map((p) => (
                        <Option key={p} value={p}>
                          {p}
                        </Option>
                      ))}
                    </Select>
                  </Field>
                  <Button
                    variant="ghost"
                    disabled={busy || !canWrite}
                    onClick={() =>
                      openEditor({
                        kind: 'term',
                        value: structuredClone(term),
                        isNew: false,
                        copyFrom: '',
                      })
                    }
                  >
                    Edit term / academic year
                  </Button>
                </div>
                {!term.sections.length ? (
                  <div className="rounded-xl border border-dashed p-8 text-center">
                    <CalendarDays className="mx-auto mb-3 size-7 text-primary" />
                    <h2 className="font-semibold">
                      Start this term’s schedule
                    </h2>
                    <p className="mt-2 text-muted-foreground">
                      Add sections from your course directory, or create another
                      term using a saved term’s structure.
                    </p>
                  </div>
                ) : filtered.length === 0 ? (
                  <div className="rounded-xl border border-dashed p-6 text-center">
                    <p className="font-medium">
                      No sections match these filters
                    </p>
                    <Button
                      variant="outline"
                      className="mt-3 min-h-11"
                      onClick={() => {
                        setSearch('');
                        setProgram('all');
                      }}
                    >
                      Clear section filters
                    </Button>
                  </div>
                ) : (
                  <>
                    <div className="hidden md:block print:block">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Course / section</TableHead>
                            <TableHead>Professor</TableHead>
                            <TableHead>Meeting</TableHead>
                            <TableHead>Review</TableHead>
                            <TableHead className="print:hidden">
                              Actions
                            </TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {filtered.map((s) => {
                            const c = w.courses.find(
                                (c) => c.code === s.courseCode,
                              ),
                              p = profiles.find(
                                (p) => p.facultyId === s.facultyId,
                              ),
                              si = issues.filter((i) => i.sectionId === s.id);
                            return (
                              <TableRow
                                key={s.id}
                                className={
                                  selected?.id === s.id ? 'bg-primary/5' : ''
                                }
                              >
                                <TableCell>
                                  <button
                                    className="text-left font-semibold text-primary hover:underline"
                                    onClick={(event) =>
                                      chooseSection(s.id, event.currentTarget)
                                    }
                                    aria-label={`Choose professor for ${s.courseCode} ${s.number}`}
                                  >
                                    {s.courseCode} · {s.number}
                                  </button>
                                  <p className="max-w-72 text-sm text-muted-foreground">
                                    {c?.title}
                                  </p>
                                  <p className="text-sm text-muted-foreground">
                                    {c?.level} · {c?.program}
                                  </p>
                                </TableCell>
                                <TableCell>
                                  <p>{p?.fullName ?? 'Unassigned'}</p>
                                  {s.facultyId &&
                                    s.assignmentBasis === 'history' && (
                                      <Badge variant="outline" className="mt-1">
                                        History-supported draft
                                      </Badge>
                                    )}
                                  <p className="text-sm text-muted-foreground">
                                    {p?.employmentType}
                                    {s.locked ? ' · Locked' : ''}
                                  </p>
                                </TableCell>
                                <TableCell>
                                  <p>{s.placement.modality}</p>
                                  <p className="text-sm text-muted-foreground">
                                    {s.placement.days} {s.placement.startTime}
                                    {s.placement.endTime
                                      ? `–${s.placement.endTime}`
                                      : ''}
                                  </p>
                                  <p className="text-sm text-muted-foreground">
                                    {s.placement.room || s.placement.campus}
                                  </p>
                                </TableCell>
                                <TableCell>
                                  <Badge
                                    variant={
                                      si.some((i) => i.severity === 'error')
                                        ? 'destructive'
                                        : 'outline'
                                    }
                                  >
                                    {si.length ? `${si.length} items` : 'Ready'}
                                  </Badge>
                                </TableCell>
                                <TableCell className="print:hidden">
                                  <div className="flex gap-1">
                                    <Button
                                      variant="ghost"
                                      aria-label={`Edit ${s.courseCode} ${s.number}`}
                                      disabled={busy || !canWrite}
                                      onClick={() =>
                                        openEditor({
                                          kind: 'section',
                                          value: structuredClone(s),
                                          isNew: false,
                                          count: 1,
                                        })
                                      }
                                    >
                                      <Pencil />
                                    </Button>
                                    <Button
                                      variant="ghost"
                                      disabled={
                                        !s.facultyId || busy || !canWrite
                                      }
                                      aria-label={`${s.locked ? 'Unlock' : 'Lock'} ${s.courseCode} ${s.number}`}
                                      onClick={() =>
                                        update((n) => {
                                          const x = currentTerm(
                                            n,
                                          ).sections.find(
                                            (x) => x.id === s.id,
                                          )!;
                                          x.locked = !x.locked;
                                        })
                                      }
                                    >
                                      {s.locked ? <Lock /> : <Unlock />}
                                    </Button>
                                  </div>
                                </TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    </div>
                    <div className="grid gap-3 md:hidden print:hidden">
                      {filtered.map((section) => {
                        const course = w.courses.find(
                          (item) => item.code === section.courseCode,
                        );
                        const professor = profiles.find(
                          (item) => item.facultyId === section.facultyId,
                        );
                        const sectionIssues = issues.filter(
                          (issue) => issue.sectionId === section.id,
                        );
                        return (
                          <article
                            key={section.id}
                            className={`rounded-xl border p-4 ${selected?.id === section.id ? 'border-primary/40 bg-primary/[0.03]' : 'bg-card'}`}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div>
                                <h3 className="font-semibold">
                                  {section.courseCode} · {section.number}
                                </h3>
                                <p className="mt-1 text-sm text-muted-foreground">
                                  {course?.title ??
                                    'Course details need review'}
                                </p>
                              </div>
                              <Badge
                                variant={
                                  sectionIssues.some(
                                    (issue) => issue.severity === 'error',
                                  )
                                    ? 'destructive'
                                    : 'outline'
                                }
                              >
                                {sectionIssues.length
                                  ? `${sectionIssues.length} to review`
                                  : 'Checks pass'}
                              </Badge>
                            </div>
                            <dl className="mt-4 space-y-3 text-sm">
                              <div>
                                <dt className="text-muted-foreground">
                                  Professor
                                </dt>
                                <dd className="mt-0.5 font-medium">
                                  {professor?.fullName ?? 'Unassigned'}
                                  {section.locked ? ' · Locked' : ''}
                                </dd>
                                {section.facultyId &&
                                  section.assignmentBasis === 'history' && (
                                    <dd className="mt-1">
                                      <Badge variant="outline">
                                        History-supported draft
                                      </Badge>
                                    </dd>
                                  )}
                              </div>
                              <div>
                                <dt className="text-muted-foreground">
                                  Delivery & meeting
                                </dt>
                                <dd className="mt-0.5">
                                  {section.placement.modality === 'Needs Review'
                                    ? 'Delivery needs review'
                                    : section.placement.modality}
                                </dd>
                                <dd className="text-muted-foreground">
                                  {[
                                    section.placement.days,
                                    section.placement.startTime &&
                                      `${section.placement.startTime}${section.placement.endTime ? `–${section.placement.endTime}` : ''}`,
                                    section.placement.room ||
                                      section.placement.campus,
                                  ]
                                    .filter(Boolean)
                                    .join(' · ') ||
                                    (section.placement.modality ===
                                    'Online Asynchronous'
                                      ? 'No scheduled meeting time'
                                      : 'Meeting details not entered')}
                                </dd>
                              </div>
                            </dl>
                            {sectionIssues.length > 0 && (
                              <p className="mt-3 text-sm leading-relaxed text-warning-foreground">
                                {sectionIssues[0].message}
                              </p>
                            )}
                            <div className="mt-4 grid grid-cols-3 gap-2">
                              <Button
                                className="min-h-11"
                                variant="outline"
                                aria-label={`Choose professor for ${section.courseCode} ${section.number}`}
                                onClick={(event) =>
                                  chooseSection(section.id, event.currentTarget)
                                }
                              >
                                Choose
                              </Button>
                              <Button
                                className="min-h-11"
                                variant="outline"
                                aria-label={`Edit ${section.courseCode} ${section.number}`}
                                disabled={busy || !canWrite}
                                onClick={() =>
                                  openEditor({
                                    kind: 'section',
                                    value: structuredClone(section),
                                    isNew: false,
                                    count: 1,
                                  })
                                }
                              >
                                <Pencil />
                                Edit
                              </Button>
                              <Button
                                className="min-h-11"
                                variant="outline"
                                aria-label={`${section.locked ? 'Unlock' : 'Lock'} ${section.courseCode} ${section.number}`}
                                disabled={
                                  !section.facultyId || busy || !canWrite
                                }
                                onClick={() =>
                                  update((next) => {
                                    const item = currentTerm(
                                      next,
                                    ).sections.find(
                                      (item) => item.id === section.id,
                                    )!;
                                    item.locked = !item.locked;
                                  })
                                }
                              >
                                {section.locked ? <Unlock /> : <Lock />}
                                {section.locked ? 'Unlock' : 'Lock'}
                              </Button>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  </>
                )}
              </Panel>
              {selected && (
                <section
                  ref={assignmentPanelRef}
                  tabIndex={-1}
                  aria-label={`Assign ${selected.courseCode} section ${selected.number}`}
                  className="fp-assignment-panel grid scroll-mt-4 gap-5 lg:grid-cols-2"
                >
                  <Panel
                    title={`Assign ${selected.courseCode} · ${selected.number}`}
                    description="Candidates are ranked using recorded qualifications or same-course history, remaining workload, and delivery preferences. The matcher applies scheduling rules; the AI helper explains the evidence."
                  >
                    <Button
                      variant="ghost"
                      className="mb-3 print:hidden"
                      onClick={() =>
                        sectionTriggerRef.current?.isConnected
                          ? sectionTriggerRef.current.focus()
                          : document
                              .getElementById('planner-section-search')
                              ?.focus()
                      }
                    >
                      Back to sections
                    </Button>
                    <Select
                      label="Assign professor"
                      value={selected.facultyId ?? ''}
                      disabled={busy || selected.locked || !canWrite}
                      onChange={(value) =>
                        update((n) => {
                          const s = currentTerm(n).sections.find(
                            (s) => s.id === selected.id,
                          )!;
                          s.facultyId = value || null;
                          s.assignmentBasis = value
                            ? ranked.find(
                                (candidate) =>
                                  candidate.profile.facultyId === value,
                              )?.basis
                            : undefined;
                        })
                      }
                    >
                      <Option value="">Unassigned</Option>
                      {activeRankedCandidates.map((c) => (
                        <Option
                          key={c.profile.facultyId}
                          value={c.profile.facultyId}
                          disabled={!!c.reasons.length}
                        >
                          {c.profile.fullName} · {c.profile.employmentType}
                          {c.reasons.length ? ` — ${c.reasons[0]}` : ''}
                        </Option>
                      ))}
                    </Select>
                    {selected.locked && (
                      <p className="mt-2 text-sm">
                        Unlock this assignment before changing the professor.
                      </p>
                    )}
                    <div className="mt-4 space-y-3">
                      {eligibleCandidates.length === 0 && (
                        <div className="rounded-xl border bg-muted/20 p-4 text-sm">
                          <p className="font-medium">
                            No candidates pass the selected matching mode
                          </p>
                          <p className="mt-1 leading-relaxed text-muted-foreground">
                            Check the reasons below. Missing evidence, course
                            setup, workload caps, or meeting conflicts can leave
                            a section open. No restrictions are silently
                            overridden.
                          </p>
                          <Button
                            variant="outline"
                            className="mt-3 min-h-11"
                            onClick={() => setTab('faculty')}
                          >
                            Review faculty profiles
                          </Button>
                        </div>
                      )}
                      {eligibleCandidates.slice(0, 8).map((c) => (
                        <div
                          key={c.profile.facultyId}
                          className="flex justify-between gap-3 border-b pb-2 text-sm"
                        >
                          <div>
                            <p className="font-medium">{c.profile.fullName}</p>
                            <p className="text-muted-foreground">
                              {c.basis === 'history'
                                ? `${c.evidence.length} linked same-course section${c.evidence.length === 1 ? '' : 's'}. Proposed from history; qualifications still need confirmation.`
                                : 'Recorded qualifications and workload checks pass. No overlap found in recorded meeting details.'}
                            </p>
                            {c.evidence.length > 0 && (
                              <details className="mt-2">
                                <summary className="cursor-pointer text-primary">
                                  View source evidence
                                </summary>
                                <ul className="mt-2 space-y-2">
                                  {c.evidence.slice(0, 5).map((evidence) => (
                                    <li key={evidence.sectionId}>
                                      {evidence.term} {evidence.year} · CRN{' '}
                                      {evidence.crn}
                                      {evidence.currentOrFuture
                                        ? ' · scheduled, completion unverified'
                                        : ''}
                                      <span className="block text-xs text-muted-foreground">
                                        {evidence.sources
                                          .map(
                                            (source) =>
                                              `${source.file} · ${source.sheet}, row ${source.row}`,
                                          )
                                          .join('; ')}
                                      </span>
                                    </li>
                                  ))}
                                </ul>
                              </details>
                            )}
                          </div>
                          <Badge variant="outline">
                            {c.basis === 'history'
                              ? 'Draft candidate'
                              : 'Eligible'}
                          </Badge>
                        </div>
                      ))}
                    </div>
                    {blockedCandidates.length > 0 && (
                      <details className="mt-4 rounded-lg border p-3">
                        <summary
                          aria-label="View faculty not eligible in this matching mode"
                          className="min-h-11 cursor-pointer py-3 text-sm font-medium"
                        >
                          {blockedCandidates.length} not eligible in this mode ·
                          view reasons
                        </summary>
                        <div className="max-h-80 space-y-3 overflow-y-auto pt-2">
                          {blockedCandidates.map((candidate) => (
                            <div
                              key={candidate.profile.facultyId}
                              className="border-t pt-3 text-sm"
                            >
                              <p className="font-medium">
                                {candidate.profile.fullName}
                              </p>
                              <p className="mt-1 leading-relaxed text-muted-foreground">
                                {candidate.reasons.join(' ')}
                              </p>
                            </div>
                          ))}
                        </div>
                      </details>
                    )}
                    {ranked.length > activeRankedCandidates.length && (
                      <p className="mt-3 text-xs text-muted-foreground">
                        {ranked.length - activeRankedCandidates.length} inactive
                        profiles are omitted from suggestions. They remain
                        available in Faculty profiles.
                      </p>
                    )}
                  </Panel>
                  <Panel
                    title="Final sign-off — after the draft"
                    description="You can match, save and export a draft now. Resolve these items only before marking the term chair-reviewed. Changes to profiles, rules or related terms require a new review."
                    action={
                      <Button
                        disabled={
                          busy || issues.length > 0 || reviewed || !canReview
                        }
                        onClick={() =>
                          void save('review', undefined, 'Term reviewed')
                        }
                      >
                        <ShieldCheck />
                        Mark reviewed
                      </Button>
                    }
                  >
                    <div className="mb-4 flex flex-wrap gap-2 print:hidden">
                      <Button
                        variant="outline"
                        onClick={() => setTab('faculty')}
                      >
                        Teaching approvals
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() => setTab('settings')}
                      >
                        Workload rules
                      </Button>
                      <Button variant="outline" onClick={() => setTab('rooms')}>
                        Meetings & rooms
                      </Button>
                    </div>
                    {issues.length ? (
                      <details>
                        <summary className="cursor-pointer text-sm font-medium">
                          {
                            issues.filter((issue) => issue.severity === 'error')
                              .length
                          }{' '}
                          conflicts ·{' '}
                          {
                            issues.filter(
                              (issue) => issue.severity === 'review',
                            ).length
                          }{' '}
                          confirmations before final sign-off
                        </summary>
                        <ul className="max-h-96 space-y-3 overflow-y-auto">
                          {issues.map((i, index) => (
                            <li key={index} className="flex gap-2 text-sm">
                              <AlertTriangle
                                className={`mt-0.5 size-4 shrink-0 ${i.severity === 'error' ? 'text-destructive' : 'text-warning-foreground'}`}
                              />
                              <span>{i.message}</span>
                            </li>
                          ))}
                        </ul>
                      </details>
                    ) : (
                      <p className="flex items-center gap-2 text-success">
                        <CheckCircle2 />
                        All recorded checks pass. Ready for chair review.
                      </p>
                    )}
                  </Panel>
                </section>
              )}
            </TabsContent>

            <TabsContent value="courses" className="space-y-5">
              <div ref={courseDirectoryRef} />
              <Panel
                title="Department course directory"
                description="Include only courses this department schedules. One course can belong to multiple degree plans without becoming duplicate sections."
                action={
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      className="min-h-11"
                      disabled={busy || !canWrite}
                      onClick={() =>
                        openEditor({
                          kind: 'plan',
                          value: {
                            id: id(),
                            name: '',
                            program: isLegacy
                              ? 'Artificial Intelligence'
                              : departmentName,
                            level: 'Associate',
                          },
                          isNew: true,
                        })
                      }
                    >
                      <Plus />
                      Degree plan
                    </Button>
                    <Button
                      className="min-h-11"
                      disabled={busy || !canWrite}
                      onClick={() =>
                        openEditor({
                          kind: 'course',
                          value: newCourse(),
                          isNew: true,
                        })
                      }
                    >
                      <Plus />
                      Course
                    </Button>
                  </div>
                }
              >
                <div className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border bg-muted/25 p-4">
                  <div className="mr-3">
                    <p className="text-2xl font-semibold tabular-nums">
                      {courseStatusCounts.all}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      courses in the directory
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    className="min-h-11"
                    onClick={() => {
                      setCourseStatus('review');
                      setCourseSearch('');
                      setPlanFilter('all');
                      setCoursePage(0);
                    }}
                  >
                    <AlertTriangle className="text-warning-foreground" />
                    {courseStatusCounts.review} need chair review
                  </Button>
                  <p className="max-w-xl text-sm leading-relaxed text-muted-foreground">
                    Courses found in imported history stay under review until
                    ownership, teaching level, and degree-plan placement are
                    confirmed.
                  </p>
                </div>
                <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,1fr)] [&_select]:min-h-11">
                  <Field label="Search courses">
                    <Input
                      className="min-h-11"
                      value={courseSearch}
                      placeholder="Code, title, or program"
                      onChange={(e) => {
                        setCourseSearch(e.target.value);
                        setCoursePage(0);
                      }}
                    />
                  </Field>
                  <Field label="Course status">
                    <Select
                      value={courseStatus}
                      onChange={(value) => {
                        setCourseStatus(value as typeof courseStatus);
                        setCoursePage(0);
                      }}
                    >
                      <Option value="all">
                        All courses ({courseStatusCounts.all})
                      </Option>
                      <Option value="review">
                        Needs review ({courseStatusCounts.review})
                      </Option>
                      <Option value="included">
                        Included ({courseStatusCounts.included})
                      </Option>
                      <Option value="excluded">
                        Excluded ({courseStatusCounts.excluded})
                      </Option>
                    </Select>
                  </Field>
                  <Field label="Degree plan">
                    <Select
                      value={planFilter}
                      onChange={(value) => {
                        setPlanFilter(value);
                        setCoursePage(0);
                      }}
                    >
                      <Option value="all">All degree plans</Option>
                      <Option value="unmapped">Not mapped to a plan</Option>
                      {w.plans.map((p) => (
                        <Option key={p.id} value={p.id}>
                          {p.name}
                        </Option>
                      ))}
                    </Select>
                  </Field>
                </div>
                {filteredCourses.length === 0 ? (
                  <div className="rounded-xl border border-dashed p-8 text-center">
                    <BookOpen className="mx-auto mb-3 size-7 text-muted-foreground" />
                    <p className="font-semibold">
                      No courses match these filters
                    </p>
                    <p className="mt-2 text-sm text-muted-foreground">
                      Try another code, include all course statuses, or clear
                      the degree-plan filter.
                    </p>
                    <Button
                      className="mt-4 min-h-11"
                      variant="outline"
                      onClick={clearCourseFilters}
                    >
                      Clear course filters
                    </Button>
                  </div>
                ) : (
                  <>
                    <div className="hidden md:block">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Course</TableHead>
                            <TableHead>Level / credits</TableHead>
                            <TableHead>Degree plans</TableHead>
                            <TableHead>Ownership</TableHead>
                            <TableHead>Edit</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {visibleCourses.map((c) => (
                            <TableRow key={c.code}>
                              <TableCell>
                                <p className="font-semibold">{c.code}</p>
                                <p className="max-w-80 text-sm">{c.title}</p>
                              </TableCell>
                              <TableCell>
                                {c.level}
                                <p className="text-sm text-muted-foreground">
                                  {c.credits} credits
                                </p>
                              </TableCell>
                              <TableCell className="max-w-72 text-sm">
                                {coursePlanNames(c)}
                              </TableCell>
                              <TableCell>
                                <Badge
                                  variant={
                                    c.status === 'included'
                                      ? 'secondary'
                                      : 'outline'
                                  }
                                >
                                  {c.status === 'included'
                                    ? 'Included'
                                    : c.status === 'review'
                                      ? 'Needs review'
                                      : 'Excluded'}
                                </Badge>
                              </TableCell>
                              <TableCell>
                                <Button
                                  variant="ghost"
                                  className="min-h-11 min-w-11"
                                  aria-label={`Edit ${c.code}`}
                                  disabled={busy || !canWrite}
                                  onClick={() =>
                                    openEditor({
                                      kind: 'course',
                                      value: structuredClone(c),
                                      isNew: false,
                                    })
                                  }
                                >
                                  <Pencil />
                                </Button>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                    <div className="grid gap-3 md:hidden">
                      {visibleCourses.map((course) => (
                        <article
                          key={course.code}
                          className="rounded-xl border p-4"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <h3 className="font-semibold">{course.code}</h3>
                              <p className="mt-1 text-sm">{course.title}</p>
                            </div>
                            <Badge
                              variant={
                                course.status === 'included'
                                  ? 'secondary'
                                  : 'outline'
                              }
                            >
                              {course.status === 'included'
                                ? 'Included'
                                : course.status === 'review'
                                  ? 'Needs review'
                                  : 'Excluded'}
                            </Badge>
                          </div>
                          <dl className="mt-4 grid gap-2 text-sm">
                            <div className="flex flex-wrap justify-between gap-2">
                              <dt className="text-muted-foreground">
                                Teaching level
                              </dt>
                              <dd>
                                {course.level === 'Needs Review'
                                  ? 'Needs chair review'
                                  : course.level}
                              </dd>
                            </div>
                            <div className="flex flex-wrap justify-between gap-2">
                              <dt className="text-muted-foreground">Credits</dt>
                              <dd>{course.credits}</dd>
                            </div>
                            <div>
                              <dt className="text-muted-foreground">
                                Degree plans
                              </dt>
                              <dd className="mt-1">
                                {coursePlanNames(course)}
                              </dd>
                            </div>
                          </dl>
                          <Button
                            variant="outline"
                            className="mt-4 min-h-11 w-full"
                            disabled={busy || !canWrite}
                            onClick={() =>
                              openEditor({
                                kind: 'course',
                                value: structuredClone(course),
                                isNew: false,
                              })
                            }
                          >
                            <Pencil />
                            Edit {course.code}
                          </Button>
                        </article>
                      ))}
                    </div>
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-4">
                      <p className="text-sm text-muted-foreground">
                        Showing {currentCoursePage * 20 + 1}–
                        {Math.min(
                          (currentCoursePage + 1) * 20,
                          filteredCourses.length,
                        )}{' '}
                        of {filteredCourses.length} matching courses
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          variant="ghost"
                          className="min-h-11"
                          onClick={clearCourseFilters}
                        >
                          Clear filters
                        </Button>
                        <Button
                          variant="outline"
                          className="min-h-11"
                          disabled={currentCoursePage === 0}
                          onClick={() => {
                            setCoursePage(currentCoursePage - 1);
                            courseDirectoryRef.current?.scrollIntoView({
                              block: 'start',
                            });
                          }}
                        >
                          Previous
                        </Button>
                        <span className="text-sm tabular-nums">
                          {currentCoursePage + 1} / {coursePageCount}
                        </span>
                        <Button
                          variant="outline"
                          className="min-h-11"
                          disabled={currentCoursePage + 1 >= coursePageCount}
                          onClick={() => {
                            setCoursePage(currentCoursePage + 1);
                            courseDirectoryRef.current?.scrollIntoView({
                              block: 'start',
                            });
                          }}
                        >
                          Next
                        </Button>
                      </div>
                    </div>
                  </>
                )}
                <div className="mt-6 border-t pt-5">
                  <h3 className="font-semibold">Degree plans</h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Plans labeled “sample” remain examples until confirmed by
                    the chair.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {w.plans.map((p) => (
                      <Button
                        key={p.id}
                        variant="outline"
                        className="min-h-11 max-w-full whitespace-normal text-left"
                        disabled={busy || !canWrite}
                        onClick={() =>
                          openEditor({
                            kind: 'plan',
                            value: structuredClone(p),
                            isNew: false,
                          })
                        }
                      >
                        <BookOpen />
                        {p.name}
                      </Button>
                    ))}
                  </div>
                </div>
              </Panel>
              {isLegacy && (
                <details className="rounded-xl border bg-card p-4">
                  <summary className="cursor-pointer font-medium">
                    Original AI catalog sources and exclusion audit
                  </summary>
                  <div className="mt-5">
                    <DegreePlansTab />
                  </div>
                </details>
              )}
            </TabsContent>

            <TabsContent value="faculty">
              <FacultyProfilesTab
                profiles={profiles}
                loading={!loaded}
                storageAvailable={loaded}
                canWrite={canWrite}
                isLegacy={isLegacy}
                availablePrograms={programOptions}
                planningMode
                onProfilesChanged={(p, message) => {
                  setProfiles(p);
                  setNotice(`${message} Recheck any affected schedules.`);
                }}
              />
            </TabsContent>

            <TabsContent value="workload" className="space-y-5">
              <Panel
                title={`Workload · ${term.academicYear}`}
                description={`PT: maximum ${w.rules.ptTermMax} sections this term and ${w.rules.ptAnnualMax} across the academic year. These planning totals include saved term drafts and manually entered outside work, not imported history.`}
              >
                {pendingWorkloadCount > 0 && (
                  <Alert className="mb-4 border-warning/35 bg-warning/10">
                    <AlertTriangle />
                    <AlertTitle>
                      Faculty review comes before workload totals
                    </AlertTitle>
                    <AlertDescription>
                      {pendingWorkloadCount} profiles still need current status
                      or employment confirmed. Their capacity is unknown, not
                      zero; they are not included in the table below.
                    </AlertDescription>
                  </Alert>
                )}
                {workloadProfiles.length > 0 ? (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Professor</TableHead>
                        <TableHead>This term</TableHead>
                        <TableHead>Other terms</TableHead>
                        <TableHead>Outside planner</TableHead>
                        <TableHead>Annual total</TableHead>
                        <TableHead>Availability</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {workloadProfiles.map((p) => {
                        const l = facultyLoad(w, term, p.facultyId),
                          b = workloadBounds(w, term, p),
                          a = w.availability.find(
                            (a) =>
                              a.termId === term.id &&
                              a.facultyId === p.facultyId,
                          );
                        return (
                          <TableRow key={p.facultyId}>
                            <TableCell>
                              <p className="font-medium">{p.fullName}</p>
                              <p className="text-sm text-muted-foreground">
                                {p.employmentType}
                              </p>
                            </TableCell>
                            <TableCell>
                              {l.current} / {b.max}
                              <p className="text-sm text-muted-foreground">
                                Minimum {b.min}
                              </p>
                            </TableCell>
                            <TableCell>{l.elsewhere}</TableCell>
                            <TableCell>
                              <Input
                                type="number"
                                min={0}
                                max={100}
                                className="w-20"
                                aria-label={`Outside planner load for ${p.fullName}`}
                                disabled={busy || !canWrite}
                                value={l.externalCurrent}
                                onChange={(e) =>
                                  update((n) => {
                                    n.externalLoads = n.externalLoads.filter(
                                      (a) =>
                                        !(
                                          a.facultyId === p.facultyId &&
                                          a.termId === term.id
                                        ),
                                    );
                                    n.externalLoads.push({
                                      facultyId: p.facultyId,
                                      termId: term.id,
                                      count: Number(e.target.value),
                                      note: 'Chair-entered work outside the saved plans.',
                                    });
                                  })
                                }
                              />
                            </TableCell>
                            <TableCell>
                              {l.total}
                              {p.employmentType === 'PT'
                                ? ` / ${w.rules.ptAnnualMax}`
                                : ''}
                              {p.employmentType === 'PT' && (
                                <p
                                  className={`text-sm ${l.total > w.rules.ptAnnualMax ? 'text-destructive' : 'text-muted-foreground'}`}
                                >
                                  {l.total >= w.rules.ptAnnualMax
                                    ? 'Full for year'
                                    : `${w.rules.ptAnnualMax - l.total} annual spots left`}
                                </p>
                              )}
                            </TableCell>
                            <TableCell>
                              <Button
                                variant="outline"
                                onClick={() =>
                                  openAvailabilityEditor(
                                    a
                                      ? structuredClone(a)
                                      : {
                                          facultyId: p.facultyId,
                                          termId: term.id,
                                          status: 'review',
                                          blockedDays: '',
                                          startTime: '',
                                          endTime: '',
                                          preferredModality: '',
                                          note: '',
                                        },
                                  )
                                }
                              >
                                {a?.status === 'available'
                                  ? 'Confirmed'
                                  : a?.status === 'unavailable'
                                    ? 'Unavailable'
                                    : 'Needs review'}
                              </Button>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                ) : (
                  <div className="rounded-xl border border-dashed bg-muted/20 p-6 text-center">
                    <Users className="mx-auto mb-3 size-7 text-muted-foreground" />
                    <h3 className="font-semibold">
                      Workload is not ready to calculate yet
                    </h3>
                    <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
                      No profiles have both confirmed active status and
                      employment type. Review the faculty directory first. A
                      blank workload table does not mean everyone is available.
                    </p>
                    <Button
                      variant="outline"
                      className="mt-4 min-h-11"
                      onClick={() => setTab('faculty')}
                    >
                      Review faculty profiles
                    </Button>
                  </div>
                )}
                <p className="mt-4 text-sm text-muted-foreground">
                  Enter only work that is absent from the terms above. Do not
                  enter these same planned sections again. Employment and
                  qualifications use the current profile; this prototype is for
                  prospective planning, not a historical payroll ledger.
                </p>
              </Panel>
              <Panel title="Academic-year plans">
                <div className="grid gap-3 md:grid-cols-3">
                  {w.terms
                    .filter((t) => t.academicYear === term.academicYear)
                    .map((t) => (
                      <button
                        key={t.id}
                        className="rounded-lg border p-4 text-left hover:bg-muted"
                        onClick={() => {
                          setTermId(t.id);
                          setTab('planner');
                        }}
                      >
                        <p className="font-semibold">{termLabel(t)}</p>
                        <p className="text-sm text-muted-foreground">
                          {t.sections.length} sections ·{' '}
                          {t.sections.filter((s) => s.facultyId).length}{' '}
                          assigned
                        </p>
                        <Badge className="mt-2" variant="outline">
                          {termIsReviewed(w, t, profiles)
                            ? 'Reviewed'
                            : 'Draft'}
                        </Badge>
                      </button>
                    ))}
                </div>
              </Panel>
            </TabsContent>

            <TabsContent value="rooms" className="space-y-5">
              <Panel
                title="Classroom directory"
                description="Capacity and equipment are sample values until confirmed. Rooms with the same name on different campuses are distinct."
                action={
                  <Button
                    disabled={busy || !canWrite}
                    onClick={() =>
                      openEditor({
                        kind: 'room',
                        value: {
                          id: id(),
                          name: '',
                          campus: '',
                          capacity: 0,
                          equipment: '',
                          active: true,
                        },
                        isNew: true,
                      })
                    }
                  >
                    <Plus />
                    Add room
                  </Button>
                }
              >
                <div className="grid gap-3 md:grid-cols-3">
                  {w.rooms.map((r) => (
                    <button
                      key={r.id}
                      disabled={busy || !canWrite}
                      className="rounded-xl border p-4 text-left enabled:hover:bg-muted disabled:cursor-default"
                      onClick={() =>
                        openEditor({
                          kind: 'room',
                          value: structuredClone(r),
                          isNew: false,
                        })
                      }
                    >
                      <Building2 className="mb-2 size-5 text-primary" />
                      <p className="font-semibold">{r.name}</p>
                      <p className="text-sm text-muted-foreground">
                        {r.campus} · {r.capacity} seats ·{' '}
                        {r.active ? 'Active' : 'Inactive'}
                      </p>
                      <p className="mt-2 text-sm">
                        {r.equipment || 'No equipment recorded'}
                      </p>
                    </button>
                  ))}
                </div>
              </Panel>
              <Panel
                title={`${termLabel(term)} delivery`}
                description="Edit a section to choose online delivery or a classroom and meeting times. The matcher and review checks use these exact times."
              >
                <div className="grid gap-3 md:grid-cols-2">
                  {term.sections.map((s) => {
                    const si = issues.filter((i) => i.sectionId === s.id);
                    return (
                      <div key={s.id} className="rounded-xl border p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="font-semibold">
                              {s.courseCode} · {s.number}
                            </p>
                            <p className="mt-1 text-sm">
                              {s.placement.modality} ·{' '}
                              {s.enrollment || 'Unknown'} students
                            </p>
                            <p className="text-sm text-muted-foreground">
                              {s.placement.campus} {s.placement.room} ·{' '}
                              {s.placement.days} {s.placement.startTime}{' '}
                              {s.placement.endTime}
                            </p>
                          </div>
                          <Button
                            variant="outline"
                            disabled={busy || !canWrite}
                            onClick={() =>
                              openEditor({
                                kind: 'section',
                                value: structuredClone(s),
                                isNew: false,
                                count: 1,
                              })
                            }
                          >
                            Edit
                          </Button>
                        </div>
                        {si.length > 0 && (
                          <p className="mt-2 text-sm text-warning-foreground">
                            {si[0].message}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </Panel>
            </TabsContent>

            <TabsContent value="history" className="space-y-5">
              <HistoryWorkspace
                workspace={w}
                activeTermId={term.id}
                canWrite={canWrite}
                canReview={canReview}
                busy={busy}
                requestedSectionId={historySourceId}
                onSourceOpened={() => setHistorySourceId('')}
                onCopy={(destination, additions) => {
                  update((n) => {
                    const target = n.terms.find((t) => t.id === destination);
                    if (!target) return;
                    target.sections.push(...additions);
                    target.reviewedAt = null;
                    target.reviewedFingerprint = null;
                  });
                  setTermId(destination);
                }}
              />
              <p className="rounded-xl border bg-card p-4 text-sm text-muted-foreground">
                To upload new classes that need professors, open{' '}
                <button
                  className="font-medium text-primary underline"
                  onClick={() => setTab('planner')}
                >
                  Term planner → Upload Excel
                </button>
                . Audited history stays separate from your editable planning
                drafts.
              </p>
            </TabsContent>

            <TabsContent value="settings" className="space-y-5">
              <Panel
                title="Workload rules"
                description={
                  isLegacy
                    ? 'The original pilot uses PT limits of three annually and two per semester. Review FT and FTT limits with the chair.'
                    : 'Starting workload limits require department review. This version uses PT limits of three annually and two per semester; confirm that these apply to your department.'
                }
              >
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Term</TableHead>
                        <TableHead>FT minimum</TableHead>
                        <TableHead>FT maximum</TableHead>
                        <TableHead>FTT minimum</TableHead>
                        <TableHead>FTT maximum</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {SEASONS.map((season) => (
                        <TableRow key={season}>
                          <TableCell>{season}</TableCell>
                          {(
                            [
                              'ftMinimum',
                              'ftMaximum',
                              'fttMinimum',
                              'fttMaximum',
                            ] as const
                          ).map((key) => (
                            <TableCell key={key}>
                              <Input
                                aria-label={`${season} ${key}`}
                                disabled={busy || !canWrite}
                                type="number"
                                min={0}
                                max={20}
                                className="w-20"
                                value={w.rules[key][season]}
                                onChange={(e) =>
                                  update((n) => {
                                    n.rules[key][season] = Number(
                                      e.target.value,
                                    );
                                    n.rules.confirmed = false;
                                  })
                                }
                              />
                            </TableCell>
                          ))}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
                <Field label="Rule notes / approvals">
                  <Textarea
                    disabled={busy || !canWrite}
                    value={w.rules.note}
                    onChange={(e) =>
                      update((n) => {
                        n.rules.note = e.target.value;
                        n.rules.confirmed = false;
                      })
                    }
                  />
                </Field>
                <label
                  htmlFor="rules-confirmed"
                  className="mt-4 flex items-start gap-2 text-sm"
                >
                  <Checkbox
                    id="rules-confirmed"
                    disabled={!canReview}
                    checked={w.rules.confirmed}
                    onCheckedChange={(checked) =>
                      update((n) => {
                        n.rules.confirmed = checked === true;
                      })
                    }
                  />
                  <span>
                    I have reviewed these limits and each term’s academic-year
                    grouping for this prototype.
                  </span>
                </label>
                <p className="mt-3 text-sm text-muted-foreground">
                  Maximums are hard limits. An overload must be approved and
                  reflected in the rule before matching. Term-specific leave is
                  recorded under Workload & availability.
                </p>
              </Panel>
              <Panel
                title="Backups and recovery"
                description="Download a planning backup before a large edit. Every successful save also keeps the previous workspace revision."
              >
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    onClick={() =>
                      download(
                        `faculty-planning-${new Date().toISOString().slice(0, 10)}.json`,
                        {
                          format: 'faculty-planning-workspace-v1',
                          createdAt: new Date().toISOString(),
                          revision,
                          workspace: w,
                          facultyReference: profiles,
                        },
                      )
                    }
                  >
                    <Download />
                    Download planning backup
                  </Button>
                  <Button
                    variant="outline"
                    disabled={!canReview}
                    onClick={() => {
                      window.location.href = `/api/backup?departmentId=${encodeURIComponent(departmentId)}`;
                    }}
                  >
                    <Database />
                    Download department backup
                  </Button>
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() => {
                      if (
                        !dirty ||
                        window.confirm(
                          'Discard the unsaved workspace draft and reload the saved version?',
                        )
                      )
                        void load();
                    }}
                  >
                    <RotateCcw />
                    Reload saved version
                  </Button>
                </div>
                <p className="mt-3 text-sm text-muted-foreground">
                  Planning backups restore courses, rooms, rules and schedules.
                  Faculty references are included for comparison; restoring a
                  planning backup does not replace current faculty profiles.
                  Department exports include only this department’s scheduling
                  data and require a supervised restore.
                </p>
                <Field label="Preview a planning backup">
                  <Input
                    type="file"
                    disabled={busy || !canWrite}
                    accept=".json,application/json"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      try {
                        if (file.size > 2500000)
                          throw new Error('Backup exceeds 2.5 MB.');
                        const b = JSON.parse(await file.text());
                        if (b.format !== 'faculty-planning-workspace-v1')
                          throw new Error(
                            'Choose a planning backup, not a full database export.',
                          );
                        setRestorePreview(validateWorkspace(b.workspace));
                        setError('');
                      } catch (e) {
                        setError(
                          e instanceof Error ? e.message : 'Invalid backup.',
                        );
                      }
                    }}
                  />
                </Field>
                {restorePreview && (
                  <Alert className="mt-4">
                    <AlertTitle>
                      Restore preview: {restorePreview.terms.length} terms,{' '}
                      {restorePreview.courses.length} courses
                    </AlertTitle>
                    <AlertDescription>
                      <p>
                        This will replace the planning workspace and retain the
                        previous saved revision. Current faculty profiles remain
                        in place; assignments are revalidated.
                      </p>
                      <div className="mt-3 flex gap-2">
                        <Button
                          disabled={busy || !canWrite}
                          onClick={() =>
                            void save(
                              'save',
                              restorePreview,
                              'Planning backup restored',
                            )
                          }
                        >
                          Restore this planning backup
                        </Button>
                        <Button
                          variant="outline"
                          onClick={() => setRestorePreview(null)}
                        >
                          Cancel
                        </Button>
                      </div>
                    </AlertDescription>
                  </Alert>
                )}
                <h3 className="mt-6 mb-3 font-semibold">
                  Previous saved revisions
                </h3>
                <div className="space-y-2">
                  {history.length ? (
                    history.map((h) => (
                      <div
                        key={h.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm"
                      >
                        <span>
                          Revision {h.revision} · before {h.reason} ·{' '}
                          {h.created_at}
                        </span>
                        <Button
                          variant="outline"
                          disabled={busy || !canWrite}
                          onClick={async () => {
                            try {
                              const r = await departmentFetch(
                                `/api/planning?revision=${encodeURIComponent(h.id)}`,
                              );
                              const b = (await r.json()) as PlanningResponse;
                              if (!r.ok) throw new Error(b.error);
                              setRestorePreview(validateWorkspace(b.workspace));
                            } catch (e) {
                              setError(
                                e instanceof Error
                                  ? e.message
                                  : 'Cannot load revision.',
                              );
                            }
                          }}
                        >
                          Preview restore
                        </Button>
                      </div>
                    ))
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      The first save will create a recovery revision.
                    </p>
                  )}
                </div>
              </Panel>
              <Panel
                title={isLegacy ? 'Prototype readiness' : 'Workspace readiness'}
                description="These remaining checks depend on department decisions or access."
              >
                <ul className="space-y-3 text-sm">
                  <li>
                    {aiConfigured
                      ? 'API key is configured. Test a message in the assistant to verify the live connection.'
                      : isLegacy
                        ? 'Live AI is not connected. Configure the server API key securely before the capstone demonstration.'
                        : 'The AI assistant is not connected. Ask your administrator to configure the connection.'}
                  </li>
                  <li>
                    Review real faculty eligibility, room details, and course
                    ownership with the chair.
                  </li>
                  <li>
                    {isLegacy
                      ? 'Cybersecurity and Networking plans currently contain sample courses; add the approved complete degree plans.'
                      : 'Confirm the department’s courses and approved degree plans before reviewing schedules.'}
                  </li>
                  <li>
                    Manage department accounts and permissions in Account
                    settings.
                  </li>
                </ul>
                {isLegacy && (
                  <Link
                    href="/demo"
                    className="mt-4 inline-block text-sm text-primary underline"
                  >
                    Open the original Fall demonstration
                  </Link>
                )}
              </Panel>
            </TabsContent>
          </div>
        </div>
      </Tabs>

      {reoptimization && (
        <ReoptimizationPreview
          before={reoptimization.beforeWorkspace.terms.find(
            (candidate) => candidate.id === reoptimization.termId,
          )!}
          after={reoptimization.workspace.terms.find(
            (candidate) => candidate.id === reoptimization.termId,
          )!}
          profiles={reoptimization.profiles}
          summary={reoptimization.summary}
          busy={busy}
          error={error}
          stale={reoptimizationStale}
          hasUnsavedChanges={dirty}
          onCancel={() => {
            setReoptimization(null);
            setError('');
            setNotice('Comparison discarded. Your draft is unchanged.');
          }}
          onApply={() => void applyReoptimization()}
        />
      )}

      <Sheet
        open={!!editor}
        onOpenChange={(open) => {
          if (!open) requestEditorClose();
        }}
      >
        <SheetContent
          style={{ width: '100vw', maxWidth: '40rem' }}
          className="overflow-y-auto"
        >
          <SheetHeader>
            <SheetTitle>
              {editor?.kind === 'term' && editor.isNew
                ? 'Add semester'
                : `${editor?.isNew ? 'Add' : 'Edit'} ${editor?.kind}`}
            </SheetTitle>
            <SheetDescription>
              Changes go into your draft. Save the workspace to keep them.
            </SheetDescription>
          </SheetHeader>
          {editor && (
            <form
              className="grid gap-4 px-5 pb-6"
              onSubmit={(e) => {
                e.preventDefault();
                submitEditor();
              }}
            >
              {editor.kind === 'course' && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Course code">
                      <Input
                        required
                        disabled={!editor.isNew}
                        placeholder="ITAI 1370"
                        value={editor.value.code}
                        onChange={(e) =>
                          setEditor({
                            ...editor,
                            value: {
                              ...editor.value,
                              code: e.target.value.toUpperCase(),
                            },
                          })
                        }
                      />
                    </Field>
                    <Field label="Credits">
                      <Input
                        type="number"
                        min={0}
                        max={20}
                        required
                        value={editor.value.credits}
                        onChange={(e) =>
                          setEditor({
                            ...editor,
                            value: {
                              ...editor.value,
                              credits: Number(e.target.value),
                            },
                          })
                        }
                      />
                    </Field>
                  </div>
                  <Field label="Course title">
                    <Input
                      required
                      value={editor.value.title}
                      onChange={(e) =>
                        setEditor({
                          ...editor,
                          value: { ...editor.value, title: e.target.value },
                        })
                      }
                    />
                  </Field>
                  <Field label="Owning program">
                    <Input
                      required
                      maxLength={120}
                      list="department-programs"
                      value={editor.value.program}
                      onChange={(e) =>
                        setEditor({
                          ...editor,
                          value: { ...editor.value, program: e.target.value },
                        })
                      }
                    />
                  </Field>
                  <Field label="Teaching level">
                    <Select
                      value={editor.value.level}
                      onChange={(v) =>
                        setEditor({
                          ...editor,
                          value: {
                            ...editor.value,
                            level: v as Course['level'],
                          },
                        })
                      }
                    >
                      <Option value="Associate">Associate</Option>
                      <Option value="Bachelor">Bachelor</Option>
                      <Option value="Needs Review">Needs chair review</Option>
                    </Select>
                  </Field>
                  <Field label="Department ownership">
                    <Select
                      value={editor.value.status}
                      onChange={(v) =>
                        setEditor({
                          ...editor,
                          value: {
                            ...editor.value,
                            status: v as Course['status'],
                          },
                        })
                      }
                    >
                      <Option value="review">Needs chair review</Option>
                      <Option value="included">
                        Include in department scheduling
                      </Option>
                      <Option value="excluded">
                        Exclude / other department
                      </Option>
                    </Select>
                  </Field>
                  <fieldset className="grid gap-2">
                    <legend className="mb-2 text-sm font-medium">
                      Degree-plan membership
                    </legend>
                    {w.plans.map((p) => (
                      <label
                        key={p.id}
                        className="flex items-center gap-2 text-sm"
                      >
                        <Checkbox
                          checked={editor.value.planIds.includes(p.id)}
                          onCheckedChange={(checked) =>
                            setEditor({
                              ...editor,
                              value: {
                                ...editor.value,
                                planIds: checked
                                  ? [...editor.value.planIds, p.id]
                                  : editor.value.planIds.filter(
                                      (id) => id !== p.id,
                                    ),
                              },
                            })
                          }
                        />
                        {p.name}
                      </label>
                    ))}
                  </fieldset>
                  <Field label="Source / chair notes">
                    <Textarea
                      value={editor.value.notes}
                      onChange={(e) =>
                        setEditor({
                          ...editor,
                          value: { ...editor.value, notes: e.target.value },
                        })
                      }
                    />
                  </Field>
                </>
              )}
              {editor.kind === 'plan' && (
                <>
                  <Field label="Degree-plan name">
                    <Input
                      required
                      value={editor.value.name}
                      onChange={(e) =>
                        setEditor({
                          ...editor,
                          value: { ...editor.value, name: e.target.value },
                        })
                      }
                    />
                  </Field>
                  <Field label="Program">
                    <Input
                      required
                      maxLength={120}
                      list="department-programs"
                      value={editor.value.program}
                      onChange={(e) =>
                        setEditor({
                          ...editor,
                          value: { ...editor.value, program: e.target.value },
                        })
                      }
                    />
                  </Field>
                  <Field label="Award level">
                    <Select
                      value={editor.value.level}
                      onChange={(v) =>
                        setEditor({
                          ...editor,
                          value: { ...editor.value, level: v as Plan['level'] },
                        })
                      }
                    >
                      <Option value="Associate">Associate</Option>
                      <Option value="Bachelor">Bachelor</Option>
                    </Select>
                  </Field>
                </>
              )}
              {editor.kind === 'term' && (
                <>
                  <Field label="Season">
                    <Select
                      value={editor.value.season}
                      onChange={(v) =>
                        setEditor({
                          ...editor,
                          value: {
                            ...editor.value,
                            season: v as Season,
                            academicYear: yearLabel(
                              v as Season,
                              editor.value.year,
                            ),
                          },
                        })
                      }
                    >
                      {SEASONS.map((s) => (
                        <Option key={s} value={s}>
                          {s}
                        </Option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Calendar year">
                    <Input
                      type="number"
                      min={2020}
                      max={2100}
                      required
                      value={editor.value.year}
                      onChange={(e) => {
                        const year = Number(e.target.value);
                        setEditor({
                          ...editor,
                          value: {
                            ...editor.value,
                            year,
                            academicYear: yearLabel(editor.value.season, year),
                          },
                        });
                      }}
                    />
                  </Field>
                  <Field
                    label="Academic year"
                    hint="Default: Fall 2026 + Spring 2027 + Summer 2027 = 2026-2027. Confirm the college convention."
                  >
                    <Input
                      required
                      pattern="20[0-9]{2}-20[0-9]{2}"
                      value={editor.value.academicYear}
                      onChange={(e) =>
                        setEditor({
                          ...editor,
                          value: {
                            ...editor.value,
                            academicYear: e.target.value,
                          },
                        })
                      }
                    />
                  </Field>
                  {editor.isNew && (
                    <Field
                      label="Copy section structure from"
                      hint="Professor assignments and locks are cleared; delivery details are copied for review."
                    >
                      <Select
                        value={editor.copyFrom}
                        onChange={(v) => setEditor({ ...editor, copyFrom: v })}
                      >
                        <Option value="">Start empty</Option>
                        {w.terms.map((t) => (
                          <Option key={t.id} value={t.id}>
                            {termLabel(t)}
                          </Option>
                        ))}
                      </Select>
                    </Field>
                  )}
                </>
              )}
              {editor.kind === 'room' && (
                <>
                  <Field label="Room name">
                    <Input
                      required
                      value={editor.value.name}
                      onChange={(e) =>
                        setEditor({
                          ...editor,
                          value: { ...editor.value, name: e.target.value },
                        })
                      }
                    />
                  </Field>
                  <Field label="Campus">
                    <Input
                      required
                      value={editor.value.campus}
                      onChange={(e) =>
                        setEditor({
                          ...editor,
                          value: { ...editor.value, campus: e.target.value },
                        })
                      }
                    />
                  </Field>
                  <Field label="Seat capacity">
                    <Input
                      type="number"
                      min={0}
                      max={1000}
                      required
                      value={editor.value.capacity}
                      onChange={(e) =>
                        setEditor({
                          ...editor,
                          value: {
                            ...editor.value,
                            capacity: Number(e.target.value),
                          },
                        })
                      }
                    />
                  </Field>
                  <Field
                    label="Equipment tags"
                    hint="Separate tags with commas, for example: computers, robotics."
                  >
                    <Input
                      value={editor.value.equipment}
                      onChange={(e) =>
                        setEditor({
                          ...editor,
                          value: { ...editor.value, equipment: e.target.value },
                        })
                      }
                    />
                  </Field>
                  <label
                    htmlFor="room-active"
                    className="flex items-center gap-2 text-sm"
                  >
                    <Checkbox
                      id="room-active"
                      checked={editor.value.active}
                      onCheckedChange={(v) =>
                        setEditor({
                          ...editor,
                          value: { ...editor.value, active: v === true },
                        })
                      }
                    />
                    Room is active
                  </label>
                </>
              )}
              {editor.kind === 'section' && (
                <>
                  <Field label="Course">
                    <Select
                      value={editor.value.courseCode}
                      onChange={(v) =>
                        setEditor({
                          ...editor,
                          value: {
                            ...editor.value,
                            courseCode: v,
                            facultyId: null,
                            locked: false,
                          },
                        })
                      }
                    >
                      {w.courses
                        .filter(
                          (c) =>
                            c.status === 'included' ||
                            c.code === editor.value.courseCode,
                        )
                        .map((c) => (
                          <Option key={c.code} value={c.code}>
                            {c.code} · {c.title}
                          </Option>
                        ))}
                    </Select>
                  </Field>
                  <div className="grid grid-cols-2 gap-3">
                    <Field
                      label={
                        editor.isNew
                          ? 'Starting section number'
                          : 'Section number'
                      }
                    >
                      <Input
                        required
                        value={editor.value.number}
                        onChange={(e) =>
                          setEditor({
                            ...editor,
                            value: { ...editor.value, number: e.target.value },
                          })
                        }
                      />
                    </Field>
                    {editor.isNew && (
                      <Field label="Number of sections">
                        <Input
                          type="number"
                          min={1}
                          max={20}
                          value={editor.count}
                          onChange={(e) =>
                            setEditor({
                              ...editor,
                              count: Number(e.target.value),
                            })
                          }
                        />
                      </Field>
                    )}
                    <Field label="Expected enrollment (0 = unknown)">
                      <Input
                        type="number"
                        min={0}
                        max={1000}
                        value={editor.value.enrollment}
                        onChange={(e) =>
                          setEditor({
                            ...editor,
                            value: {
                              ...editor.value,
                              enrollment: Number(e.target.value),
                            },
                          })
                        }
                      />
                    </Field>
                  </div>
                  <Field
                    label="Required equipment"
                    hint="Comma-separated tags must match the room’s tags."
                  >
                    <Input
                      value={editor.value.equipment}
                      onChange={(e) =>
                        setEditor({
                          ...editor,
                          value: { ...editor.value, equipment: e.target.value },
                        })
                      }
                    />
                  </Field>
                  <Field label="Delivery mode">
                    <Select
                      value={editor.value.placement.modality}
                      onChange={(v) =>
                        setEditor({
                          ...editor,
                          value: changePlacement(editor.value, 'modality', v),
                        })
                      }
                    >
                      {[
                        'Needs Review',
                        'In Person',
                        'Online Synchronous',
                        'Online Asynchronous',
                        'Hybrid',
                      ].map((m) => (
                        <Option key={m} value={m}>
                          {m}
                        </Option>
                      ))}
                    </Select>
                  </Field>
                  {['In Person', 'Hybrid'].includes(
                    editor.value.placement.modality,
                  ) && (
                    <Field label="Classroom">
                      <Select
                        value={
                          w.rooms.find(
                            (r) =>
                              r.name === editor.value.placement.room &&
                              r.campus === editor.value.placement.campus,
                          )?.id ?? ''
                        }
                        onChange={(v) => {
                          const r = w.rooms.find((r) => r.id === v);
                          setEditor({
                            ...editor,
                            value: {
                              ...editor.value,
                              placement: {
                                ...editor.value.placement,
                                room: r?.name ?? '',
                                campus: r?.campus ?? '',
                                origin: 'chair',
                                locked: false,
                              },
                            },
                          });
                        }}
                      >
                        <Option value="">Choose a room</Option>
                        {w.rooms
                          .filter((r) => r.active)
                          .map((r) => (
                            <Option key={r.id} value={r.id}>
                              {r.campus} · {r.name} · {r.capacity} seats
                            </Option>
                          ))}
                      </Select>
                    </Field>
                  )}
                  {editor.value.placement.modality !==
                    'Online Asynchronous' && (
                    <>
                      <Field
                        label="Meeting days"
                        hint="Use Mon/Wed, Tue/Thu, Fri or Sat."
                      >
                        <Input
                          value={editor.value.placement.days}
                          onChange={(e) =>
                            setEditor({
                              ...editor,
                              value: changePlacement(
                                editor.value,
                                'days',
                                e.target.value,
                              ),
                            })
                          }
                        />
                      </Field>
                      <div className="grid grid-cols-2 gap-3">
                        <Field label="Start time">
                          <Input
                            type="time"
                            value={editor.value.placement.startTime}
                            onChange={(e) =>
                              setEditor({
                                ...editor,
                                value: changePlacement(
                                  editor.value,
                                  'startTime',
                                  e.target.value,
                                ),
                              })
                            }
                          />
                        </Field>
                        <Field label="End time">
                          <Input
                            type="time"
                            value={editor.value.placement.endTime}
                            onChange={(e) =>
                              setEditor({
                                ...editor,
                                value: changePlacement(
                                  editor.value,
                                  'endTime',
                                  e.target.value,
                                ),
                              })
                            }
                          />
                        </Field>
                      </div>
                    </>
                  )}
                  {!editor.isNew && (
                    <Button
                      type="button"
                      variant="destructive"
                      onClick={() => {
                        if (
                          window.confirm(
                            'Remove this section from the draft? The previous saved revision remains recoverable.',
                          )
                        ) {
                          update((n) => {
                            currentTerm(n).sections = currentTerm(
                              n,
                            ).sections.filter((s) => s.id !== editor.value.id);
                          });
                          setEditor(null);
                        }
                      }}
                    >
                      Remove section
                    </Button>
                  )}
                </>
              )}
              {editError && (
                <Alert
                  id="editor-validation-error"
                  ref={editorErrorRef}
                  tabIndex={-1}
                  variant="destructive"
                >
                  <AlertTriangle />
                  <AlertTitle>Changes have not been applied</AlertTitle>
                  <AlertDescription>{editError}</AlertDescription>
                </Alert>
              )}
              <div className="mt-4 flex gap-2">
                <Button
                  type="submit"
                  className="min-h-11"
                  aria-describedby={
                    editError ? 'editor-validation-error' : undefined
                  }
                  disabled={busy || !canWrite}
                >
                  {editor.kind === 'term' && editor.isNew
                    ? 'Add to draft'
                    : 'Apply to draft'}
                </Button>
                <Button
                  type="button"
                  className="min-h-11"
                  variant="outline"
                  onClick={requestEditorClose}
                >
                  Cancel
                </Button>
              </div>
            </form>
          )}
        </SheetContent>
      </Sheet>

      <Sheet
        open={!!availabilityDraft}
        onOpenChange={(open) => {
          if (!open) requestAvailabilityClose();
        }}
      >
        <SheetContent
          style={{ width: '100vw', maxWidth: '36rem' }}
          className="overflow-y-auto"
        >
          <SheetHeader>
            <SheetTitle>Term availability</SheetTitle>
            <SheetDescription>
              {
                profiles.find(
                  (p) => p.facultyId === availabilityDraft?.facultyId,
                )?.fullName
              }{' '}
              · {termLabel(term)}
            </SheetDescription>
          </SheetHeader>
          {availabilityDraft && (
            <form
              className="grid gap-4 px-5 pb-5"
              onSubmit={(e) => {
                e.preventDefault();
                if (!canWrite || busy) return;
                try {
                  const next = structuredClone(w);
                  next.availability = next.availability.filter(
                    (a) =>
                      !(
                        a.facultyId === availabilityDraft.facultyId &&
                        a.termId === availabilityDraft.termId
                      ),
                  );
                  next.availability.push(availabilityDraft);
                  validateWorkspace(next);
                  setW(next);
                  setDirty(true);
                  setAvailabilityDraft(null);
                  setAvailabilityError('');
                  setError('');
                } catch (e) {
                  setAvailabilityError(
                    e instanceof Error ? e.message : 'Invalid availability.',
                  );
                  requestAnimationFrame(() => {
                    availabilityErrorRef.current?.focus();
                    availabilityErrorRef.current?.scrollIntoView({
                      block: 'nearest',
                    });
                  });
                }
              }}
            >
              {!canWrite && (
                <p className="text-sm text-muted-foreground">
                  View-only access. A scheduler or department chair can update
                  availability.
                </p>
              )}
              <fieldset className="grid gap-4" disabled={!canWrite || busy}>
                <Field label="Availability status">
                  <Select
                    value={availabilityDraft.status}
                    onChange={(v) =>
                      setAvailabilityDraft({
                        ...availabilityDraft,
                        status: v as Availability['status'],
                      })
                    }
                  >
                    <Option value="review">Needs confirmation</Option>
                    <Option value="available">Confirmed available</Option>
                    <Option value="unavailable">
                      Unavailable / term leave
                    </Option>
                  </Select>
                </Field>
                <Field label="Unavailable days (optional)">
                  <Input
                    placeholder="Mon/Wed"
                    value={availabilityDraft.blockedDays}
                    onChange={(e) =>
                      setAvailabilityDraft({
                        ...availabilityDraft,
                        blockedDays: e.target.value,
                      })
                    }
                  />
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Unavailable from">
                    <Input
                      type="time"
                      value={availabilityDraft.startTime}
                      onChange={(e) =>
                        setAvailabilityDraft({
                          ...availabilityDraft,
                          startTime: e.target.value,
                        })
                      }
                    />
                  </Field>
                  <Field label="Unavailable until">
                    <Input
                      type="time"
                      value={availabilityDraft.endTime}
                      onChange={(e) =>
                        setAvailabilityDraft({
                          ...availabilityDraft,
                          endTime: e.target.value,
                        })
                      }
                    />
                  </Field>
                </div>
                <Field label="Preferred delivery (soft preference)">
                  <Select
                    value={availabilityDraft.preferredModality}
                    onChange={(v) =>
                      setAvailabilityDraft({
                        ...availabilityDraft,
                        preferredModality: v,
                      })
                    }
                  >
                    <Option value="">No preference</Option>
                    {[
                      'In Person',
                      'Online Synchronous',
                      'Online Asynchronous',
                      'Hybrid',
                    ].map((m) => (
                      <Option key={m} value={m}>
                        {m}
                      </Option>
                    ))}
                  </Select>
                </Field>
                <Field label="Chair note / leave approval">
                  <Textarea
                    value={availabilityDraft.note}
                    onChange={(e) =>
                      setAvailabilityDraft({
                        ...availabilityDraft,
                        note: e.target.value,
                      })
                    }
                  />
                </Field>
                {availabilityError && (
                  <Alert
                    ref={availabilityErrorRef}
                    tabIndex={-1}
                    variant="destructive"
                    aria-live="assertive"
                  >
                    <AlertTriangle />
                    <AlertTitle>Availability has not been applied</AlertTitle>
                    <AlertDescription>{availabilityError}</AlertDescription>
                  </Alert>
                )}
                <div className="flex gap-2">
                  <Button
                    className="min-h-11"
                    type="submit"
                    disabled={!canWrite || busy}
                  >
                    Apply to draft
                  </Button>
                  <Button
                    className="min-h-11"
                    type="button"
                    variant="outline"
                    onClick={requestAvailabilityClose}
                  >
                    Cancel
                  </Button>
                </div>
              </fieldset>
            </form>
          )}
        </SheetContent>
      </Sheet>
      {context && (
        <footer className="fp-assistant-dock" aria-label="Scheduling help">
          <span>Questions about faculty, classes or history?</span>
          <PlannerAssistant
            context={context}
            onOpenHistory={(id) => {
              setHistorySourceId(id);
              setTab('history');
            }}
          />
        </footer>
      )}
    </main>
  );
}
