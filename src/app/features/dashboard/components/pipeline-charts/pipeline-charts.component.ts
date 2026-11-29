import { ChangeDetectionStrategy, Component, EventEmitter, Input, OnChanges, Output } from '@angular/core';
import { DashboardSummary, TrendResponse } from '../../../../core/models/dashboard.models';
import { LoadState } from '../../../../core/models/load-state';
import {
  SeriesData,
  backlogComparisonSeries,
  durationTrendSeries,
  hasAnyValue,
  rateComparisonSeries,
  rateTrendSeries,
} from '../../../../shared/charts/chart-series';

/**
 * Pipeline reliability of the selected window in tabs: runs by status, success vs failure rate, average duration and
 * this period next to the previous one. Rates and durations are over completed runs; buckets without one are gaps.
 */
@Component({
  selector: 'app-pipeline-charts',
  standalone: false,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './pipeline-charts.component.html',
  styles: [
    `
      @use 'tokens' as t;
      :host { display: block; min-width: 0; }
      .chart { position: relative; width: 100%; height: 260px; padding-top: t.$space-3; }
      .empty, .caption { font-size: t.$fs-sm; color: t.$text-muted; margin: t.$space-4 0 t.$space-2; }
      .caption { font-size: t.$fs-xs; margin: t.$space-2 0 0; }
      .compare { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: t.$space-4; }
      h3 { font-size: t.$fs-sm; margin: t.$space-3 0 0; font-weight: t.$fw-semibold; }
      @include t.respond-below(t.$bp-md) { .compare { grid-template-columns: minmax(0, 1fr); } }
    `,
  ],
})
export class PipelineChartsComponent implements OnChanges {
  @Input({ required: true }) trends!: LoadState<TrendResponse>;
  @Input() summary: DashboardSummary | null = null;
  /** The previous window of the same length and namespace; null while unknown or not comparable. */
  @Input() previous: DashboardSummary | null = null;
  @Input() rangeLabel = '';
  @Output() readonly retry = new EventEmitter<void>();

  rates: SeriesData | null = null;
  durations: SeriesData | null = null;
  rateComparison: SeriesData | null = null;
  backlogComparison: SeriesData | null = null;
  hasRuns = false;

  ngOnChanges(): void {
    const trend = this.trends?.data;
    this.hasRuns = !!trend && trend.points.some((p) => p.total > 0);
    this.rates = trend ? rateTrendSeries(trend) : null;
    this.durations = trend ? durationTrendSeries(trend) : null;
    this.rateComparison = rateComparisonSeries(this.summary, this.previous);
    this.backlogComparison = backlogComparisonSeries(this.summary, this.previous);
  }

  get granularity(): string {
    return this.trends?.data?.granularity === 'HOUR' ? 'hour' : 'day';
  }

  readonly hasAnyValue = hasAnyValue;
}
