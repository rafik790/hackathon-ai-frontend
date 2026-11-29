/**
 * Mirrors com.hackathon.agent.cluster.api.ClusterDtos: live, read-only Kubernetes state of GET /api/v1/kubernetes/*.
 * Current state, not a time window. A section that could not be read carries its own error.
 */

export interface PodSummary {
  readonly total: number;
  readonly running: number;
  readonly pending: number;
  readonly failed: number;
  readonly succeeded: number;
  readonly unknown: number;
  /** Pods whose Ready condition is True. */
  readonly ready: number;
  /** Running Pods whose Ready condition is not True. */
  readonly runningNotReady: number;
  /** Tekton execution Pods (TaskRun Pods, affinity assistants) left out of every other number. */
  readonly tektonExcluded: number;
  readonly error: string | null;
}

export interface DeploymentSummary {
  readonly total: number;
  readonly ready: number;
  readonly unready: number;
  readonly desiredReplicas: number;
  readonly readyReplicas: number;
  readonly unavailableReplicas: number;
  readonly error: string | null;
}

export interface NodeSummary {
  readonly total: number;
  readonly ready: number;
  readonly notReady: number;
  readonly error: string | null;
}

export interface NameCount {
  readonly name: string;
  readonly count: number;
}

export interface WarningSummary {
  readonly windowMinutes: number;
  readonly count: number;
  readonly tektonExcluded: number;
  readonly byReason: readonly NameCount[];
  readonly byNamespace: readonly NameCount[];
  readonly error: string | null;
}

export interface DeploymentReadiness {
  readonly namespace: string;
  readonly name: string;
  readonly desired: number;
  readonly ready: number;
  readonly available: number;
  readonly unavailable: number;
}

export interface NamespaceWorkloads {
  readonly namespace: string;
  readonly pods: number;
  readonly healthyPods: number;
  readonly unhealthyPods: number;
  readonly unreadyDeployments: number;
  readonly warnings: number;
}

export interface UnhealthyWorkload {
  readonly kind: string;
  readonly namespace: string;
  readonly name: string;
  readonly status: string;
  /** ready/desired for workloads, ready containers for Pods. */
  readonly replicas: string | null;
  readonly reason: string | null;
}

export interface ClusterIssue {
  readonly section: string;
  readonly message: string;
  /** A missing permission; see docs/rbac/kubernetes-explorer-rbac.yaml. */
  readonly forbidden: boolean;
}

export interface ClusterHealth {
  readonly scope: string;
  readonly namespace: string | null;
  readonly retrievedAt: string;
  readonly pods: PodSummary;
  readonly deployments: DeploymentSummary;
  readonly nodes: NodeSummary;
  readonly warnings: WarningSummary;
  /** Deployments with the most unavailable replicas first (at most 20). */
  readonly deploymentReadiness: readonly DeploymentReadiness[];
  /** Namespaces with the most unhealthy workloads first. */
  readonly namespaces: readonly NamespaceWorkloads[];
  readonly unhealthyWorkloads: readonly UnhealthyWorkload[];
  readonly unhealthyWorkloadCount: number;
  readonly issues: readonly ClusterIssue[];
}

export interface HealthPoint {
  readonly at: string;
  readonly pods: number;
  readonly unhealthyPods: number;
  readonly failedPods: number;
  readonly pendingPods: number;
  readonly runningNotReadyPods: number;
  readonly unreadyDeployments: number;
  readonly warnings: number;
  readonly unhealthyWorkloads: number;
}

/** Stored snapshots only; empty until the first one was taken. */
export interface HealthTrend {
  readonly scope: string;
  readonly from: string;
  readonly to: string;
  readonly intervalMinutes: number;
  /** Whether snapshots are being taken at all. */
  readonly collecting: boolean;
  readonly points: readonly HealthPoint[];
}

export interface NamespaceList {
  readonly namespaces: readonly string[];
  /** 'cluster', or 'monitored' when listing namespaces is not permitted. */
  readonly source: 'cluster' | 'monitored';
  readonly error: string | null;
}

export type ResourceType =
  | 'pods'
  | 'deployments'
  | 'replicasets'
  | 'statefulsets'
  | 'daemonsets'
  | 'services'
  | 'jobs'
  | 'cronjobs'
  | 'persistentvolumeclaims'
  | 'events'
  | 'nodes'
  | 'namespaces';

