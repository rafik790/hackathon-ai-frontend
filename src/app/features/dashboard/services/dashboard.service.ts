import { Injectable } from '@angular/core';
import { Observable, catchError, map, of } from 'rxjs';
import { AgentInvestigation } from '../../../core/models/agent-investigation.models';
import { DashboardSummary, TrendResponse } from '../../../core/models/dashboard.models';
import { ClusterHealth, HealthTrend } from '../../../core/models/kubernetes.models';
import { PageRequest, PageResponse, PipelineRun, PipelineRunSortField } from '../../../core/models/execution.models';
import { PATTERN_PERIOD_LABELS } from '../../../core/models/failure-pattern.models';
import { toApiError } from '../../../core/models/load-state';
import { AgentInvestigationApiService } from '../../../core/services/agent-investigation-api.service';
import { DashboardApiService } from '../../../core/services/dashboard-api.service';
import { FailurePatternApiService } from '../../../core/services/failure-pattern-api.service';
import { KubernetesApiService } from '../../../core/services/kubernetes-api.service';
import { PipelineRunApiService } from '../../../core/services/pipeline-run-api.service';
import { formatDuration } from '../../../shared/utils/duration';
import { rangeStart } from '../../../shared/execution/list-query';
import { DashboardFilters, KpiView, PatternSummary } from '../models/dashboard-view.models';
import { backlogComparison, durationComparison, previousWindow, rateComparison, unresolved } from './dashboard-comparisons';

/** Overview data access and view-model derivation. */
@Injectable()
export class DashboardService {
  constructor(
    private readonly dashboardApi: DashboardApiService,
    private readonly pipelineApi: PipelineRunApiService,
    private readonly investigationApi: AgentInvestigationApiService,
    private readonly patternApi: FailurePatternApiService,
    private readonly kubernetesApi: KubernetesApiService,
  ) {}

  summary(filters: DashboardFilters): Observable<DashboardSummary> {
    return this.dashboardApi.summary(filters);
  }

  /** The window just before the given summary's window, of the same length and with the same namespace. */
  previousSummary(summary: DashboardSummary, filters: DashboardFilters): Observable<DashboardSummary> {
    return this.dashboardApi.summary({ ...previousWindow(summary), namespace: filters.namespace });
  }

  trends(filters: DashboardFilters): Observable<TrendResponse> {
    return this.dashboardApi.trends(filters);
  }

  /** Current application workload health of all namespaces, or of the selected one. */
  kubernetesHealth(filters: DashboardFilters): Observable<ClusterHealth> {
    return this.kubernetesApi.health(filters.namespace);
  }

  /** Stored Kubernetes health snapshots of the selected window. */
  kubernetesTrend(filters: DashboardFilters): Observable<HealthTrend> {
    return this.kubernetesApi.trend(filters.namespace, filters.range);
  }

  /**
   * Namespaces for the filter: every namespace of the cluster (Kubernetes health covers all of them) plus the monitored
   * ones (where pipelines run). Falls back to the monitored namespaces when the cluster cannot be listed.
   */
  namespaces(monitored: readonly string[]): Observable<readonly string[]> {
    return this.kubernetesApi.namespaces().pipe(
      map((list) => list.namespaces),
      catchError(() => of<readonly string[]>([])),
      map((cluster) => [...new Set([...monitored, ...cluster])].sort()),
    );
  }

  /** The newest agent investigations; the agent may be switched off (409), which is shown as such. */
  recentInvestigations(filters: DashboardFilters): Observable<readonly AgentInvestigation[]> {
    return this.investigationApi.list({ namespace: filters.namespace }, 5).pipe(map((page) => page.content));
  }

  /** The latest completed pattern analysis; never fails, the state says why there is none. */
  latestPatterns(): Observable<PatternSummary> {
    return this.patternApi.list(10).pipe(
      map((page): PatternSummary => {
        const latest = page.content.find((a) => a.status === 'COMPLETED');
        return latest
          ? { state: 'ok', patternCount: latest.patternCount, period: PATTERN_PERIOD_LABELS[latest.period], completedAt: latest.completedAt,
            namespace: latest.namespace }
          : { state: 'none', patternCount: null, period: null, completedAt: null, namespace: null };
      }),
      catchError((error: unknown) =>
        of<PatternSummary>({ state: toApiError(error).status === 409 ? 'disabled' : 'error', patternCount: null, period: null,
          completedAt: null, namespace: null }),
      ),
    );
  }

  /** Failed PipelineRuns started inside the selected window. */
  recentFailedPipelineRuns(filters: DashboardFilters, page: PageRequest<PipelineRunSortField>): Observable<PageResponse<PipelineRun>> {
    return this.pipelineApi.list({ namespace: filters.namespace, status: 'FAILED', from: rangeStart(filters.range) }, page);
  }

