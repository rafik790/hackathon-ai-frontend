import { ChangeDetectionStrategy, Component, Input, OnChanges } from '@angular/core';
import { ChartData, ChartOptions } from 'chart.js';
import { CHART_COLORS, CHART_HOST_STYLES } from './chart-theme';
import { SeriesData, Slice } from './chart-series';

const AXIS_TICKS = { color: CHART_COLORS.axis };

/** Doughnut of slices with the total in the legend labels; used for the Pod status distribution. */
@Component({
  selector: 'app-doughnut-chart',
  standalone: false,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<canvas baseChart type="doughnut" [data]="data" [options]="options" role="img" [attr.aria-label]="ariaLabel"></canvas>`,
  styles: [CHART_HOST_STYLES],
})
export class DoughnutChartComponent implements OnChanges {
  @Input({ required: true }) slices: readonly Slice[] = [];
  @Input() ariaLabel = 'Distribution';

  data: ChartData<'doughnut'> = { labels: [], datasets: [] };
  readonly options: ChartOptions<'doughnut'> = {
    cutout: '62%',
    plugins: { legend: { position: 'right' } },
  };

  ngOnChanges(): void {
    this.data = {
      labels: this.slices.map((s) => `${s.label} (${s.value})`),
      datasets: [{ data: this.slices.map((s) => s.value), backgroundColor: this.slices.map((s) => s.color), borderWidth: 1 }],
    };
  }
}

/** Horizontal bars, stacked when there are several series: Deployment readiness, namespace workloads, warnings. */
@Component({
  selector: 'app-horizontal-bar-chart',
  standalone: false,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<canvas baseChart type="bar" [data]="data" [options]="options" role="img" [attr.aria-label]="ariaLabel"></canvas>`,
  styles: [CHART_HOST_STYLES],
})
export class HorizontalBarChartComponent implements OnChanges {
  @Input({ required: true }) series: SeriesData | null = null;
  @Input() ariaLabel = 'Bar chart';
  @Input() axisTitle = '';

  data: ChartData<'bar'> = { labels: [], datasets: [] };
  options: ChartOptions<'bar'> = {};

  ngOnChanges(): void {
    const stacked = (this.series?.series.length ?? 0) > 1;
    this.options = {
      indexAxis: 'y',
      interaction: { mode: 'index', intersect: false },
      plugins: { legend: { display: stacked } },
      datasets: { bar: { maxBarThickness: 18, borderRadius: 3 } },
      scales: {
        x: { stacked, beginAtZero: true, grid: { color: CHART_COLORS.grid }, border: { display: false }, ticks: { ...AXIS_TICKS, precision: 0 },
          title: { display: !!this.axisTitle, text: this.axisTitle, color: CHART_COLORS.axis, font: { size: 11 } } },
        y: { stacked, grid: { display: false }, ticks: { ...AXIS_TICKS, autoSkip: false, callback: shortLabel } },
      },
    };
    this.data = toChartData(this.series);
  }
}

/** Lines over time with gaps where a value is null: Kubernetes trend, success rate, average duration. */
@Component({
  selector: 'app-line-trend-chart',
  standalone: false,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<canvas baseChart type="line" [data]="data" [options]="options" role="img" [attr.aria-label]="ariaLabel"></canvas>`,
  styles: [CHART_HOST_STYLES],
})
export class LineTrendChartComponent implements OnChanges {
  @Input({ required: true }) series: SeriesData | null = null;
  @Input() ariaLabel = 'Trend';
  @Input() yTitle = '';
  /** e.g. 100 for percentages. */
  @Input() yMax: number | null = null;
  @Input() unit = '';

  data: ChartData<'line'> = { labels: [], datasets: [] };
  options: ChartOptions<'line'> = {};

  ngOnChanges(): void {
    const unit = this.unit;
    this.options = {
      interaction: { mode: 'index', intersect: false },
      spanGaps: false,
      elements: { point: { radius: 2, hoverRadius: 4 }, line: { tension: 0.25, borderWidth: 2 } },
      plugins: { tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${c.parsed.y === null ? '—' : c.parsed.y + unit}` } } },
      scales: {
        x: { grid: { display: false }, border: { color: CHART_COLORS.grid }, ticks: { ...AXIS_TICKS, maxRotation: 0, autoSkipPadding: 16 } },
        y: { beginAtZero: true, max: this.yMax ?? undefined, grid: { color: CHART_COLORS.grid }, border: { display: false },
          ticks: { ...AXIS_TICKS, precision: 0 }, title: { display: !!this.yTitle, text: this.yTitle, color: CHART_COLORS.axis, font: { size: 11 } } },
      },
    };
    const base = toChartData(this.series);
    this.data = {
      labels: base.labels,
      datasets: (this.series?.series ?? []).map((s) => ({ label: s.label, data: [...s.data] as (number | null)[], borderColor: s.color,
        backgroundColor: s.color, pointBackgroundColor: s.color, fill: false })),
    };
  }
}

/** Grouped vertical bars: this period next to the previous period of the same length. */
@Component({
  selector: 'app-comparison-bar-chart',
  standalone: false,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<canvas baseChart type="bar" [data]="data" [options]="options" role="img" [attr.aria-label]="ariaLabel"></canvas>`,
  styles: [CHART_HOST_STYLES],
})
export class ComparisonBarChartComponent implements OnChanges {
  @Input({ required: true }) series: SeriesData | null = null;
  @Input() ariaLabel = 'Comparison';
  @Input() unit = '';
  @Input() yMax: number | null = null;

  data: ChartData<'bar'> = { labels: [], datasets: [] };
  options: ChartOptions<'bar'> = {};

  ngOnChanges(): void {
    const unit = this.unit;
    this.options = {
      interaction: { mode: 'index', intersect: false },
      datasets: { bar: { maxBarThickness: 32, borderRadius: 3 } },
      plugins: { tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${c.parsed.y}${unit}` } } },
      scales: {
        x: { grid: { display: false }, ticks: AXIS_TICKS },
        y: { beginAtZero: true, max: this.yMax ?? undefined, grid: { color: CHART_COLORS.grid }, border: { display: false },
          ticks: { ...AXIS_TICKS, precision: 0, callback: (v) => `${v}${unit}` } },
      },
    };
    this.data = toChartData(this.series);
  }
}

function toChartData(series: SeriesData | null): ChartData<'bar'> {
  return {
    labels: [...(series?.labels ?? [])],
    datasets: (series?.series ?? []).map((s) => ({ label: s.label, data: [...s.data] as number[], backgroundColor: s.color })),
  };
}

/** Long names (namespace/deployment) are cut on the axis; the tooltip shows them whole. */
function shortLabel(this: { getLabelForValue(v: number): string }, value: string | number): string {
  const label = this.getLabelForValue(Number(value));
  return label.length > 28 ? `${label.slice(0, 27)}…` : label;
}
