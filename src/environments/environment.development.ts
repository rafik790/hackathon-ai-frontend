import { AppEnvironment } from './environment.model';

/** Local development: `ng serve` proxies `/agent/api` and `/agent/actuator` to localhost:8080 (proxy.conf.json). */
export const environment: AppEnvironment = {
  production: false,
  appVersion: '1.0.0-dev',
  apiBaseUrl: 'http://52.66.203.52/tekton/api/v1',
  actuatorBaseUrl: 'http://52.66.203.52/tekton/actuator',
  apiDocsUrl: 'http://52.66.203.52/tekton/swagger-ui.html',
  autoRefreshIntervalMs: 30000,
};
