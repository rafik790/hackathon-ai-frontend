# CI/CD Reliability AI Agent — Frontend

Angular 16 web console for the [hackathon-ai-agent](https://github.com/rafik790/hackathon-ai-agent) backend: Tekton
PipelineRun / TaskRun reliability, collector health and failure analysis. It is served from the root path (`/`).

| Repository | Role |
|---|---|
| [hackathon-ai-agent](https://github.com/rafik790/hackathon-ai-agent) | Spring Boot backend: collects Tekton executions, serves the REST API |
| hackathon-ai-frontend (this repo) | Angular UI, served by Nginx at `/` |

## Technology

Angular 16.2 (NgModules only; every component, directive and pipe declares `standalone: false`) · Angular Material /
CDK 16.2 · RxJS 7.8 · SCSS design system · Reactive Forms · Chart.js 4.4 + ng2-charts 5.0 · self-hosted Material
Icons (no CDN needed inside the cluster).

## Features

| Page | Route | What it shows |
|---|---|---|
| Overview | `/overview` | Success rate, failed pipeline and task runs, average duration, the execution trend and the recent failed pipeline runs. Time range (24h/7d/30d) and namespace are in the URL. |
| Pipeline Runs | `/pipeline-runs` | Server-side paged, sorted and filtered list (pipeline name, status, namespace, start date range). Filters live in the query string, so views can be bookmarked and survive refresh. |
| Pipeline Run details | `/pipeline-runs/:id` | Failure panel naming the first failing task with a link to its analysis, execution timeline with Gantt bars, details. |
| Task Runs | `/task-runs` | Same list capabilities, plus task-name and PipelineRun-name filters. |
| Task Run details | `/task-runs/:id` | Failure reason and message, details, link to the other tasks of the run. Failed TaskRuns also show their **Failure Analysis**: summary, root cause, category, severity, confidence, recommended actions and supporting evidence, and can be analysed again. |
| Monitoring | `/monitoring` | Four separate dimensions — application health, Kubernetes connectivity, collector health and pipeline execution health — plus the last collection cycle, configuration and Actuator health components. |
| Failure Analysis | `/failure-analysis` | Failed task runs, the most failing task and failure reason, recent failed task runs and the newest AI analyses. |
| Failure Patterns | `/failure-patterns` | Starts a **Pattern Analysis Agent** run for a period (7/30/90 days or custom) with an optional namespace and pipeline; lists past analyses. For the selected analysis it shows the execution status, start/finish time, step and tool-call counts and tokens, a timeline of the agent's persisted steps (tool, arguments, reasoning, outcome, result), and the report: statistics, patterns with root cause, evidence, frequency, first/last occurrence, affected pipelines and tasks, recurrence after resolution, team, priority, confidence with its explanation, preventive actions, evidence gaps and limitations. Failed analyses offer "Run again" with the same period and scope. No chat. |
| Settings | `/settings` | Backend info (`/actuator/info`), monitoring configuration, resolved API URLs with a connection test, browser-local display preferences. |

Shared behaviour: one refresh clock drives every page (toolbar refresh, auto-refresh 15 s – 5 min, paused while the
tab is hidden); in-flight requests are cancelled when a newer one starts; stale data stays on screen while
refreshing; loading skeletons, empty states and error states (with retry) everywhere; collapsible sidebar that
becomes a drawer below 960 px.

## Backend API integration

Every call goes to a real backend endpoint; no mock data ships with the app.

| Endpoint | Used by |
|---|---|
| `GET /api/v1/dashboard/summary?range&namespace` | Overview KPIs, Failure Analysis KPIs, Monitoring (pipeline health, last 24 h) |
| `GET /api/v1/dashboard/trends?range&namespace` | Overview execution trend |
| `GET /api/v1/pipelines?namespace&pipelineName&status&from&to&page&size&sort` | Pipeline Runs list, Overview recent failures |
| `GET /api/v1/pipelines/{id}` · `GET /api/v1/pipelines/{id}/tasks` | Pipeline Run details and timeline |
| `GET /api/v1/tasks?namespace&pipelineName&pipelineRunName&taskName&status&from&to&page&size&sort` | Task Runs list, Failure Analysis (failed tasks) |
| `GET /api/v1/tasks/{id}` | Task Run details |
| `GET /api/v1/tasks/{taskRunId}/analysis` | Failure Analysis of a failed TaskRun; polled while it is in progress (404 = no analysis) |
| `GET /api/v1/failure-analyses?category&severity&status&page&size&sort` | Failure Analysis page (newest analyses and their number) |
| `POST /api/v1/failure-evidence/{evidenceId}/analyse[?force=true]` | "Analyse again" after a failed analysis; "Re-analyse" of a completed one with `force=true` after a confirmation (new revision, uses AI quota). 202 = queued, 409/429 shown with the backend's message |
| `POST /api/v1/failure-pattern-analyses` · `GET /api/v1/failure-pattern-analyses?page&size&sort` · `GET /api/v1/failure-pattern-analyses/{id}` | Failure Patterns: start (also "Run again"), history, selected analysis; polled while `PENDING`/`RUNNING` |
| `GET /api/v1/failure-pattern-analyses/{id}/steps` | Failure Patterns: the agent's step timeline (read together with the analysis; a failure here does not hide the report) |
| `GET /api/v1/collector/status` | Top bar and sidebar collector status, namespace filter options, Monitoring, Settings |
| `GET /actuator/health` | Monitoring (application health and components) |
| `GET /actuator/info` | Settings (application information) |

Conventions followed: zero-based `page`, `size` capped at 100, `sort=<property>,<asc|desc>` limited to the backend's
allow-list, `from` inclusive / `to` exclusive on start time, `ErrorResponse` bodies mapped to typed errors by
`HttpErrorInterceptor`. Name filters are **exact matches** in the backend, and the UI says so.

### Not supported by the backend

Not shown in the UI:

- Requesting the first analysis of a TaskRun: the evidence id this needs is only part of analysis responses. The agent
  analyses recent failures by itself.
- A TaskRun time series, and TaskRun / PipelineRun parameters, results, labels and annotations.
- Partial-text search (the backend filters by exact name), notifications and user accounts.

The most failing task and failure reason are computed from the 100 most recent failed TaskRuns in the window (one API
page); the page says so when more failures exist.

## Project structure

```
src/app/
  core/          singletons: API services, interceptors, guard, stores, models (CoreModule)
  shared/        reusable components, pipes, directive, Material module (SharedModule)
    charts/      Chart.js components (ChartsModule, lazy: only Overview and Failure Analysis load Chart.js)
  layout/        shell, sidebar, top bar, breadcrumbs; routes to the lazy features (LayoutModule)
  features/
    dashboard/  pipeline-runs/  task-runs/  monitoring/  failure-analysis/  failure-patterns/  settings/  (and others)
src/styles/      design tokens, Material theme, utilities, Material overrides
nginx/           Nginx site template (SPA at / + backend proxy under /agent)
k8s/             Deployment, Service and Ingress
```

Reusable components: KPI card, status badge, page header, breadcrumb, data table, filter bar, date range filter,
time range selector, loading skeleton, empty state, error state, confirm dialog, duration, execution timeline,
refresh button, chart card, pending-feature panel; pipes `duration`, `relativeTime`, `firstFailedTask`; directive
`appCopyToClipboard`.

## Run locally

Requirements: Node.js 18 LTS (Angular 16 supports Node 16.14+ / 18.10+) and the backend on `localhost:8080`.

```powershell
npm ci
```

```powershell
npm start
```

Open <http://localhost:4200/>. `proxy.conf.json` forwards `/agent/api` and `/agent/actuator` to
`http://localhost:8080`, stripping `/agent`, exactly like the deployed Nginx.

| Command | Purpose |
|---|---|
| `npm run build` | Production build into `dist/cicd-reliability-ui` (base href `/`) |
| `npm test` | Unit tests (Karma, Chrome) |
| `npm run test:ci` | Headless single run with coverage |

## Configuration

`src/environments/environment.ts` — the SPA is served from the root (`<base href="/">`); backend URLs point at the
backend under its own `/agent` prefix:

| Key | Default | Meaning |
|---|---|---|
| `apiBaseUrl` | `http://65.0.96.142/agent/api/v1` | REST API base |
| `actuatorBaseUrl` | `http://65.0.96.142/agent/actuator` | Actuator base |
| `apiDocsUrl` | `http://65.0.96.142/agent/swagger-ui.html` | Swagger UI |
| `autoRefreshIntervalMs` | `30000` | Default auto-refresh interval |

## Docker

Multi-stage build: Node 18 builds the app, unprivileged Nginx (UID 101, port 8080) serves it at `/`.

```powershell
docker build -t ghcr.io/rafik790/hackathon-ai-frontend:1.0.0 .
```

```powershell
docker run --rm -p 8081:8080 -e BACKEND_URL=http://host.docker.internal:8080 ghcr.io/rafik790/hackathon-ai-frontend:1.0.0
```

Open <http://localhost:8081/>.

Nginx (`nginx/default.conf.template`):

- `/*` serves the SPA; unknown paths fall back to `/index.html`, so deep links and browser refresh work.
- `/agent/api/*`, `/agent/actuator/*`, `/agent/v3/api-docs*`, `/agent/swagger-ui*` are proxied to `BACKEND_URL`
  with `/agent` stripped.
- Hashed bundles are cached for a year, `index.html` is always revalidated, `/healthz` serves probes.
- `BACKEND_URL` is resolved per request (nginx starts even if the backend is not up yet) and must be a fully
  qualified name, e.g. `http://hackathon-ai-agent.<namespace>.svc.cluster.local:8080`.

## Kubernetes

1. Push the image, and set `image` and `BACKEND_URL` in `k8s/frontend.yaml` (use the namespace of the backend
   Service).
2. Apply it in the agent namespace:

   ```powershell
   kubectl apply -n <agent-namespace> -f k8s/frontend.yaml
   ```

3. Routing: the Ingress sends `/` to the frontend; the backend keeps its own `/agent` Ingress rule (the longer
   prefix wins). The rule has no `host`, so it keeps working when the EC2 public IP changes.
4. Allow the browser origin in the backend only if you serve the UI from a different origin; behind the same
   Ingress no CORS configuration is needed.


## Quality checks

- `npm run build` (production, strict TypeScript and strict templates) — passes, no budget warnings.
- `npm run test:ci` — unit tests for API services, error interceptor, load-state operator, guard, collector
  health, list-query state, duration formatting, failure aggregation, monitoring dimensions, status badge and
  execution timeline.
