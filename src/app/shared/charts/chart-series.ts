import { DashboardSummary, TrendResponse } from '../../core/models/dashboard.models';
import { DeploymentReadiness, HealthTrend, NameCount, NamespaceWorkloads, PodSummary } from '../../core/models/kubernetes.models';
import { CHART_COLORS, formatBucketLabel } from './chart-theme';

/** Chart input independent of Chart.js: one label per category or bucket and one or more series of values. */
export interface ChartSeries {
  readonly label: string;
  /** null leaves a gap (e.g. no completed run in a bucket); never drawn as zero. */
  readonly data: readonly (number | null)[];
  readonly color: string;
}

export interface SeriesData {
  readonly labels: readonly string[];
  readonly series: readonly ChartSeries[];
}

export interface Slice {
  readonly label: string;
  readonly value: number;
  readonly color: string;
}

export const POD_COLORS = {
  ready: CHART_COLORS.success,
  notReady: CHART_COLORS.warning,
  pending: '#a855f7',
  failed: CHART_COLORS.danger,
  succeeded: '#86efac',
  unknown: CHART_COLORS.neutral,
} as const;

/**
 * Pod status distribution: phase, with Running split by readiness so "Running" never hides Pods that do not serve.
 * Slices add up to {@link PodSummary.total}; empty slices are left out.
 */
export function podSlices(pods: PodSummary): Slice[] {
  const runningReady = Math.max(0, pods.running - pods.runningNotReady);
  return [
    { label: 'Running · ready', value: runningReady, color: POD_COLORS.ready },
    { label: 'Running · not ready', value: pods.runningNotReady, color: POD_COLORS.notReady },
    { label: 'Pending', value: pods.pending, color: POD_COLORS.pending },
    { label: 'Failed', value: pods.failed, color: POD_COLORS.failed },
    { label: 'Succeeded', value: pods.succeeded, color: POD_COLORS.succeeded },
    { label: 'Unknown', value: pods.unknown, color: POD_COLORS.unknown },
  ].filter((s) => s.value > 0);
}

/** Ready vs desired replicas per Deployment; the not-ready part is what is missing to reach desired. */
export function deploymentSeries(items: readonly DeploymentReadiness[]): SeriesData {
  return {
    labels: items.map((d) => `${d.namespace}/${d.name}`),
    series: [
      { label: 'Ready replicas', data: items.map((d) => Math.min(d.ready, d.desired)), color: CHART_COLORS.success },
      { label: 'Not ready (of desired)', data: items.map((d) => Math.max(0, d.desired - d.ready)), color: CHART_COLORS.danger },
    ],
  };
}

export function namespaceSeries(items: readonly NamespaceWorkloads[]): SeriesData {
  return {
    labels: items.map((n) => n.namespace),
    series: [
      { label: 'Healthy Pods', data: items.map((n) => n.healthyPods), color: CHART_COLORS.success },
      { label: 'Unhealthy Pods', data: items.map((n) => n.unhealthyPods), color: CHART_COLORS.danger },
    ],
  };
}

export function countSeries(items: readonly NameCount[], label: string, color: string = CHART_COLORS.warning): SeriesData {
  return { labels: items.map((c) => c.name), series: [{ label, data: items.map((c) => c.count), color }] };
}

