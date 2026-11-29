import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { AgentInvestigation } from '../../../../core/models/agent-investigation.models';
import { LoadState } from '../../../../core/models/load-state';

/**
 * The newest AI agent investigations with their status and result; each opens the run it is about, where the full
 * investigation is shown. Uses the existing investigation API; the agent may be switched off (409).
 */
@Component({
  selector: 'app-ai-activity',
  standalone: false,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './ai-activity.component.html',
  styleUrls: ['./ai-activity.component.scss'],
})
export class AiActivityComponent {
  @Input({ required: true }) state!: LoadState<readonly AgentInvestigation[]>;
  /** Offer the Reliability Agent page. */
  @Input() agentEnabled = false;
  @Output() readonly retry = new EventEmitter<void>();

  get disabled(): boolean {
    return this.state.error?.status === 409;
  }

  /** The run page that shows the investigation; null when the run is no longer stored. */
  link(investigation: AgentInvestigation): unknown[] | null {
    if (investigation.targetType === 'TASK_RUN') {
      return investigation.taskRunId === null ? null : ['/task-runs', investigation.taskRunId];
    }
    return investigation.pipelineRunId === null ? null : ['/pipeline-runs', investigation.pipelineRunId];
  }

  result(investigation: AgentInvestigation): string {
    switch (investigation.status) {
      case 'COMPLETED':
        return investigation.report?.title || investigation.summary || investigation.rootCause || 'Completed without a summary';
      case 'FAILED':
        return investigation.errorMessage ?? 'Ended without a report';
      case 'RUNNING':
        return `Investigating · ${investigation.stepCount} steps so far`;
      default:
        return 'Queued';
    }
  }

  trackById(_: number, investigation: AgentInvestigation): number {
    return investigation.id;
  }
}
