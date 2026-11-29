import { HttpClient } from '@angular/common/http';
import { Inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { APP_CONFIG, joinUrl } from '../config/app-config';
import { TimeRangePreset } from '../models/dashboard.models';
import { ClusterHealth, HealthTrend, NamespaceList, ResourceDetail, ResourcePage, ResourceQuery, ResourceType } from '../models/kubernetes.models';
import { toHttpParams } from '../utils/http-params.util';
import { AppEnvironment } from '../../../environments/environment.model';

/** GET /api/v1/kubernetes/*: read-only cluster state, served by the backend (the browser never calls Kubernetes). */
@Injectable({ providedIn: 'root' })
export class KubernetesApiService {
  private readonly baseUrl: string;

  constructor(private readonly http: HttpClient, @Inject(APP_CONFIG) config: AppEnvironment) {
    this.baseUrl = joinUrl(config.apiBaseUrl, 'kubernetes');
  }

  /** Application workload health of all namespaces (null) or one. */
  health(namespace: string | null): Observable<ClusterHealth> {
    return this.http.get<ClusterHealth>(joinUrl(this.baseUrl, 'health'), { params: toHttpParams({ namespace }) });
  }

  trend(namespace: string | null, range: TimeRangePreset): Observable<HealthTrend> {
    return this.http.get<HealthTrend>(joinUrl(this.baseUrl, 'health/trend'), { params: toHttpParams({ namespace, range }) });
  }

  namespaces(): Observable<NamespaceList> {
    return this.http.get<NamespaceList>(joinUrl(this.baseUrl, 'namespaces'));
  }

  resources(query: ResourceQuery): Observable<ResourcePage> {
    return this.http.get<ResourcePage>(joinUrl(this.baseUrl, 'resources'), {
      params: toHttpParams({
        type: query.type,
        namespace: query.namespace,
        search: query.search,
        status: query.status,
        hideTekton: query.hideTekton ? 'true' : null,
        page: query.page,
        size: query.size,
      }),
    });
  }

  detail(type: ResourceType, namespace: string | null, name: string): Observable<ResourceDetail> {
    return this.http.get<ResourceDetail>(joinUrl(this.baseUrl, 'resources/detail'), { params: toHttpParams({ type, namespace, name }) });
  }
}
