import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatTabsModule } from '@angular/material/tabs';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { RouterTestingModule } from '@angular/router/testing';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { DashboardSummary } from '../../../../core/models/dashboard.models';
import { CollectorStatusStore } from '../../../../core/services/collector-status.store';
import { FeatureFlagsService } from '../../../../core/services/feature-flags.service';
import { PreferencesService } from '../../../../core/services/preferences.service';
import { RefreshService } from '../../../../core/services/refresh.service';
import { SharedModule } from '../../../../shared/shared.module';
import { PatternSummary } from '../../models/dashboard-view.models';
import { DashboardService } from '../../services/dashboard.service';
import { AiActivityComponent } from '../ai-activity/ai-activity.component';
import { investigation } from '../ai-activity/ai-activity.component.spec';
import { KubernetesHealthComponent } from '../../../../shared/kubernetes/kubernetes-health.component';
import { clusterHealth, healthTrend } from '../../../../shared/kubernetes/testing/kubernetes.fixtures';
import { DashboardComponent } from './dashboard.component';

const SUMMARY: DashboardSummary = {
  from: '2026-11-22T12:00:00Z', to: '2026-11-29T12:00:00Z', totalExecutions: 50, successfulExecutions: 40, failedExecutions: 10,
  runningExecutions: 2, unknownExecutions: 0, successRate: 80, failureRate: 20, averageDurationMs: 120_000, p95DurationMs: 300_000,
  totalTaskRuns: 200, failedTaskRuns: 12, taskFailureRate: 6,
  failedTaskRunsByResolution: { OPEN: 5, INVESTIGATING: 2, FIX_IN_PROGRESS: 1, RESOLVED: 3, REOPENED: 1 }, aiInvestigationsCompleted: 4,
};
const PATTERNS: PatternSummary = { state: 'ok', patternCount: 3, period: 'Last 7 days', completedAt: null, namespace: null };

