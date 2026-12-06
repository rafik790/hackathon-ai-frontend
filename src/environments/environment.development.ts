import { AppEnvironment } from './environment.model';

/** Local development: `ng serve` proxies `/agent/api` and `/agent/actuator` to localhost:8080 (proxy.conf.json). */
export const environment: AppEnvironment = {
  production: false,
  appVersion: '1.0.0-dev',
  apiBaseUrl: 'http://13.206.199.60/agent/api/v1',
  actuatorBaseUrl: 'http://13.206.199.60/agent/actuator',
  apiDocsUrl: 'http://13.206.199.60/agent/swagger-ui.html',
  autoRefreshIntervalMs: 30000,
};