/** Stored snapshots: unhealthy Pods, unready Deployments and warnings over time. */
export function clusterTrendSeries(trend: HealthTrend): SeriesData {
  const span = trend.points.length ? Date.parse(trend.points[trend.points.length - 1].at) - Date.parse(trend.points[0].at) : 0;
  const granularity = span > 2 * 86_400_000 ? 'DAY' : 'HOUR';
  return {
    labels: trend.points.map((p) => (granularity === 'DAY' ? new Date(p.at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit' })
      : formatBucketLabel(p.at, 'HOUR'))),
    series: [
      { label: 'Unhealthy Pods', data: trend.points.map((p) => p.unhealthyPods), color: CHART_COLORS.danger },
      { label: 'Unready Deployments', data: trend.points.map((p) => p.unreadyDeployments), color: CHART_COLORS.warning },
      { label: 'Warning events', data: trend.points.map((p) => p.warnings), color: '#a855f7' },
    ],
  };
}

function completed(p: TrendResponse['points'][number]): number {
  return p.succeeded + p.failed;
}

/**
 * Success and failure rate per bucket over completed runs. A bucket without a completed run is a gap, not 0 % or
 * 100 %, so quiet hours never look like outages.
 */
export function rateTrendSeries(trend: TrendResponse): SeriesData {
  const points = trend.points;
  return {
    labels: points.map((p) => formatBucketLabel(p.bucketStart, trend.granularity)),
    series: [
      { label: 'Success rate', data: points.map((p) => (completed(p) ? round1((p.succeeded / completed(p)) * 100) : null)), color: CHART_COLORS.success },
      { label: 'Failure rate', data: points.map((p) => (completed(p) ? round1((p.failed / completed(p)) * 100) : null)), color: CHART_COLORS.danger },
    ],
  };
}

/** Average duration (minutes) of completed runs per bucket; gaps where nothing completed. */
export function durationTrendSeries(trend: TrendResponse): SeriesData {
  const points = trend.points;
  return {
    labels: points.map((p) => formatBucketLabel(p.bucketStart, trend.granularity)),
    series: [
      {
        label: 'Average duration (min)',
        data: points.map((p) => (p.averageDurationMs === null || !completed(p) ? null : round1(p.averageDurationMs / 60_000))),
        color: CHART_COLORS.info,
      },
    ],
  };
}

export function hasValues(data: SeriesData | null): boolean {
  return !!data && data.series.some((s) => s.data.some((v) => v !== null && v > 0));
}

export function hasAnyValue(data: SeriesData | null): boolean {
  return !!data && data.series.some((s) => s.data.some((v) => v !== null));
}

/**
 * Success and failure rate of this window next to the previous window of the same length. Null unless both windows
 * have completed runs: a rate of nothing is not comparable.
 */
export function rateComparisonSeries(current: DashboardSummary | null, previous: DashboardSummary | null): SeriesData | null {
  if (!current || !previous) {
    return null;
  }
  const done = (s: DashboardSummary) => s.successfulExecutions + s.failedExecutions;
  if (!done(current) || !done(previous)) {
    return null;
  }
  return {
    labels: ['Success rate', 'Failure rate', 'Task failure rate'],
    series: [
      { label: 'Previous period', data: [round1(previous.successRate), round1(previous.failureRate), round1(previous.taskFailureRate)], color: CHART_COLORS.neutral },
      { label: 'This period', data: [round1(current.successRate), round1(current.failureRate), round1(current.taskFailureRate)], color: CHART_COLORS.primary },
    ],
  };
}

/**
 * Failed TaskRuns of each window by resolution status. Null when the backend does not report resolutions. Each window
 * counts the failures that occurred in it, with their resolution status as of now.
 */
export function backlogComparisonSeries(current: DashboardSummary | null, previous: DashboardSummary | null): SeriesData | null {
  const a = current?.failedTaskRunsByResolution;
  const b = previous?.failedTaskRunsByResolution;
  if (!a || !b) {
    return null;
  }
  const statuses = [
    ['OPEN', 'Open'],
    ['INVESTIGATING', 'Investigating'],
    ['FIX_IN_PROGRESS', 'Fix in progress'],
    ['REOPENED', 'Reopened'],
    ['RESOLVED', 'Resolved'],
  ] as const;
  return {
    labels: statuses.map(([, label]) => label),
    series: [
      { label: 'Previous period', data: statuses.map(([s]) => b[s] ?? 0), color: CHART_COLORS.neutral },
      { label: 'This period', data: statuses.map(([s]) => a[s] ?? 0), color: CHART_COLORS.warning },
    ],
  };
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}
