import { ChangeDetectionStrategy, Component, DestroyRef, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl } from '@angular/forms';
import { PageEvent } from '@angular/material/paginator';
import { ActivatedRoute, Router } from '@angular/router';
import { BehaviorSubject, combineLatest, debounceTime, distinctUntilChanged, map, of, shareReplay, switchMap } from 'rxjs';
import {
  RESOURCE_TYPES,
  ResourceQuery,
  ResourceRow,
  ResourceType,
  ResourceTypeInfo,
  parseResourceType,
} from '../../../../core/models/kubernetes.models';
import { LoadState, loadOnTrigger } from '../../../../core/models/load-state';
import { FeatureFlagsService } from '../../../../core/services/feature-flags.service';
import { KubernetesApiService } from '../../../../core/services/kubernetes-api.service';
import { RefreshService } from '../../../../core/services/refresh.service';
import { statusPresentation } from '../../../../shared/utils/status';
import { resourceColumns } from '../../kubernetes-columns';

interface Selection {
  readonly type: ResourceType;
  readonly namespace: string | null;
  readonly name: string;
}

const PAGE_SIZES = [20, 50, 100] as const;

/**
 * Kubernetes page: current health of application workloads (all namespaces or one) and a read-only explorer of one
 * resource type at a time with search, status filter, paging and details. Every filter lives in the URL.
 */
@Component({
  selector: 'app-kubernetes',
  standalone: false,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './kubernetes.component.html',
  styleUrls: ['./kubernetes.component.scss'],
})
export class KubernetesComponent implements OnInit {
  readonly types = RESOURCE_TYPES;
  readonly pageSizes = PAGE_SIZES;
  readonly search = new FormControl('', { nonNullable: true });

  readonly query$ = this.route.queryParamMap.pipe(
    map((params): ResourceQuery => {
      const size = Number(params.get('size'));
      return {
        type: parseResourceType(params.get('type')) ?? 'pods',
        namespace: params.get('namespace') || null,
        search: params.get('search') || null,
        status: params.get('status') || null,
        hideTekton: params.get('hideTekton') === 'true',
        page: Math.max(0, Number(params.get('page')) || 0),
        size: (PAGE_SIZES as readonly number[]).includes(size) ? size : 20,
      };
    }),
    distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
    shareReplay({ bufferSize: 1, refCount: true }),
  );

  private readonly namespace$ = this.query$.pipe(map((q) => q.namespace), distinctUntilChanged());
  private readonly namespaceTrigger$ = combineLatest([this.namespace$, this.refresh.trigger$]).pipe(map(([ns]) => ns));

  readonly health$ = loadOnTrigger(this.namespaceTrigger$, (ns) => this.api.health(ns)).pipe(shareReplay({ bufferSize: 1, refCount: true }));
  readonly trend$ = loadOnTrigger(this.namespaceTrigger$, (ns) => this.api.trend(ns, '24h')).pipe(shareReplay({ bufferSize: 1, refCount: true }));
  readonly namespaces$ = loadOnTrigger(this.refresh.trigger$, () => this.api.namespaces()).pipe(shareReplay({ bufferSize: 1, refCount: true }));
  readonly page$ = loadOnTrigger(combineLatest([this.query$, this.refresh.trigger$]).pipe(map(([q]) => q)), (q) => this.api.resources(q)).pipe(
    shareReplay({ bufferSize: 1, refCount: true }),
  );
  readonly columns$ = this.query$.pipe(map((q) => resourceColumns(q.type)), distinctUntilChanged());
  readonly typeInfo$ = this.query$.pipe(map((q) => RESOURCE_TYPES.find((t) => t.type === q.type) as ResourceTypeInfo));

  private readonly selection$ = new BehaviorSubject<Selection | null>(null);
  readonly selected$ = this.selection$.asObservable();
  readonly detail$ = combineLatest([this.selection$, this.refresh.trigger$]).pipe(
    switchMap(([selection]) =>
      selection
        ? loadOnTrigger(of(selection), (s) => this.api.detail(s.type, s.namespace, s.name))
        : of<LoadState<never> | null>(null),
    ),
    shareReplay({ bufferSize: 1, refCount: true }),
  );

  readonly agentEnabled$ = this.features.reliabilityAgent$;

  constructor(
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly api: KubernetesApiService,
    private readonly refresh: RefreshService,
    private readonly features: FeatureFlagsService,
    private readonly destroyRef: DestroyRef,
  ) {}

  ngOnInit(): void {
    this.query$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((q) => {
      if (this.search.value !== (q.search ?? '')) {
        this.search.setValue(q.search ?? '', { emitEvent: false });
      }
    });
    this.search.valueChanges.pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe((search) => this.updateQuery({ search: search.trim() || null, page: null }));
    // A selection belongs to one type and scope.
    this.query$.pipe(map((q) => `${q.type}|${q.namespace ?? ''}`), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.selection$.next(null));
  }

  setType(type: ResourceType): void {
    this.updateQuery({ type, status: null, page: null });
  }

  setNamespace(namespace: string | null): void {
    this.updateQuery({ namespace, page: null });
  }

  setStatus(status: string | null): void {
    this.updateQuery({ status, page: null });
  }

  setHideTekton(hide: boolean): void {
    this.updateQuery({ hideTekton: hide ? 'true' : null, page: null });
  }

  onPage(event: PageEvent): void {
    this.updateQuery({ page: event.pageIndex ? String(event.pageIndex) : null, size: event.pageSize === 20 ? null : String(event.pageSize) });
  }

  select(row: ResourceRow, type: ResourceType): void {
    this.selection$.next({ type, namespace: row.namespace, name: row.name });
  }

  closeDetail(): void {
    this.selection$.next(null);
  }

  reload(): void {
    this.refresh.refresh();
  }

  statusLabel(status: string): string {
    return statusPresentation(status).label;
  }

  readonly highlight = (row: ResourceRow): boolean => !row.healthy;
  readonly rowLabel = (row: ResourceRow): string => `Show details of ${row.name}`;

  private updateQuery(params: Record<string, string | null>): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams: params, queryParamsHandling: 'merge', replaceUrl: true });
  }
}
