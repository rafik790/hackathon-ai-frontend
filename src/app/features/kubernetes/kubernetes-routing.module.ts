import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { KubernetesComponent } from './components/kubernetes/kubernetes.component';

const routes: Routes = [{ path: '', title: 'Kubernetes', component: KubernetesComponent }];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class KubernetesRoutingModule {}
