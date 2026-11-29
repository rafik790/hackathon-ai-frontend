import { ChangeDetectionStrategy, Component } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, combineLatest, distinctUntilChanged, map, of, shareReplay, startWith, switchMap } from 'rxjs';
import { TIME_RANGE_PRESETS, TimeRangePreset, parseTimeRangePreset } from '../../../../core/models/dashboard.models';
import { loadOnTrigger } from '../../../../core/models/load-state';
import { CollectorStatusStore } from '../../../../core/services/collector-status.store';
import { FeatureFlagsService } from '../../../../core/services/feature-flags.service';
import { PreferencesService } from '../../../../core/services/preferences.service';
import { RefreshService } from '../../../../core/services/refresh.service';
import { collectorHealth } from '../../../../core/utils/collector-health';
import { DashboardSummary } from '../../../../core/models/dashboard.models';
import { DashboardFilters } from '../../models/dashboard-view.models';
import { DashboardService } from '../../services/dashboard.service';

/**
 * Overview: current Kubernetes health of all namespaces first, then pipeline reliability of a time window (metrics,
 * charts), recent AI investigations and the most recent failures.
 */
@Component({
  selector: 'app-dashboard',
  standalone: false,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './dashboard.component.html',
  styleUrls: ['./dashboard.component.scss'],
})
export class DashboardComponent {
  /** Window and namespace live in the URL (?range=24h&namespace=ci). */
  readonly filters$ = this.route.queryParamMap.pipe(
    map((params): DashboardFilters => ({
      range: parseTimeRangePreset(params.get('range')) ?? this.preferences.snapshot.defaultRange,
      namespace: params.get('namespace') || null,
    })),
    distinctUntilChanged((a, b) => a.range === b.range && a.namespace === b.namespace),
    shareReplay({ bufferSize: 1, refCount: true }),
  );

  private readonly trigger$ = combineLatest([this.filters$, this.refresh.trigger$]).pipe(map(([filters]) => filters));

  readonly summary$ = loadOnTrigger(this.trigger$, (f) => this.dashboard.summary(f)).pipe(shareReplay({ bufferSize: 1, refCount: true }));
  readonly trends$ = loadOnTrigger(this.trigger$, (f) => this.dashboard.trends(f)).pipe(shareReplay({ bufferSize: 1, refCount: true }));

  /**
   * The previous window of the same length, for comparisons. Tagged with the window and namespace it belongs to, so a
   * comparison is never made with the previous period of other filters while they change.
   */
  private readonly previous$ = combineLatest([this.summary$.pipe(map((state) => state.data), distinctUntilChanged()), this.filters$]).pipe(
    switchMap(([summary, filters]) =>
      summary
        ? this.dashboard.previousSummary(summary, filters).pipe(
            map((data) => ({ key: windowKey(summary, filters), data })),
            catchError(() => of(null)),
          )
        : of(null),
    ),
    startWith(null),
    shareReplay({ bufferSize: 1, refCount: true }),
  );

  private readonly comparable$ = combineLatest([this.summary$, this.filters$, this.previous$]).pipe(
    map(([state, filters, previous]) => ({
      state,
      filters,
      previous: state.data && previous && previous.key === windowKey(state.data, filters) ? previous.data : null,
    })),
  );

  readonly kpis$ = this.comparable$.pipe(map(({ state, filters, previous }) => this.dashboard.kpis(state.data, filters, previous)));

  /** The latest completed pattern analysis; not tied to the window, which the tile says. */
  private readonly patterns$ = loadOnTrigger(this.refresh.trigger$, () => this.dashboard.latestPatterns()).pipe(
    map((state) => state.data),
    shareReplay({ bufferSize: 1, refCount: true }),
  );
  readonly operationalKpis$ = combineLatest([this.comparable$, this.patterns$]).pipe(
    map(([{ state, filters, previous }, patterns]) => this.dashboard.operationalKpis(state.data, filters, previous, patterns)),
  );

  /** Pipeline charts: this window's summary and, when comparable, the previous window's. */
  readonly comparison$ = this.comparable$.pipe(map(({ state, previous }) => ({ summary: state.data, previous })));

  /** Current Kubernetes state of all namespaces (or the selected one); not tied to the time window. */
  readonly kubernetes$ = loadOnTrigger(this.trigger$, (f) => this.dashboard.kubernetesHealth(f)).pipe(shareReplay({ bufferSize: 1, refCount: true }));
  /** Stored Kubernetes health snapshots of the window. */
  readonly kubernetesTrend$ = loadOnTrigger(this.trigger$, (f) => this.dashboard.kubernetesTrend(f)).pipe(
    shareReplay({ bufferSize: 1, refCount: true }),
  );
  readonly investigations$ = loadOnTrigger(this.trigger$, (f) => this.dashboard.recentInvestigations(f)).pipe(
    shareReplay({ bufferSize: 1, refCount: true }),
  );
  readonly agentEnabled$ = this.features.reliabilityAgent$;

  readonly collector$ = this.collectorStore.state$.pipe(
    map((state) => ({ ...state, health: state.error && !state.data ? ('UNREACHABLE' as const) : collectorHealth(state.data) })),
  );
  /** Monitored namespaces at once, then every namespace of the cluster as well. */
  readonly namespaces$ = this.collectorStore.namespaces$.pipe(
    distinctUntilChanged((a, b) => a.join() === b.join()),
    switchMap((monitored) => this.dashboard.namespaces(monitored).pipe(startWith(monitored))),
    shareReplay({ bufferSize: 1, refCount: true }),
  );
  readonly presets = TIME_RANGE_PRESETS;

  constructor(
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly dashboard: DashboardService,
    private readonly refresh: RefreshService,
    private readonly preferences: PreferencesService,
    private readonly collectorStore: CollectorStatusStore,
    private readonly features: FeatureFlagsService,
  ) {}

  setRange(range: TimeRangePreset): void {
    this.updateQuery({ range });
  }

  setNamespace(namespace: string | null): void {
    this.updateQuery({ namespace });
  }

  reload(): void {
    this.refresh.refresh();
  }

  rangeLabel(range: TimeRangePreset): string {
    return this.presets.find((p) => p.value === range)?.label ?? range;
  }

  private updateQuery(params: Partial<Record<'range' | 'namespace', string | null>>): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams: params, queryParamsHandling: 'merge', replaceUrl: true });
  }
}

function windowKey(summary: DashboardSummary, filters: DashboardFilters): string {
  return `${summary.from}|${summary.to}|${filters.namespace ?? ''}`;
}
