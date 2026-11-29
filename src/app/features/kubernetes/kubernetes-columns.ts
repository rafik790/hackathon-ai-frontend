import { ResourceRow, ResourceType } from '../../core/models/kubernetes.models';
import { TableColumn } from '../../shared/components/data-table/data-table.models';

type Column = TableColumn<ResourceRow>;

/** Age of a resource, e.g. 45s, 12m, 5h, 3d. */
export function formatAge(iso: string | null, now: number = Date.now()): string | null {
  if (!iso) {
    return null;
  }
  const seconds = Math.max(0, Math.floor((now - Date.parse(iso)) / 1000));
  if (seconds < 120) {
    return `${seconds}s`;
  }
  if (seconds < 7200) {
    return `${Math.floor(seconds / 60)}m`;
  }
  if (seconds < 172_800) {
    return `${Math.floor(seconds / 3600)}h`;
  }
  return `${Math.floor(seconds / 86_400)}d`;
}

/** An attribute as table text; empty values are shown as a dash by the table. */
export function attr(row: ResourceRow, key: string): string | null {
  const value = row.attributes[key];
  if (value === null || value === undefined || value === '') {
    return null;
  }
  return String(value);
}

const TEKTON_LABELS: Readonly<Record<string, string>> = { TaskRun: 'Tekton TaskRun Pod', AffinityAssistant: 'Tekton affinity assistant' };

const name = (clusterScoped: boolean): Column => ({
  key: 'name',
  header: 'Name',
  kind: 'primary',
  value: (r) => r.name,
  secondary: (r) => {
    const tekton = r.tektonExecution ? TEKTON_LABELS[attr(r, 'tekton') ?? ''] ?? 'Tekton execution Pod' : null;
    return [clusterScoped ? null : r.namespace, tekton].filter(Boolean).join(' · ') || null;
  },
});
const status = (secondary?: (r: ResourceRow) => string | null): Column => ({ key: 'status', header: 'Status', kind: 'status', value: (r) => r.status, secondary, width: '140px' });
const ready = (header = 'Ready'): Column => ({ key: 'ready', header, value: (r) => r.ready, width: '90px' });
const age: Column = { key: 'age', header: 'Age', value: (r) => formatAge(r.createdAt), width: '70px' };
const text = (key: string, header: string, hideBelow?: 'md' | 'lg', kind: 'text' | 'mono' = 'text'): Column =>
  ({ key, header, kind, value: (r) => attr(r, key), hideBelow });
const time = (key: string, header: string, hideBelow?: 'md' | 'lg'): Column => ({ key, header, kind: 'datetime', value: (r) => attr(r, key), hideBelow });

/** Columns of the resource explorer per type; values come from the row's attributes. */
export function resourceColumns(type: ResourceType): Column[] {
  switch (type) {
    case 'pods':
      return [name(false), status((r) => attr(r, 'reason')), ready('Containers'), text('restarts', 'Restarts'), text('node', 'Node', 'md', 'mono'), age];
    case 'deployments':
      return [name(false), status((r) => attr(r, 'reason')), ready(), text('available', 'Available'), text('unavailable', 'Unavailable', 'md'), age];
    case 'replicasets':
      return [name(false), status(), ready(), text('owner', 'Owner', 'md'), age];
    case 'statefulsets':
    case 'daemonsets':
      return [name(false), status(), ready(), age];
    case 'services':
      return [name(false), { ...status(), header: 'Type' }, text('clusterIP', 'Cluster IP', undefined, 'mono'), text('ports', 'Ports', 'md'), age];
    case 'jobs':
      return [name(false), status((r) => attr(r, 'reason')), text('succeeded', 'Succeeded'), text('failed', 'Failed'), text('owner', 'Owner', 'lg'), age];
    case 'cronjobs':
      return [name(false), status(), text('schedule', 'Schedule', undefined, 'mono'), time('lastSchedule', 'Last schedule', 'md'), time('lastSuccessful', 'Last success', 'lg'), age];
    case 'persistentvolumeclaims':
      return [name(false), status(), text('requested', 'Requested'), text('storageClass', 'Storage class', 'md'), text('volume', 'Volume', 'lg', 'mono'), age];
    case 'events':
      return [
        time('lastSeen', 'Last seen'),
        { key: 'type', header: 'Type', kind: 'status', value: (r) => r.status, width: '110px' },
        { key: 'reason', header: 'Reason', kind: 'primary', value: (r) => attr(r, 'reason'), secondary: (r) => r.namespace },
        text('object', 'Object', undefined, 'mono'),
        text('message', 'Message', 'md'),
        text('count', 'Count'),
        time('firstSeen', 'First seen', 'lg'),
      ];
    case 'nodes':
      return [name(true), status((r) => attr(r, 'pressure')), text('roles', 'Roles'), text('kubeletVersion', 'Kubelet', 'md'), age];
    case 'namespaces':
      return [name(true), status(), age];
  }
}
