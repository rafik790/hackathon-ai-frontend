import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { RouterTestingModule } from '@angular/router/testing';
import { AgentInvestigation } from '../../../../core/models/agent-investigation.models';
import { LoadState } from '../../../../core/models/load-state';
import { SharedModule } from '../../../../shared/shared.module';
import { AiActivityComponent } from './ai-activity.component';

export function investigation(change: Partial<AgentInvestigation> = {}): AgentInvestigation {
  return {
    id: 1, targetType: 'TASK_RUN', targetName: 'demo-build-x7k2p-deploy', namespace: 'hackathon', taskRunId: 41, pipelineRunId: 14,
    status: 'COMPLETED', stepCount: 4, toolCallCount: 3, summary: 'The deploy service account cannot create Deployments.', rootCause: null,
    failureCategory: 'PERMISSION_DENIED', confidence: 0.8, report: null, errorMessage: null, provider: 'anthropic', model: 'm',
    inputTokens: 1, outputTokens: 1, createdAt: new Date().toISOString(), startedAt: null, completedAt: new Date().toISOString(),
    ...change,
  } as AgentInvestigation;
}

describe('AiActivityComponent', () => {
  let fixture: ComponentFixture<AiActivityComponent>;

  const render = (state: LoadState<readonly AgentInvestigation[]>): HTMLElement => {
    TestBed.configureTestingModule({ declarations: [AiActivityComponent], imports: [SharedModule, NoopAnimationsModule, RouterTestingModule] });
    fixture = TestBed.createComponent(AiActivityComponent);
    fixture.componentInstance.state = state;
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };
  const text = (element: Element | null): string => element?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

  it('lists the newest investigations with status and result, linked to their run', () => {
    const element = render({ loading: false, error: null, data: [
      investigation(),
      investigation({ id: 2, targetType: 'PIPELINE_RUN', targetName: 'demo-build-a1b2c', status: 'FAILED', errorMessage: 'The daily AI quota is exhausted' }),
      investigation({ id: 3, status: 'RUNNING', stepCount: 2, taskRunId: null }),
    ] });

    const rows = Array.from(element.querySelectorAll('.list li'));
    expect(text(rows[0])).toContain('demo-build-x7k2p-deploy');
    expect(text(rows[0])).toContain('The deploy service account cannot create Deployments.');
    expect(rows[0].querySelector('a')?.getAttribute('href')).toBe('/task-runs/41');
    expect(rows[1].querySelector('a')?.getAttribute('href')).toBe('/pipeline-runs/14');
    expect(text(rows[1])).toContain('The daily AI quota is exhausted');
    expect(text(rows[2])).toContain('Investigating · 2 steps so far');
    expect(rows[2].querySelector('a')).toBeNull();
  });

  it('says when the investigation feature is switched off or there is nothing yet', () => {
    let element = render({ loading: false, data: null, error: { status: 409, title: 'Conflict', message: 'disabled', path: null, fieldErrors: [] } });
    expect(text(element)).toContain('AI investigation is switched off');
    expect(element.querySelector('app-error-state')).toBeNull();
    TestBed.resetTestingModule();

    element = render({ loading: false, data: [], error: null });
    expect(text(element)).toContain('No investigations yet');
  });
});
