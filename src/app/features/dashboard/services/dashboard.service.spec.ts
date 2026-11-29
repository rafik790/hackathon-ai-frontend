import { of, throwError } from 'rxjs';
import { DashboardSummary } from '../../../core/models/dashboard.models';
import { DashboardFilters, PatternSummary } from '../models/dashboard-view.models';
import { backlogComparison, durationComparison, previousWindow, rateComparison, unresolved } from './dashboard-comparisons';
import { DashboardService } from './dashboard.service';

function summary(change: Partial<DashboardSummary> = {}): DashboardSummary {
  return {
    from: '2026-11-22T12:00:00Z', to: '2026-11-29T12:00:00Z', totalExecutions: 50, successfulExecutions: 40, failedExecutions: 10,
    runningExecutions: 2, unknownExecutions: 0, successRate: 80, failureRate: 20, averageDurationMs: 120_000, p95DurationMs: 300_000,
    totalTaskRuns: 200, failedTaskRuns: 12, taskFailureRate: 6,
    failedTaskRunsByResolution: { OPEN: 5, INVESTIGATING: 2, FIX_IN_PROGRESS: 1, RESOLVED: 3, REOPENED: 1 },
    aiInvestigationsCompleted: 4,
    ...change,
  };
}

const FILTERS: DashboardFilters = { range: '7d', namespace: 'ci' };

describe('dashboard comparisons', () => {
  it('compares with the window of the same length just before', () => {
    expect(previousWindow(summary())).toEqual({ from: '2026-11-15T12:00:00.000Z', to: '2026-11-22T12:00:00.000Z' });
  });

  it('reports rate changes in percentage points, with the direction that is an improvement', () => {
    const before = summary({ successRate: 75, failureRate: 25 });

    expect(rateComparison(summary(), before, 'successRate', '7d')).toEqual({ text: '+5.0 pp vs previous 7 days', direction: 'better', change: 'up' });
    expect(rateComparison(summary(), before, 'failureRate', '7d')).toEqual({ text: '−5.0 pp vs previous 7 days', direction: 'better', change: 'down' });
    expect(rateComparison(before, summary(), 'failureRate', '24h')).toEqual({ text: '+5.0 pp vs previous 24 hours', direction: 'worse', change: 'up' });
    expect(rateComparison(summary(), summary({ successRate: 80.02 }), 'successRate', '7d')?.direction).toBe('same');
  });

  it('never invents a change without completed runs on both sides', () => {
    const empty = summary({ successfulExecutions: 0, failedExecutions: 0, successRate: 0, failureRate: 0, averageDurationMs: null });

    expect(rateComparison(empty, summary(), 'successRate', '7d')).toBeNull();
    expect(rateComparison(summary(), empty, 'successRate', '7d')).toEqual({
      text: 'No completed runs in the previous 7 days', direction: 'unknown', change: 'flat',
    });
    expect(durationComparison(summary(), empty, '7d')?.direction).toBe('unknown');
    expect(durationComparison(empty, summary(), '7d')).toBeNull();
  });

  it('reports the relative duration change; shorter is better', () => {
    expect(durationComparison(summary({ averageDurationMs: 90_000 }), summary(), '30d')).toEqual({
      text: '−25% vs previous 30 days', direction: 'better', change: 'down',
    });
    expect(durationComparison(summary({ averageDurationMs: 150_000 }), summary(), '7d')?.direction).toBe('worse');
  });

  it('counts the unresolved backlog from the resolution counts and compares it', () => {
    expect(unresolved(summary())).toBe(9);
    expect(unresolved(summary({ failedTaskRunsByResolution: undefined }))).toBeNull();
    const before = summary({ failedTaskRuns: 5, failedTaskRunsByResolution: { OPEN: 1, INVESTIGATING: 0, FIX_IN_PROGRESS: 0, RESOLVED: 4, REOPENED: 0 } });

    expect(backlogComparison(summary(), before, '7d')).toEqual({ text: '+8 vs previous 7 days (1 still open)', direction: 'worse', change: 'up' });
    expect(backlogComparison(before, summary(), '7d')?.direction).toBe('better');
    expect(backlogComparison(summary(), summary({ failedTaskRunsByResolution: undefined }), '7d')).toBeNull();
  });
});

