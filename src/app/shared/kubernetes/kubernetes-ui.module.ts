import { NgModule } from '@angular/core';
import { MatTabsModule } from '@angular/material/tabs';
import { ChartsModule } from '../charts/charts.module';
import { SharedModule } from '../shared.module';
import { KubernetesHealthComponent } from './kubernetes-health.component';

/** Kubernetes health summary and charts, shared by the Overview and the Kubernetes page (both lazy). */
@NgModule({
  declarations: [KubernetesHealthComponent],
  imports: [SharedModule, ChartsModule, MatTabsModule],
  exports: [KubernetesHealthComponent],
})
export class KubernetesUiModule {}
