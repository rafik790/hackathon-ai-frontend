import { TimeRangePreset } from '../../../core/models/dashboard.models';
import { KpiComparison } from '../../../shared/components/kpi-card/kpi-card.component';
import { StatusTone } from '../../../shared/utils/status';

export interface DashboardFilters {
  readonly range: TimeRangePreset;
  readonly namespace: string | null;
}

export interface KpiView {
  readonly id: string;
  readonly label: string;
  readonly value: string | number | null;
  readonly icon: string;
  readonly tone: StatusTone | 'primary';
  readonly caption: string | null;
  readonly link: string | null;
  readonly queryParams: Record<string, string> | null;
  /** Change against the previous period of the same length; null when there is nothing reliable to compare. */
  readonly comparison?: KpiComparison | null;
  /** Loading of a tile whose data comes from its own request. */
  readonly loading?: boolean;
}

/** The latest completed failure pattern analysis, or why there is none. */
export interface PatternSummary {
  readonly state: 'ok' | 'none' | 'disabled' | 'error';
  readonly patternCount: number | null;
  readonly period: string | null;
  readonly completedAt: string | null;
  readonly namespace: string | null;
}
