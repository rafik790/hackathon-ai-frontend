import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { MatTabsModule } from '@angular/material/tabs';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { RouterTestingModule } from '@angular/router/testing';
import { BehaviorSubject, of } from 'rxjs';
import { ResourceDetail } from '../../../../core/models/kubernetes.models';
import { FeatureFlagsService } from '../../../../core/services/feature-flags.service';
import { KubernetesApiService } from '../../../../core/services/kubernetes-api.service';
import { RefreshService } from '../../../../core/services/refresh.service';
import { KubernetesHealthComponent } from '../../../../shared/kubernetes/kubernetes-health.component';
import { clusterHealth, healthTrend, resourcePage, resourceRow } from '../../../../shared/kubernetes/testing/kubernetes.fixtures';
import { SharedModule } from '../../../../shared/shared.module';
import { ResourceDetailComponent } from '../resource-detail/resource-detail.component';
import { KubernetesComponent } from './kubernetes.component';

const DETAIL: ResourceDetail = {
  type: 'pods', name: 'api-2', namespace: 'shop', status: 'NOT_READY', createdAt: '2026-11-29T11:00:00Z',
  fields: { phase: 'Running', readyCondition: false, readyContainers: '0/1', node: 'node-1' },
  labels: { app: 'api' },
  conditions: [{ type: 'Ready', status: 'False', reason: 'ContainersNotReady', message: null, lastTransition: null }],
  containers: [{ name: 'app', image: 'registry/app:1', ready: false, restartCount: 4, state: 'waiting', reason: 'CrashLoopBackOff', message: 'back-off',
    exitCode: null, lastTerminationReason: 'Error', lastExitCode: 1 }],
  events: [{ namespace: 'shop', type: 'Warning', reason: 'BackOff', object: 'Pod/api-2', message: 'Back-off restarting', firstSeen: null,
    lastSeen: '2026-11-29T11:58:00Z', count: 7 }],
  retrievedAt: '2026-11-29T11:59:50Z',
};

describe('KubernetesComponent', () => {
  let fixture: ComponentFixture<KubernetesComponent>;
  let params: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let api: jasmine.SpyObj<KubernetesApiService>;
  let navigate: jasmine.Spy;

  const render = (query: Record<string, string> = {}, setup: () => void = () => undefined): HTMLElement => {
    params = new BehaviorSubject(convertToParamMap(query));
    api = jasmine.createSpyObj<KubernetesApiService>('api', ['health', 'trend', 'namespaces', 'resources', 'detail']);
    api.health.and.returnValue(of(clusterHealth()));
    api.trend.and.returnValue(of(healthTrend()));
    api.namespaces.and.returnValue(of({ namespaces: ['batch', 'payments', 'shop'], source: 'cluster', error: null }));
    api.resources.and.returnValue(of(resourcePage([resourceRow(), resourceRow({ name: 'web-1', status: 'RUNNING', healthy: true, ready: '1/1' })])));
    api.detail.and.returnValue(of(DETAIL));
    setup();
    TestBed.configureTestingModule({
      declarations: [KubernetesComponent, ResourceDetailComponent, KubernetesHealthComponent],
      imports: [SharedModule, MatTabsModule, NoopAnimationsModule, RouterTestingModule],
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
      providers: [
        { provide: KubernetesApiService, useValue: api },
        { provide: ActivatedRoute, useValue: { queryParamMap: params.asObservable() } },
        { provide: RefreshService, useValue: { trigger$: of(undefined), refresh: () => undefined } },
        { provide: FeatureFlagsService, useValue: { reliabilityAgent$: of(false) } },
      ],
    });
    navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    fixture = TestBed.createComponent(KubernetesComponent);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };
  const text = (element: Element | null): string => (element as HTMLElement | null)?.innerText?.replace(/\s+/g, ' ').trim() ?? '';
  const lastQuery = (): Record<string, unknown> => navigate.calls.mostRecent().args[1].queryParams;

  it('shows health and Pods of all namespaces by default', () => {
    const element = render();

    expect(api.health).toHaveBeenCalledWith(null);
    expect(api.trend).toHaveBeenCalledWith(null, '24h');
    expect(api.resources).toHaveBeenCalledWith({ type: 'pods', namespace: null, search: null, status: null, hideTekton: false, page: 0, size: 20 });
    expect(element.querySelector('app-kubernetes-health')).not.toBeNull();
    expect(text(element.querySelector('.type-tab.active'))).toContain('Pods');
    expect(element.querySelectorAll('.type-tab').length).toBe(12);
    expect(text(element.querySelector('.explorer .subtitle'))).toContain('All namespaces');
  });

  it('applies the namespace, type, status, Tekton and paging filters from the URL', () => {
    render({ namespace: 'shop', type: 'deployments', status: 'DEGRADED', page: '2', size: '50', hideTekton: 'true' });

    expect(api.health).toHaveBeenCalledWith('shop');
    expect(api.resources).toHaveBeenCalledWith({ type: 'deployments', namespace: 'shop', search: null, status: 'DEGRADED', hideTekton: true, page: 2, size: 50 });
  });

  it('switches type and resets the status filter and page', () => {
    const element = render({ status: 'RUNNING', page: '3' });
    const nodes = Array.from(element.querySelectorAll<HTMLButtonElement>('.type-tab')).find((b) => text(b).includes('Nodes'))!;
    nodes.click();

    expect(lastQuery()).toEqual({ type: 'nodes', status: null, page: null });
  });

  it('says that cluster-scoped resources ignore the namespace', () => {
    const element = render({ type: 'nodes', namespace: 'shop' });
    expect(text(element.querySelector('.explorer .subtitle'))).toContain('Cluster-scoped: the namespace filter does not apply');
  });

  it('searches after a pause and starts on the first page', fakeAsync(() => {
    render({ page: '2' });
    fixture.componentInstance.search.setValue('api');
    tick(300);

    expect(lastQuery()).toEqual({ search: 'api', page: null });
  }));

  it('shows details of a clicked row', () => {
    const element = render();
    element.querySelector<HTMLElement>('tr.mat-mdc-row')!.click();
    fixture.detectChanges();

    expect(api.detail).toHaveBeenCalledWith('pods', 'shop', 'api-2');
    const detail = text(element.querySelector('app-resource-detail'));
    expect(detail).toContain('CrashLoopBackOff');
    expect(detail).toContain('Ready containers 0/1');
    expect(detail).toContain('BackOff Back-off restarting');
    expect(detail).toContain('app=api');
  });

  it('reports a forbidden or incomplete list instead of showing it as complete', () => {
    render();
    api.resources.and.returnValue(of(resourcePage([], { complete: false, forbidden: true,
      error: 'list pods in all namespaces is not permitted for the application\'s service account (HTTP 403)' })));
    params.next(convertToParamMap({ status: 'FAILED' }));
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    expect(text(element.querySelector('.explorer .notice'))).toContain('not permitted');
    expect(text(element.querySelector('.explorer .notice'))).toContain('docs/rbac/kubernetes-explorer-rbac.yaml');
    expect(text(element.querySelector('app-data-table'))).toContain('Not permitted');
  });

  it('says when only the monitored namespaces could be offered', () => {
    const element = render({}, () =>
      api.namespaces.and.returnValue(of({ namespaces: ['hackathon'], source: 'monitored', error: 'list namespaces is not permitted' })));

    expect(text(element.querySelector('.page-stack > .notice'))).toContain('only the monitored namespaces are offered');
  });
});
