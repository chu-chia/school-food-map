import { openStatusLabels } from '../../domain/labels';
import type { OpenInfo } from '../../domain/types';

// 樣式見開發文件 §12.2
export function OpenBadge({ info }: { info: OpenInfo }) {
  let text = openStatusLabels[info.status];
  if (info.status === 'closing-soon' && info.closesAt) text += `（${info.closesAt}）`;
  if (info.status === 'closed' && info.opensAt) text += `・下次 ${info.opensAt}`;
  return <span className={`badge badge-${info.status}`}>{text}</span>;
}
