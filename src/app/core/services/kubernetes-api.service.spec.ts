import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { APP_CONFIG } from '../config/app-config';
import { KubernetesApiService } from './kubernetes-api.service';

describe('KubernetesApiService', () => {
  let api: KubernetesApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [{ provide: APP_CONFIG, useValue: { apiBaseUrl: '/api/v1' } }],
    });
    api = TestBed.inject(KubernetesApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reads health of all namespaces or one, and the stored trend', () => {
    api.health(null).subscribe();
    api.health('shop').subscribe();
    api.trend(null, '7d').subscribe();

    expect(http.expectOne('/api/v1/kubernetes/health').request.method).toBe('GET');
    http.expectOne('/api/v1/kubernetes/health?namespace=shop');
    http.expectOne('/api/v1/kubernetes/health/trend?range=7d');
  });

  it('sends only the filters that are set', () => {
    api.resources({ type: 'pods', namespace: null, search: ' api ', status: 'NOT_READY', hideTekton: true, page: 2, size: 50 }).subscribe();
    api.resources({ type: 'nodes', namespace: null, search: null, status: null, hideTekton: false, page: 0, size: 20 }).subscribe();
    api.detail('pods', 'shop', 'api-2').subscribe();
    api.namespaces().subscribe();

    http.expectOne('/api/v1/kubernetes/resources?type=pods&search=api&status=NOT_READY&hideTekton=true&page=2&size=50');
    http.expectOne('/api/v1/kubernetes/resources?type=nodes&page=0&size=20');
    http.expectOne('/api/v1/kubernetes/resources/detail?type=pods&namespace=shop&name=api-2');
    http.expectOne('/api/v1/kubernetes/namespaces');
  });
});
