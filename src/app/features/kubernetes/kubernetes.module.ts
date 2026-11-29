import { NgModule } from '@angular/core';
import { KubernetesUiModule } from '../../shared/kubernetes/kubernetes-ui.module';
import { SharedModule } from '../../shared/shared.module';
import { KubernetesComponent } from './components/kubernetes/kubernetes.component';
import { ResourceDetailComponent } from './components/resource-detail/resource-detail.component';
import { KubernetesRoutingModule } from './kubernetes-routing.module';

@NgModule({
  declarations: [KubernetesComponent, ResourceDetailComponent],
  imports: [SharedModule, KubernetesUiModule, KubernetesRoutingModule],
})
export class KubernetesModule {}
