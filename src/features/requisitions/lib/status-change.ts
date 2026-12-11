import type { RequisitionRecord } from '@/features/requisitions/lib/types';
import { REQUISITION_STATUSES, type RequisitionStatus } from '@/lib/requisition-status';

export function latestStatusChange(changes: RequisitionRecord['statusChanges']) {
  let latest: { status: RequisitionStatus; changeDate: string } | undefined;
  let latestTime = -Infinity;
  for (const status of REQUISITION_STATUSES) {
    const changeDate = changes?.[status]?.changeDate;
    if (!changeDate) continue;
    const time = Date.parse(changeDate);
    if (time > latestTime) {
      latest = { status, changeDate };
      latestTime = time;
    }
  }
  return latest;
}
