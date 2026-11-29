import { NgModule } from '@angular/core';
import { MatTabsModule } from '@angular/material/tabs';
import { ChartsModule } from '../../shared/charts/charts.module';
import { KubernetesUiModule } from '../../shared/kubernetes/kubernetes-ui.module';
import { SharedModule } from '../../shared/shared.module';
import { AiActivityComponent } from './components/ai-activity/ai-activity.component';
import { DashboardComponent } from './components/dashboard/dashboard.component';
import { PipelineChartsComponent } from './components/pipeline-charts/pipeline-charts.component';
import { RecentPipelineRunsComponent } from './components/recent-pipeline-runs/recent-pipeline-runs.component';
import { DashboardRoutingModule } from './dashboard-routing.module';
import { DashboardService } from './services/dashboard.service';

@NgModule({
  declarations: [DashboardComponent, RecentPipelineRunsComponent, PipelineChartsComponent, AiActivityComponent],
  imports: [SharedModule, ChartsModule, MatTabsModule, KubernetesUiModule, DashboardRoutingModule],
  providers: [DashboardService],
})
export class DashboardModule {}