describe('DashboardService tiles', () => {
  const service = new DashboardService(null as never, null as never, null as never, null as never, null as never);

  it('keeps the four existing tiles and their values, adding comparisons only with a previous period', () => {
    const without = service.kpis(summary(), FILTERS);
    const withPrevious = service.kpis(summary(), FILTERS, summary({ successRate: 70, failureRate: 30 }));

    expect(without.map((k) => [k.label, k.value])).toEqual([
      ['Success rate', '80.0%'], ['Failed pipeline runs', '10'], ['Failed task runs', '12'], ['Average duration', '2m 00s'],
    ]);
    expect(without.every((k) => !k.comparison)).toBeTrue();
    expect(withPrevious[0].comparison?.text).toBe('+10.0 pp vs previous 7 days');
    expect(withPrevious[1].comparison?.direction).toBe('better');
    expect(withPrevious.map((k) => k.value)).toEqual(without.map((k) => k.value));
  });

  it('adds running runs, the unresolved backlog, AI investigations and recurring patterns', () => {
    const patterns: PatternSummary = { state: 'ok', patternCount: 3, period: 'Last 7 days', completedAt: null, namespace: null };
    const tiles = service.operationalKpis(summary(), FILTERS, null, patterns);

    expect(tiles.map((k) => [k.id, k.value])).toEqual([['running', '2'], ['unresolved', '9'], ['investigations', '4'], ['patterns', '3']]);
    expect(tiles[0].queryParams).toEqual({ namespace: 'ci', status: 'running' });
    expect(tiles[1].caption).toBe('Of 12 failed task runs in this window · 1 reopened');
    expect(tiles[1].link).toBe('/failure-analysis');
    expect(tiles[1].queryParams).toEqual({ namespace: 'ci', range: '7d' });
    expect(tiles[2].link).toBeNull();
    expect(tiles[3].caption).toBe('Latest analysis: Last 7 days · all namespaces');
    expect(tiles[3].link).toBe('/failure-patterns');
  });

  it('shows a dash with the reason instead of a misleading value', () => {
    const older = summary({ failedTaskRunsByResolution: undefined, aiInvestigationsCompleted: undefined });
    const off: PatternSummary = { state: 'disabled', patternCount: null, period: null, completedAt: null, namespace: null };

    const tiles = service.operationalKpis(older, FILTERS, null, off);

    expect(tiles[1].value).toBe('—');
    expect(tiles[1].caption).toBe('Resolution tracking is not available');
    expect(tiles[2].value).toBe('—');
    expect(tiles[2].caption).toBe('Not reported by this backend version');
    expect(tiles[3].value).toBe('—');
    expect(tiles[3].caption).toBe('Pattern analysis is switched off');
    expect(service.operationalKpis(summary(), FILTERS, null, null)[3].loading).toBeTrue();
  });
});

describe('DashboardService namespaces', () => {
  const service = (namespaces: () => import('rxjs').Observable<unknown>) =>
    new DashboardService(null as never, null as never, null as never, null as never, { namespaces } as never);

  it('offers every cluster namespace together with the monitored ones, once each and sorted', (done) => {
    service(() => of({ namespaces: ['shop', 'ci', 'batch'], source: 'cluster', error: null })).namespaces(['hackathon', 'ci']).subscribe((list) => {
      expect(list).toEqual(['batch', 'ci', 'hackathon', 'shop']);
      done();
    });
  });

  it('falls back to the monitored namespaces when the cluster cannot be listed', (done) => {
    service(() => throwError(() => new Error('down'))).namespaces(['hackathon']).subscribe((list) => {
      expect(list).toEqual(['hackathon']);
      done();
    });
  });
});
