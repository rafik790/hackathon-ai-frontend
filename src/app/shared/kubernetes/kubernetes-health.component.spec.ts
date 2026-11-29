import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatTabsModule } from '@angular/material/tabs';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { RouterTestingModule } from '@angular/router/testing';
import { ClusterHealth, HealthTrend } from '../../core/models/kubernetes.models';
import { LoadState } from '../../core/models/load-state';
import { SharedModule } from '../shared.module';
import { KubernetesHealthComponent } from './kubernetes-health.component';
import { clusterHealth, healthTrend } from './testing/kubernetes.fixtures';

describe('KubernetesHealthComponent', () => {
  let fixture: ComponentFixture<KubernetesHealthComponent>;

  const render = (state: LoadState<ClusterHealth>, trend: LoadState<HealthTrend> | null = null, explorerLink = true): HTMLElement => {
    TestBed.configureTestingModule({
      declarations: [KubernetesHealthComponent],
      imports: [SharedModule, MatTabsModule, NoopAnimationsModule, RouterTestingModule],
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
    });
    fixture = TestBed.createComponent(KubernetesHealthComponent);
    fixture.componentRef.setInput('state', state);
    fixture.componentRef.setInput('trend', trend);
    fixture.componentRef.setInput('explorerLink', explorerLink);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };
  const text = (element: Element | null): string => (element as HTMLElement | null)?.innerText?.replace(/\s+/g, ' ').trim() ?? '';
  // Eyebrows are upper-cased by CSS, which innerText applies.
  const stats = (element: HTMLElement): string[] => Array.from(element.querySelectorAll('.stat')).map((e) => text(e).toLowerCase());
  const openTab = async (element: HTMLElement, label: string): Promise<void> => {
    const tab = Array.from(element.querySelectorAll<HTMLElement>('[role="tab"]')).find((t) => text(t).startsWith(label))!;
    tab.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  it('summarizes phases, readiness, Deployments, warnings and Nodes and says what is excluded', () => {
    const element = render({ loading: false, data: clusterHealth(), error: null });

    expect(stats(element)).toEqual([
      'pods 12 7 ready', 'running 8 1 not ready', 'pending 1', 'failed 1', 'unknown 0', 'deployments 3 / 4 ready · 1 not ready',
      'warnings · 60 min 5', 'nodes 2 / 2 ready · cluster-wide',
    ]);
    expect(text(element)).toContain('3 Tekton execution Pods are not counted');
    expect(text(element)).toContain('Running is the Pod phase; ready means the Ready condition is true.');
    expect(text(element.querySelector('.subtitle'))).toContain('all namespaces');
  });

  it('lists unhealthy workloads with their status and links to the Kubernetes page', () => {
    const element = render({ loading: false, data: clusterHealth({ namespace: 'shop', scope: 'namespace shop' }), error: null });

    const rows = Array.from(element.querySelectorAll('.simple-table tbody tr')).map(text);
    expect(rows[0]).toContain('shop api Deployment Degraded');
    expect(rows[0]).toContain('1/3');
    expect(rows[1]).toContain('CrashLoopBackOff');
    const link = element.querySelector<HTMLAnchorElement>('a[href^="/kubernetes"]')!;
    expect(link.getAttribute('href')).toBe('/kubernetes?namespace=shop');
  });

  it('renders the charts in tabs, one at a time', async () => {
    const element = render({ loading: false, data: clusterHealth(), error: null }, { loading: false, data: healthTrend(), error: null });

    expect(element.querySelector('app-doughnut-chart')).not.toBeNull();
    await openTab(element, 'Deployments');
    expect(element.querySelector('app-horizontal-bar-chart')).not.toBeNull();
    expect(text(element)).toContain('2 unavailable replicas');
    await openTab(element, 'Trend');
    expect(element.querySelector('app-line-trend-chart')).not.toBeNull();
    expect(text(element)).toContain('Stored snapshots every 5 min · 3 points');
  });

  it('never invents a trend: explains missing history', async () => {
    const element = render({ loading: false, data: clusterHealth(), error: null }, { loading: false, data: healthTrend(0, false), error: null });
    await openTab(element, 'Trend');

    expect(element.querySelector('app-line-trend-chart')).toBeNull();
    expect(text(element)).toContain('History is not being collected');
  });

  it('reports missing permissions per section with the RBAC reference', () => {
    const forbidden = 'list pods in all namespaces is not permitted for the application\'s service account (HTTP 403)';
    const element = render({
      loading: false,
      data: clusterHealth({
        pods: { ...clusterHealth().pods, error: forbidden },
        issues: [{ section: 'Pods', message: forbidden, forbidden: true }],
      }),
      error: null,
    });

    expect(text(element.querySelector('.issues'))).toContain('Pods: ' + forbidden);
    expect(text(element.querySelector('.issues'))).toContain('docs/rbac/kubernetes-explorer-rbac.yaml');
    expect(stats(element)[0]).toBe('pods —');
    expect(text(element.querySelector('.workloads')).toLowerCase()).toContain('(incomplete)');
    expect(text(element)).toContain(forbidden);
  });

  it('shows loading, error and stale states', () => {
    let element = render({ loading: true, data: null, error: null });
    expect(element.querySelector('app-loading-skeleton')).not.toBeNull();

    TestBed.resetTestingModule();
    element = render({ loading: false, data: null, error: { status: 503, title: 'Unavailable', message: 'down', path: null, fieldErrors: [] } });
    expect(element.querySelector('app-error-state')).not.toBeNull();

    TestBed.resetTestingModule();
    element = render({ loading: false, data: clusterHealth(), error: { status: 503, title: 'Unavailable', message: 'down', path: null, fieldErrors: [] } });
    expect(text(element.querySelector('.stale'))).toContain('Could not refresh: down');
    expect(stats(element).length).toBe(8);
  });
});
