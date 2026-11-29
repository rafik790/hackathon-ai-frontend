import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { ResourceDetail } from '../../../../core/models/kubernetes.models';
import { LoadState } from '../../../../core/models/load-state';

/** Status fields, conditions, containers, labels and recent events of one resource (read-only). */
@Component({
  selector: 'app-resource-detail',
  standalone: false,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './resource-detail.component.html',
  styleUrls: ['./resource-detail.component.scss'],
})
export class ResourceDetailComponent {
  @Input({ required: true }) state!: LoadState<ResourceDetail>;
  @Output() readonly closed = new EventEmitter<void>();
  @Output() readonly retry = new EventEmitter<void>();

  fieldEntries(detail: ResourceDetail): { key: string; value: string }[] {
    return Object.entries(detail.fields)
      .filter(([, v]) => v !== null && v !== undefined && v !== '')
      .map(([key, v]) => ({ key: humanize(key), value: format(v) }));
  }

  labelEntries(detail: ResourceDetail): { key: string; value: string }[] {
    return Object.entries(detail.labels).map(([key, value]) => ({ key, value }));
  }
}

function format(value: unknown): string {
  if (typeof value === 'boolean') {
    return value ? 'Yes' : 'No';
  }
  if (Array.isArray(value)) {
    return value.map(format).join(', ');
  }
  if (typeof value === 'object' && value !== null) {
    return Object.entries(value as Record<string, unknown>).map(([k, v]) => `${k}: ${format(v)}`).join(' · ');
  }
  return String(value);
}

function humanize(key: string): string {
  const words = key.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}
