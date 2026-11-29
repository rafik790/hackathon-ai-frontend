import { DashboardSummary, TimeRangePreset } from '../../../core/models/dashboard.models';
import { KpiComparison } from '../../../shared/components/kpi-card/kpi-card.component';

/**
 * Comparisons of the selected window with the previous window of the same length. Every comparison is computed from
 * two real summaries; when one side has nothing to compare (no completed runs, no duration) the comparison says so
 * instead of showing a change.
 */

const PREVIOUS: Readonly<Record<TimeRangePreset, string>> = {
  '24h': 'previous 24 hours',
  '7d': 'previous 7 days',
  '30d': 'previous 30 days',
};

/** The window just before the given one, of the same length. */
export function previousWindow(summary: Pick<DashboardSummary, 'from' | 'to'>): { readonly from: string; readonly to: string } {
  const from = Date.parse(summary.from);
  const to = Date.parse(summary.to);
  return { from: new Date(from - (to - from)).toISOString(), to: new Date(from).toISOString() };
}

export function periodLabel(range: TimeRangePreset): string {
  return PREVIOUS[range] ?? 'previous period';
}

/** Completed runs exist, so the rates mean something. */
function completed(summary: DashboardSummary): boolean {
  return summary.successfulExecutions + summary.failedExecutions > 0;
}

function unknown(text: string): KpiComparison {
  return { text, direction: 'unknown', change: 'flat' };
}

/** Change of a rate in percentage points. */
export function rateComparison(current: DashboardSummary, previous: DashboardSummary, rate: 'successRate' | 'failureRate',
                               range: TimeRangePreset): KpiComparison | null {
  if (!completed(current)) {
    return null;
  }
  if (!completed(previous)) {
    return unknown(`No completed runs in the ${periodLabel(range)}`);
  }
  const diff = current[rate] - previous[rate];
  if (Math.abs(diff) < 0.05) {
    return { text: `No change vs ${periodLabel(range)}`, direction: 'same', change: 'flat' };
  }
  const higherIsBetter = rate === 'successRate';
  return {
    text: `${diff > 0 ? '+' : '−'}${Math.abs(diff).toFixed(1)} pp vs ${periodLabel(range)}`,
    direction: (diff > 0) === higherIsBetter ? 'better' : 'worse',
    change: diff > 0 ? 'up' : 'down',
  };
}

/** Relative change of the average duration; shorter is better. */
export function durationComparison(current: DashboardSummary, previous: DashboardSummary, range: TimeRangePreset): KpiComparison | null {
  if (current.averageDurationMs === null) {
    return null;
  }
  if (previous.averageDurationMs === null || previous.averageDurationMs <= 0) {
    return unknown(`No completed runs in the ${periodLabel(range)}`);
  }
  const percent = ((current.averageDurationMs - previous.averageDurationMs) / previous.averageDurationMs) * 100;
  if (Math.abs(percent) < 0.5) {
    return { text: `No change vs ${periodLabel(range)}`, direction: 'same', change: 'flat' };
  }
  return {
    text: `${percent > 0 ? '+' : '−'}${Math.abs(percent).toFixed(0)}% vs ${periodLabel(range)}`,
    direction: percent < 0 ? 'better' : 'worse',
    change: percent > 0 ? 'up' : 'down',
  };
}

/** Failed TaskRuns of the window that are not RESOLVED now; null when the backend has no resolution counts. */
export function unresolved(summary: DashboardSummary): number | null {
  const counts = summary.failedTaskRunsByResolution;
  return counts ? summary.failedTaskRuns - (counts.RESOLVED ?? 0) : null;
}

/**
 * Unresolved failures of this window compared with the failures of the previous window that are still unresolved
 * today; fewer is better.
 */
export function backlogComparison(current: DashboardSummary, previous: DashboardSummary, range: TimeRangePreset): KpiComparison | null {
  const now = unresolved(current);
  const before = unresolved(previous);
  if (now === null || before === null) {
    return null;
  }
  const diff = now - before;
  if (diff === 0) {
    return { text: `Same as ${periodLabel(range)} (${before})`, direction: 'same', change: 'flat' };
  }
  return {
    text: `${diff > 0 ? '+' : '−'}${Math.abs(diff)} vs ${periodLabel(range)} (${before} still open)`,
    direction: diff < 0 ? 'better' : 'worse',
    change: diff > 0 ? 'up' : 'down',
  };
}
