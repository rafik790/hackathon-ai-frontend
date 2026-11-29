import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { StatusTone } from '../../utils/status';

/**
 * Comparison with the previous equivalent period, computed from real data by the caller. better/worse say whether the
 * change is an improvement for this metric (fewer failures is better); same and unknown are neutral.
 */
export interface KpiComparison {
  readonly text: string;
  /** Colour: whether the change is an improvement. */
  readonly direction: 'better' | 'worse' | 'same' | 'unknown';
  /** Arrow: the sign of the change. */
  readonly change: 'up' | 'down' | 'flat';
}

/** Metric tile: value, label, icon and an optional caption. Never shows invented trends. */
@Component({
  selector: 'app-kpi-card',
  standalone: false,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './kpi-card.component.html',
  styleUrls: ['./kpi-card.component.scss'],
})
export class KpiCardComponent {
  @Input({ required: true }) label = '';
  @Input() value: string | number | null = null;
  @Input() icon = 'insights';
  @Input() tone: StatusTone | 'primary' = 'primary';
  /** Secondary line, e.g. "87.2% success rate". */
  @Input() caption: string | null = null;
  @Input() loading = false;
  /** For a name rather than a number. */
  @Input() textValue = false;
  /** Optional router link making the whole card navigable. */
  @Input() link: string | null = null;
  @Input() linkQueryParams: Record<string, string> | null = null;
  /** Optional comparison with the previous period; omitted when there is nothing reliable to compare with. */
  @Input() comparison: KpiComparison | null = null;

  comparisonIcon(change: KpiComparison['change']): string {
    return change === 'up' ? 'trending_up' : change === 'down' ? 'trending_down' : 'trending_flat';
  }
}
