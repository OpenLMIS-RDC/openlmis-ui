import { useSuspenseQueries } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  RecordSummary,
  RecordSummaryField,
  RecordSummaryFields,
  RecordSummaryHeading,
} from '@/components/display/record-summary';
import { formatDateValue, formatTimestamp } from '@/components/form/date-value';
import { Badge } from '@/components/ui/badge';
import { facilityOptions, processingPeriodOptions } from '@/features/reference-data/api/queries';
import { latestStatusChange } from '@/features/requisitions/lib/status-change';
import type { RequisitionRecord } from '@/features/requisitions/lib/types';
import { useDeploymentTimeZone } from '@/hooks/use-deployment-time-zone';
import { orEmpty } from '@/lib/empty-value';
import { REQUISITION_STATUS } from '@/lib/requisition-status';
import { TOUR_ANCHORS } from '@/lib/tour-anchors';

export function RequisitionHeader({ record }: { record: RequisitionRecord }) {
  const { t, i18n } = useTranslation();
  const [{ data: facility }, { data: period }] = useSuspenseQueries({
    queries: [
      facilityOptions(record.facility.id),
      processingPeriodOptions(record.processingPeriod.id),
    ],
  });
  const timeZone = useDeploymentTimeZone();
  const timestamp = (value?: string | null) =>
    formatTimestamp(value, i18n.language, { time: true, timeZone });
  const zone = facility.geographicZone;
  const latest = latestStatusChange(record.statusChanges);
  const status = REQUISITION_STATUS[record.status];
  const StatusIcon = status.icon;
  return (
    <div data-tour={TOUR_ANCHORS.requisitionHeader}>
      <RecordSummary>
        <RecordSummaryHeading>
          {t(
            record.emergency
              ? 'requisitions.requisition.emergency'
              : record.reportOnly
                ? 'requisitions.requisition.report-only'
                : 'requisitions.requisition.regular',
          )}
        </RecordSummaryHeading>
        <RecordSummaryFields>
          <RecordSummaryField label={t('requisitions.requisition.facility')}>
            {facility.code} - {facility.name}
          </RecordSummaryField>
          <RecordSummaryField label={t('requisitions.requisition.operated-by')}>
            {orEmpty(facility.operator?.name)}
          </RecordSummaryField>
          {zone?.level?.name && (
            <RecordSummaryField label={t('requisitions.requisition.geographic-level')}>
              {zone.level.name}
            </RecordSummaryField>
          )}
          {zone && (
            <RecordSummaryField label={t('requisitions.requisition.geographic-zone')}>
              {orEmpty(zone.name)}
            </RecordSummaryField>
          )}
          <RecordSummaryField label={t('requisitions.requisition.period')}>
            {t('requisitions.requisition.period-range', {
              start: formatDateValue(period.startDate, i18n.language),
              end: formatDateValue(period.endDate, i18n.language),
            })}
          </RecordSummaryField>
          {record.datePhysicalStockCountCompleted && (
            <RecordSummaryField label={t('requisitions.requisition.physical-count-date')}>
              {formatDateValue(record.datePhysicalStockCountCompleted, i18n.language)}
            </RecordSummaryField>
          )}
          <RecordSummaryField label={t('requisitions.requisition.created-at')}>
            {orEmpty(timestamp(record.createdDate))}
          </RecordSummaryField>
          <RecordSummaryField label={t('requisitions.requisition.latest-status-change')}>
            {latest
              ? t('requisitions.requisition.status-with-date', {
                  status: t(REQUISITION_STATUS[latest.status].labelKey),
                  date: timestamp(latest.changeDate),
                })
              : orEmpty(null)}
          </RecordSummaryField>
          <RecordSummaryField label={t('requisitions.requisition.status')}>
            <Badge variant={status.tone}>
              <StatusIcon data-icon="inline-start" />
              {t(status.labelKey)}
            </Badge>
          </RecordSummaryField>
        </RecordSummaryFields>
      </RecordSummary>
    </div>
  );
}
