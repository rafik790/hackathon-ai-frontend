import { RESOURCE_TYPES } from '../../core/models/kubernetes.models';
import { resourceRow } from '../../shared/kubernetes/testing/kubernetes.fixtures';
import { NAV_GROUPS } from '../../layout/navigation';
import { formatAge, resourceColumns } from './kubernetes-columns';

describe('Kubernetes explorer columns', () => {
  const now = Date.parse('2026-11-29T12:00:00Z');

  it('formats ages like kubectl', () => {
    expect(formatAge('2026-11-29T11:59:15Z', now)).toBe('45s');
    expect(formatAge('2026-11-29T11:48:00Z', now)).toBe('12m');
    expect(formatAge('2026-11-29T07:00:00Z', now)).toBe('5h');
    expect(formatAge('2026-11-26T12:00:00Z', now)).toBe('3d');
    expect(formatAge(null, now)).toBeNull();
  });

  it('has columns for every type and the required Pod details', () => {
    for (const t of RESOURCE_TYPES) {
      expect(resourceColumns(t.type).length).withContext(t.type).toBeGreaterThan(1);
    }
    const pods = resourceColumns('pods');
    expect(pods.map((c) => c.header)).toEqual(['Name', 'Status', 'Containers', 'Restarts', 'Node', 'Age']);
    const row = resourceRow();
    expect(pods[0].secondary!(row)).toBe('shop');
    expect(pods[1].secondary!(row)).toBe('app: CrashLoopBackOff');
    expect(pods[3].value!(row)).toBe('4');
    expect(resourceColumns('events').map((c) => c.header)).toEqual(['Last seen', 'Type', 'Reason', 'Object', 'Message', 'Count', 'First seen']);
  });

  it('marks Tekton execution Pods and leaves out the namespace of cluster-scoped resources', () => {
    const tekton = resourceRow({ tektonExecution: true, attributes: { tekton: 'TaskRun' } });
    expect(resourceColumns('pods')[0].secondary!(tekton)).toBe('shop · Tekton TaskRun Pod');
    expect(resourceColumns('nodes')[0].secondary!(resourceRow({ namespace: null }))).toBeNull();
  });

  it('is in the System section of the sidebar', () => {
    const system = NAV_GROUPS.find((g) => g.label === 'System')!;
    expect(system.items.map((i) => i.route)).toContain('/kubernetes');
  });
});