export interface ResourceTypeInfo {
  readonly type: ResourceType;
  readonly label: string;
  readonly icon: string;
  /** Nodes and namespaces: the namespace filter does not apply. */
  readonly clusterScoped: boolean;
}

export const RESOURCE_TYPES: readonly ResourceTypeInfo[] = [
  { type: 'pods', label: 'Pods', icon: 'widgets', clusterScoped: false },
  { type: 'deployments', label: 'Deployments', icon: 'layers', clusterScoped: false },
  { type: 'replicasets', label: 'ReplicaSets', icon: 'content_copy', clusterScoped: false },
  { type: 'statefulsets', label: 'StatefulSets', icon: 'storage', clusterScoped: false },
  { type: 'daemonsets', label: 'DaemonSets', icon: 'device_hub', clusterScoped: false },
  { type: 'services', label: 'Services', icon: 'lan', clusterScoped: false },
  { type: 'jobs', label: 'Jobs', icon: 'work_history', clusterScoped: false },
  { type: 'cronjobs', label: 'CronJobs', icon: 'schedule', clusterScoped: false },
  { type: 'persistentvolumeclaims', label: 'PVCs', icon: 'save', clusterScoped: false },
  { type: 'events', label: 'Events', icon: 'notifications', clusterScoped: false },
  { type: 'nodes', label: 'Nodes', icon: 'dns', clusterScoped: true },
  { type: 'namespaces', label: 'Namespaces', icon: 'folder', clusterScoped: true },
];

export function parseResourceType(value: string | null | undefined): ResourceType | null {
  return RESOURCE_TYPES.find((t) => t.type === value)?.type ?? null;
}

export interface ResourceRow {
  readonly name: string;
  readonly namespace: string | null;
  /** Badge value, e.g. RUNNING, NOT_READY, READY, DEGRADED, WARNING. */
  readonly status: string;
  readonly ready: string | null;
  readonly createdAt: string | null;
  readonly healthy: boolean;
  readonly tektonExecution: boolean;
  /** Type-specific columns, e.g. node and restarts of a Pod. */
  readonly attributes: Readonly<Record<string, unknown>>;
}

export interface ResourcePage {
  readonly type: ResourceType;
  readonly scope: string;
  readonly clusterScoped: boolean;
  readonly items: readonly ResourceRow[];
  readonly totalElements: number;
  readonly page: number;
  readonly size: number;
  /** False when a list was cut at the configured maximum or could not be read. */
  readonly complete: boolean;
  readonly error: string | null;
  readonly forbidden: boolean;
  readonly retrievedAt: string;
  readonly statusOptions: readonly string[];
}

export interface ResourceQuery {
  readonly type: ResourceType;
  readonly namespace: string | null;
  readonly search: string | null;
  readonly status: string | null;
  readonly hideTekton: boolean;
  readonly page: number;
  readonly size: number;
}

export interface ConditionView {
  readonly type: string;
  readonly status: string;
  readonly reason: string | null;
  readonly message: string | null;
  readonly lastTransition: string | null;
}

export interface ContainerView {
  readonly name: string;
  readonly image: string | null;
  readonly ready: boolean;
  readonly restartCount: number;
  readonly state: string | null;
  readonly reason: string | null;
  readonly message: string | null;
  readonly exitCode: number | null;
  readonly lastTerminationReason: string | null;
  readonly lastExitCode: number | null;
}

export interface EventView {
  readonly namespace: string | null;
  readonly type: string;
  readonly reason: string | null;
  readonly object: string | null;
  readonly message: string | null;
  readonly firstSeen: string | null;
  readonly lastSeen: string | null;
  readonly count: number | null;
}

export interface ResourceDetail {
  readonly type: ResourceType;
  readonly name: string;
  readonly namespace: string | null;
  readonly status: string;
  readonly createdAt: string | null;
  readonly fields: Readonly<Record<string, unknown>>;
  readonly labels: Readonly<Record<string, string>>;
  readonly conditions: readonly ConditionView[];
  readonly containers: readonly ContainerView[];
  readonly events: readonly EventView[];
  readonly retrievedAt: string;
}
