import { ChangeDetectionStrategy, Component, EventEmitter, Input, OnChanges, Output } from '@angular/core';
import { ClusterHealth, HealthTrend } from '../../core/models/kubernetes.models';
import { LoadState } from '../../core/models/load-state';
import { CHART_COLORS } from '../charts/chart-theme';
import {
  SeriesData,
  Slice,
  clusterTrendSeries,
  countSeries,
  deploymentSeries,
  hasAnyValue,
  hasValues,
  namespaceSeries,
  podSlices,
} from '../charts/chart-series';

export type HealthTab = 'pods' | 'deployments' | 'namespaces' | 'warnings' | 'trend';

/**
 * Current health of application workloads in all namespaces or one: a summary strip, charts in tabs and the unhealthy
 * workloads. Tekton execution Pods are excluded by the backend and only counted here. Current state, not the selected
 * time window; only the trend tab is history (stored snapshots).
 */
@Component({
  selector: 'app-kubernetes-health',
  standalone: false,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './kubernetes-health.component.html',
  styleUrls: ['./kubernetes-health.component.scss'],
})
export class KubernetesHealthComponent implements OnChanges {
  @Input({ required: true }) state!: LoadState<ClusterHealth>;
  /** Stored history; null hides the trend tab. */
  @Input() trend: LoadState<HealthTrend> | null = null;
  @Input() trendLabel = '';
  /** Link to the Kubernetes page (Overview). */
  @Input() explorerLink = false;
  @Input() agentEnabled = false;
  @Input() shownWorkloads = 8;
  @Output() readonly retry = new EventEmitter<void>();

  warningsBy: 'reason' | 'namespace' = 'reason';

  slices: Slice[] = [];
  deployments: SeriesData | null = null;
  namespaces: SeriesData | null = null;
  byReason: SeriesData | null = null;
  byNamespace: SeriesData | null = null;
  trendSeries: SeriesData | null = null;
  readonly hasValues = hasValues;

  ngOnChanges(): void {
    const health = this.state?.data;
    this.slices = health && !health.pods.error ? podSlices(health.pods) : [];
    this.deployments = health && !health.deployments.error ? deploymentSeries(health.deploymentReadiness) : null;
    this.namespaces = health && !health.pods.error ? namespaceSeries(health.namespaces.filter((n) => n.pods > 0)) : null;
    this.byReason = health && !health.warnings.error ? countSeries(health.warnings.byReason, 'Warning events') : null;
    this.byNamespace = health && !health.warnings.error ? countSeries(health.warnings.byNamespace, 'Warning events', CHART_COLORS.danger) : null;
    const points = this.trend?.data?.points ?? [];
    this.trendSeries = points.length > 1 && this.trend?.data ? clusterTrendSeries(this.trend.data) : null;
  }

  get hasTrend(): boolean {
    return hasAnyValue(this.trendSeries);
  }

  get forbidden(): boolean {
    return !!this.state.data?.issues.some((i) => i.forbidden);
  }

  /** Pixel height for horizontal bar charts: grows with the number of bars, within limits. */
  barHeight(series: SeriesData | null): number {
    return Math.min(420, Math.max(160, (series?.labels.length ?? 0) * 26 + 48));
  }
}