describe('DashboardComponent', () => {
  let fixture: ComponentFixture<DashboardComponent>;
  let params: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let trigger: BehaviorSubject<void>;
  let service: jasmine.SpyObj<DashboardService>;

  const render = (): HTMLElement => {
    params = new BehaviorSubject(convertToParamMap({ range: '7d' }));
    trigger = new BehaviorSubject<void>(undefined);
    service = jasmine.createSpyObj<DashboardService>('dashboard', [
      'summary', 'previousSummary', 'trends', 'kubernetesHealth', 'kubernetesTrend', 'namespaces', 'recentInvestigations', 'latestPatterns', 'recentFailedPipelineRuns',
      'kpis', 'operationalKpis',
    ]);
    const real = new DashboardService(null as never, null as never, null as never, null as never, null as never);
    service.kpis.and.callFake(real.kpis.bind(real));
    service.operationalKpis.and.callFake(real.operationalKpis.bind(real));
    service.summary.and.returnValue(of(SUMMARY));
    service.previousSummary.and.returnValue(of({ ...SUMMARY, successRate: 70, failureRate: 30 }));
    service.trends.and.returnValue(of({ from: SUMMARY.from, to: SUMMARY.to, granularity: 'DAY', points: [] }));
    service.kubernetesHealth.and.returnValue(of(clusterHealth()));
    service.kubernetesTrend.and.returnValue(of(healthTrend()));
    service.namespaces.and.callFake((monitored) => of([...monitored, 'batch', 'shop']));
    service.recentInvestigations.and.returnValue(of([investigation()]));
    service.latestPatterns.and.returnValue(of(PATTERNS));
    TestBed.configureTestingModule({
      declarations: [DashboardComponent, KubernetesHealthComponent, AiActivityComponent],
      imports: [SharedModule, MatTabsModule, NoopAnimationsModule, RouterTestingModule],
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
      providers: [
        { provide: DashboardService, useValue: service },
        { provide: ActivatedRoute, useValue: { queryParamMap: params.asObservable() } },
        { provide: RefreshService, useValue: { trigger$: trigger.asObservable(), refresh: () => trigger.next() } },
        { provide: PreferencesService, useValue: { snapshot: { defaultRange: '24h' } } },
        { provide: CollectorStatusStore, useValue: { state$: of({ loading: false, data: null, error: null }), namespaces$: of(['ci', 'hackathon']) } },
        { provide: FeatureFlagsService, useValue: { reliabilityAgent$: of(true) } },
      ],
    });
    fixture = TestBed.createComponent(DashboardComponent);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };
  const text = (element: Element | null): string => element?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const cards = (element: HTMLElement, label: string): string[] =>
    Array.from(element.querySelectorAll(`[aria-label="${label}"] app-kpi-card`)).map(text);
  const ops = (element: HTMLElement): string[] => Array.from(element.querySelectorAll('[aria-label="Operational summary"] .op .op-text')).map(text);

  it('puts Kubernetes health first, then CI/CD metrics, pipeline charts, AI investigations and recent failures', () => {
    const element = render();
    const order = ['app-kubernetes-health', '[aria-label="Key metrics"]', '[aria-label="Operational summary"]', 'app-pipeline-charts',
      'app-ai-activity', 'app-recent-pipeline-runs'].map((selector) => element.querySelector(selector));
    expect(order.every((e) => e !== null)).toBeTrue();
    for (let i = 1; i < order.length; i++) {
      expect(order[i - 1]!.compareDocumentPosition(order[i]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    expect(text(element.querySelector('app-kubernetes-health'))).toContain('all namespaces');
    expect(element.querySelector('app-kubernetes-health a[href^="/kubernetes"]')).not.toBeNull();
  });

  it('offers every cluster namespace next to the monitored ones', (done) => {
    render();
    fixture.componentInstance.namespaces$.subscribe((namespaces) => {
      if (namespaces.length > 2) {
        expect(namespaces).toEqual(['ci', 'hackathon', 'batch', 'shop']);
        expect(service.namespaces).toHaveBeenCalledWith(['ci', 'hackathon']);
        done();
      }
    });
  });

  it('keeps the four key metrics and adds comparisons and a compact operational strip', () => {
    const element = render();

    const key = cards(element, 'Key metrics');
    expect(key.length).toBe(4);
    expect(key[0]).toContain('Success rate');
    expect(key[0]).toContain('80.0%');
    expect(key[0]).toContain('+10.0 pp vs previous 7 days');
    expect(service.previousSummary).toHaveBeenCalledWith(SUMMARY, { range: '7d', namespace: null });
    const operational = ops(element);
    expect(operational.map((c) => c.split(' ')[0])).toEqual(['Running', 'Unresolved', 'AI', 'Recurring']);
    expect(operational[1]).toContain('9');
    expect(operational[3]).toContain('3');
  });

  it('shows Kubernetes health and AI activity and follows the namespace filter', () => {
    const element = render();
    expect(element.querySelector('app-kubernetes-health')).not.toBeNull();
    expect(text(element.querySelector('app-ai-activity'))).toContain('demo-build-x7k2p-deploy');
    expect(service.kubernetesHealth).toHaveBeenCalledWith({ range: '7d', namespace: null });

    params.next(convertToParamMap({ range: '7d', namespace: 'hackathon' }));
    fixture.detectChanges();

    expect(service.kubernetesHealth).toHaveBeenCalledWith({ range: '7d', namespace: 'hackathon' });
    expect(service.kubernetesTrend).toHaveBeenCalledWith({ range: '7d', namespace: 'hackathon' });
    expect(service.recentInvestigations).toHaveBeenCalledWith({ range: '7d', namespace: 'hackathon' });
    expect(service.summary).toHaveBeenCalledWith({ range: '7d', namespace: 'hackathon' });
  });

  it('reloads every section on refresh', () => {
    render();
    const before = [service.summary, service.kubernetesHealth, service.recentInvestigations, service.latestPatterns, service.trends]
      .map((spy) => spy.calls.count());

    trigger.next();
    fixture.detectChanges();

    expect([service.summary, service.kubernetesHealth, service.recentInvestigations, service.latestPatterns, service.trends]
      .map((spy) => spy.calls.count())).toEqual(before.map((count) => count + 1));
  });

  it('keeps the other sections when one request fails and shows no comparison without a previous period', () => {
    const element = render();
    service.kubernetesHealth.and.returnValue(throwError(() => ({ status: 503, title: 'Unavailable', message: 'down', path: null, fieldErrors: [] })));
    service.previousSummary.and.returnValue(throwError(() => new Error('offline')));
    params.next(convertToParamMap({ range: '24h' }));
    fixture.detectChanges();

    // The last result stays visible, marked as not refreshed.
    expect(text(element.querySelector('app-kubernetes-health .stale'))).toContain('Could not refresh: down');
    expect(cards(element, 'Key metrics')[0]).toContain('80.0%');
    expect(cards(element, 'Key metrics')[0]).not.toContain('pp vs');
    expect(text(element.querySelector('app-ai-activity'))).toContain('demo-build-x7k2p-deploy');
  });
});
