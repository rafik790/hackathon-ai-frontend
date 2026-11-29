import { ClusterHealth, HealthTrend, ResourcePage, ResourceRow } from '../../../core/models/kubernetes.models';

/** Application workloads of three namespaces; 3 Tekton execution Pods excluded. */
export function clusterHealth(overrides: Partial<ClusterHealth> = {}): ClusterHealth {
  return {
    scope: 'all namespaces',
    namespace: null,
    retrievedAt: '2026-11-29T11:59:50Z',
    pods: { total: 12, running: 8, pending: 1, failed: 1, succeeded: 2, unknown: 0, ready: 7, runningNotReady: 1, tektonExcluded: 3, error: null },
    deployments: { total: 4, ready: 3, unready: 1, desiredReplicas: 7, readyReplicas: 5, unavailableReplicas: 2, error: null },
    nodes: { total: 2, ready: 2, notReady: 0, error: null },
    warnings: {
      windowMinutes: 60, count: 5, tektonExcluded: 2,
      byReason: [{ name: 'BackOff', count: 3 }, { name: 'FailedScheduling', count: 2 }],
      byNamespace: [{ name: 'shop', count: 3 }, { name: 'payments', count: 2 }],
      error: null,
    },
    deploymentReadiness: [
      { namespace: 'shop', name: 'api', desired: 3, ready: 1, available: 1, unavailable: 2 },
      { namespace: 'shop', name: 'web', desired: 2, ready: 2, available: 2, unavailable: 0 },
    ],
    namespaces: [
      { namespace: 'shop', pods: 6, healthyPods: 4, unhealthyPods: 2, unreadyDeployments: 1, warnings: 3 },
      { namespace: 'payments', pods: 4, healthyPods: 3, unhealthyPods: 1, unreadyDeployments: 0, warnings: 2 },
      { namespace: 'batch', pods: 2, healthyPods: 2, unhealthyPods: 0, unreadyDeployments: 0, warnings: 0 },
    ],
    unhealthyWorkloads: [
      { kind: 'Deployment', namespace: 'shop', name: 'api', status: 'DEGRADED', replicas: '1/3', reason: 'MinimumReplicasUnavailable' },
      { kind: 'Pod', namespace: 'shop', name: 'api-2', status: 'NOT_READY', replicas: '0/1', reason: 'app: CrashLoopBackOff' },
      { kind: 'Pod', namespace: 'payments', name: 'worker-0', status: 'PENDING', replicas: '0/1', reason: 'Unschedulable' },
    ],
    unhealthyWorkloadCount: 3,
    issues: [],
    ...overrides,
  };
}

export function healthTrend(points = 3, collecting = true): HealthTrend {
  return {
    scope: 'all namespaces', from: '2026-11-28T12:00:00Z', to: '2026-11-29T12:00:00Z', intervalMinutes: 5, collecting,
    points: Array.from({ length: points }, (_, i) => ({
      at: new Date(Date.parse('2026-11-29T10:00:00Z') + i * 300_000).toISOString(),
      pods: 12, unhealthyPods: i, failedPods: 0, pendingPods: 1, runningNotReadyPods: 0, unreadyDeployments: 1, warnings: 2 + i, unhealthyWorkloads: i + 1,
    })),
  };
}

export function resourceRow(overrides: Partial<ResourceRow> = {}): ResourceRow {
  return {
    name: 'api-2', namespace: 'shop', status: 'NOT_READY', ready: '0/1', createdAt: '2026-11-29T11:00:00Z', healthy: false, tektonExecution: false,
    attributes: { node: 'node-1', restarts: 4, reason: 'app: CrashLoopBackOff' },
    ...overrides,
  };
}

export function resourcePage(items: ResourceRow[] = [resourceRow()], overrides: Partial<ResourcePage> = {}): ResourcePage {
  return {
    type: 'pods', scope: 'all namespaces', clusterScoped: false, items, totalElements: items.length, page: 0, size: 20, complete: true,
    error: null, forbidden: false, retrievedAt: '2026-11-29T11:59:50Z',
    statusOptions: ['RUNNING', 'NOT_READY', 'PENDING', 'FAILED', 'SUCCEEDED', 'UNKNOWN'],
    ...overrides,
  };
}
