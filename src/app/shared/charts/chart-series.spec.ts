import { DashboardSummary, TrendResponse } from '../../core/models/dashboard.models';
import { clusterHealth, healthTrend } from '../kubernetes/testing/kubernetes.fixtures';
import {
  backlogComparisonSeries,
  clusterTrendSeries,
  deploymentSeries,
  durationTrendSeries,
  namespaceSeries,
  podSlices,
  rateComparisonSeries,
  rateTrendSeries,
} from './chart-series';

const SUMMARY: DashboardSummary = {
  from: '2026-11-22T12:00:00Z', to: '2026-11-29T12:00:00Z', totalExecutions: 50, successfulExecutions: 40, failedExecutions: 10,
  runningExecutions: 0, unknownExecutions: 0, successRate: 80, failureRate: 20, averageDurationMs: 1, p95DurationMs: 1,
  totalTaskRuns: 100, failedTaskRuns: 12, taskFailureRate: 12,
  failedTaskRunsByResolution: { OPEN: 5, INVESTIGATING: 2, FIX_IN_PROGRESS: 1, RESOLVED: 3, REOPENED: 1 },
};

describe('chart series', () => {
  it('splits Running Pods by readiness and adds up to the total', () => {
    const health = clusterHealth();
    const slices = podSlices(health.pods);

    expect(slices.map((s) => s.label)).toEqual(['Running · ready', 'Running · not ready', 'Pending', 'Failed', 'Succeeded']);
    expect(slices.map((s) => s.value)).toEqual([7, 1, 1, 1, 2]);
    expect(slices.reduce((sum, s) => sum + s.value, 0)).toBe(health.pods.total);
  });

  it('shows ready against desired replicas and healthy against unhealthy Pods', () => {
    const health = clusterHealth();

    const deployments = deploymentSeries(health.deploymentReadiness);
    expect(deployments.labels).toEqual(['shop/api', 'shop/web']);
    expect(deployments.series[0].data).toEqual([1, 2]);
    expect(deployments.series[1].data).toEqual([2, 0]);

    const namespaces = namespaceSeries(health.namespaces);
    expect(namespaces.series.map((s) => s.data)).toEqual([[4, 3, 2], [2, 1, 0]]);
  });

  it('draws only stored snapshots', () => {
    const trend = clusterTrendSeries(healthTrend(3));
    expect(trend.labels.length).toBe(3);
    expect(trend.series.find((s) => s.label === 'Unhealthy Pods')!.data).toEqual([0, 1, 2]);
  });

  it('leaves buckets without a completed run as gaps, never 0 % or 100 %', () => {
    const trend: TrendResponse = {
      from: 'a', to: 'b', granularity: 'DAY',
      points: [
        { bucketStart: '2026-11-27T00:00:00Z', total: 4, succeeded: 3, failed: 1, running: 0, unknown: 0, successRate: 75, averageDurationMs: 90_000 },
        { bucketStart: '2026-11-28T00:00:00Z', total: 1, succeeded: 0, failed: 0, running: 1, unknown: 0, successRate: 0, averageDurationMs: null },
      ],
    };

    expect(rateTrendSeries(trend).series.map((s) => s.data)).toEqual([[75, null], [25, null]]);
    expect(durationTrendSeries(trend).series[0].data).toEqual([1.5, null]);
  });

  it('compares rates only when both periods have completed runs', () => {
    const previous = { ...SUMMARY, successRate: 70, failureRate: 30 };
    expect(rateComparisonSeries(SUMMARY, previous)!.series.map((s) => s.data)).toEqual([[70, 30, 12], [80, 20, 12]]);
    expect(rateComparisonSeries(SUMMARY, { ...previous, successfulExecutions: 0, failedExecutions: 0 })).toBeNull();
    expect(rateComparisonSeries(SUMMARY, null)).toBeNull();
  });

  it('compares the resolution backlog only when both periods report it', () => {
    const series = backlogComparisonSeries(SUMMARY, { ...SUMMARY, failedTaskRunsByResolution: { OPEN: 1, INVESTIGATING: 0, FIX_IN_PROGRESS: 0, RESOLVED: 6, REOPENED: 0 } });
    expect(series!.labels).toEqual(['Open', 'Investigating', 'Fix in progress', 'Reopened', 'Resolved']);
    expect(series!.series[1].data).toEqual([5, 2, 1, 1, 3]);
    expect(backlogComparisonSeries(SUMMARY, { ...SUMMARY, failedTaskRunsByResolution: undefined })).toBeNull();
  });
});
