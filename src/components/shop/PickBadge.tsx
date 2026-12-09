import { Award } from 'lucide-react';

import { isPick } from '../../content/picks';

/** 學長精選徽章；不是精選店家時不顯示 */
export function PickBadge({ shopId }: { shopId: string }) {
  if (!isPick(shopId)) return null;
  return (
    <span className="badge badge-pick">
      <Award size={12} aria-hidden="true" />
      學長精選
    </span>
  );
}