  /**
   * Four tiles, each with its own metric; every value comes straight from the summary. With the previous period's
   * summary each also shows the change, computed from both.
   */
  kpis(summary: DashboardSummary | null, filters: DashboardFilters, previous: DashboardSummary | null = null): KpiView[] {
    const ns: Record<string, string> = filters.namespace ? { namespace: filters.namespace } : {};
    const failed = { ...ns, status: 'failed' };
    const completed = summary ? summary.successfulExecutions + summary.failedExecutions : 0;
    const compare = summary && previous;
    return [
      {
        id: 'success',
        label: 'Success rate',
        value: summary ? (completed ? `${summary.successRate.toFixed(1)}%` : '—') : null,
        icon: 'check_circle',
        tone: 'success',
        caption: summary
          ? `${summary.successfulExecutions.toLocaleString()} of ${completed.toLocaleString()} completed pipeline runs`
          : null,
        link: '/pipeline-runs',
        queryParams: Object.keys(ns).length ? ns : null,
        comparison: compare ? rateComparison(summary, previous, 'successRate', filters.range) : null,
      },
      {
        id: 'failed',
        label: 'Failed pipeline runs',
        value: summary ? summary.failedExecutions.toLocaleString() : null,
        icon: 'cancel',
        tone: 'danger',
        caption: summary ? (completed ? `${summary.failureRate.toFixed(1)}% failure rate` : 'No completed runs') : null,
        link: '/pipeline-runs',
        queryParams: failed,
        comparison: compare ? rateComparison(summary, previous, 'failureRate', filters.range) : null,
      },
      {
        id: 'failedTasks',
        label: 'Failed task runs',
        value: summary ? summary.failedTaskRuns.toLocaleString() : null,
        icon: 'report',
        tone: 'warning',
        caption: summary ? `${summary.taskFailureRate.toFixed(1)}% of ${summary.totalTaskRuns.toLocaleString()} task runs` : null,
        link: '/task-runs',
        queryParams: failed,
      },
      {
        id: 'duration',
        label: 'Average duration',
        value: summary ? formatDuration(summary.averageDurationMs) : null,
        icon: 'timer',
        tone: 'neutral',
        caption: summary ? `P95 ${formatDuration(summary.p95DurationMs)} · ${summary.runningExecutions.toLocaleString()} running now` : null,
        link: null,
        queryParams: null,
        comparison: compare ? durationComparison(summary, previous, filters.range) : null,
      },
    ];
  }

  /** Running work, the unresolved backlog, AI investigations and recurring patterns. */
  operationalKpis(summary: DashboardSummary | null, filters: DashboardFilters, previous: DashboardSummary | null,
                  patterns: PatternSummary | null): KpiView[] {
    const ns: Record<string, string> = filters.namespace ? { namespace: filters.namespace } : {};
    const open = summary ? unresolved(summary) : null;
    const reopened = summary?.failedTaskRunsByResolution?.REOPENED ?? 0;
    const investigations = summary?.aiInvestigationsCompleted;
    const counted = investigations !== undefined && investigations !== null;
    return [
      {
        id: 'running',
        label: 'Running pipeline runs',
        value: summary ? summary.runningExecutions.toLocaleString() : null,
        icon: 'sync',
        tone: 'info',
        caption: summary ? 'Started in this window and still running' : null,
        link: '/pipeline-runs',
        queryParams: { ...ns, status: 'running' },
      },
      {
        id: 'unresolved',
        label: 'Unresolved failures',
        value: summary ? (open === null ? '—' : open.toLocaleString()) : null,
        icon: 'pending_actions',
        tone: open ? 'warning' : 'neutral',
        caption: summary
          ? open === null
            ? 'Resolution tracking is not available'
            : `Of ${summary.failedTaskRuns.toLocaleString()} failed task runs in this window${reopened ? ` · ${reopened} reopened` : ''}`
          : null,
        link: '/failure-analysis',
        queryParams: { ...ns, range: filters.range },
        comparison: summary && previous ? backlogComparison(summary, previous, filters.range) : null,
      },
      {
        id: 'investigations',
        label: 'AI investigations',
        value: summary ? (counted ? investigations.toLocaleString() : '—') : null,
        icon: 'manage_search',
        tone: 'primary',
        caption: summary ? (counted ? 'Completed in this window' : 'Not reported by this backend version') : null,
        link: null,
        queryParams: null,
      },
      {
        id: 'patterns',
        label: 'Recurring failure patterns',
        value: patterns ? (patterns.state === 'ok' ? (patterns.patternCount ?? 0).toLocaleString() : '—') : null,
        icon: 'insights',
        tone: patterns?.state === 'ok' && patterns.patternCount ? 'danger' : 'neutral',
        caption: patterns ? patternCaption(patterns) : null,
        link: '/failure-patterns',
        queryParams: null,
        loading: patterns === null,
      },
    ];
  }
}

function patternCaption(patterns: PatternSummary): string {
  switch (patterns.state) {
    case 'ok':
      return `Latest analysis: ${patterns.period ?? ''} · ${patterns.namespace ?? 'all namespaces'}`;
    case 'none':
      return 'No completed analysis yet';
    case 'disabled':
      return 'Pattern analysis is switched off';
    default:
      return 'Could not be read';
  }
}
