import { useStore } from '@tanstack/react-form';
import { useQuery } from '@tanstack/react-query';
import type { ParseKeys } from 'i18next';
import { TriangleAlertIcon } from 'lucide-react';
import { type Dispatch, type SetStateAction, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useOfflineFailure } from '@/components/app-shell/offline-notice';
import type { ComboboxFieldItem } from '@/components/form/choice-fields';
import { toDateValue } from '@/components/form/date-value';
import { withForm } from '@/components/form/form';
import { Alert, AlertAction, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { reportParameterOptionsOptions } from '@/features/reports/api/queries';
import {
  choiceText,
  IncompleteLookupError,
  projectOptions,
} from '@/features/reports/lib/report-lookups';
import type {
  ReportChoiceSource,
  ReportField,
  ReportFormValues,
} from '@/features/reports/lib/report-parameters';
import { isRefused } from '@/lib/http';
import { reportCaughtError } from '@/lib/report-error';

export type ReportSelections = Record<
  string,
  { value: string; record: Record<string, unknown> } | undefined
>;

type FieldProps = {
  field: ReportField;
  fields: readonly ReportField[];
  userId: string;
  selections: ReportSelections;
  setSelections: Dispatch<SetStateAction<ReportSelections>>;
};

const EMPTY: ReportFormValues = {};

const LOOKUP_LOADING_KEYS: Partial<Record<string, ParseKeys>> = {
  '/orderables': 'reports.generate.loading-products',
  '/facilities': 'reports.generate.loading-facilities',
  '/facilityTypes': 'reports.generate.loading-facility-types',
  '/geographicZones/search': 'reports.generate.loading-zones',
  '/programs': 'reports.generate.loading-programs',
  '/processingPeriods': 'reports.generate.loading-periods',
};

/** One template parameter, drawn with the control legacy would choose for it. */
export const ReportParameterField = withForm({
  defaultValues: EMPTY,
  props: {} as FieldProps,
  render: function Render({ form, field: parameter, fields, userId, selections, setSelections }) {
    const { t } = useTranslation();
    const labelKey = `reportParameter.${parameter.name}` as ParseKeys;
    const localized = t(labelKey, { fallbackLng: false, defaultValue: '' });
    const label = localized && localized !== labelKey ? localized : parameter.label;
    const description =
      parameter.help === 'geographic-zone'
        ? t('reports.generate.help-geographic-zone')
        : parameter.help === 'due-days'
          ? t('reports.generate.help-due-days')
          : undefined;
    const children = fields.filter(
      (other) =>
        other.kind === 'choice' &&
        other.source.type === 'lookup' &&
        other.source.dependencies.some(({ parentKey }) => parentKey === parameter.key),
    );
    const listeners = children.length
      ? {
          onChange: () => {
            for (const child of children) form.setFieldValue(child.key, null);
          },
        }
      : undefined;
    const common = { label, required: parameter.required, description };

    if (parameter.kind === 'choice')
      return (
        <ReportChoiceField
          form={form}
          field={parameter}
          source={parameter.source}
          userId={userId}
          selections={selections}
          setSelections={setSelections}
          label={label}
          description={description}
          listeners={listeners}
        />
      );
    return (
      <form.AppField name={parameter.key} listeners={listeners}>
        {(control) => {
          switch (parameter.kind) {
            case 'date':
              return (
                <control.DateField
                  {...common}
                  size="lg"
                  latest={toDateValue(new Date())}
                  clearLabel={parameter.required ? undefined : t('reports.generate.clear-date')}
                />
              );
            case 'boolean': {
              const items: ComboboxFieldItem[] = [
                { value: 'true', label: t('reports.generate.true') },
                { value: 'false', label: t('reports.generate.false') },
              ];
              return (
                <control.ComboboxField
                  {...common}
                  size="lg"
                  items={items}
                  placeholder={t('reports.generate.select-option')}
                  emptyMessage={t('reports.generate.no-matches')}
                  clearLabel={t('reports.generate.clear-choice', { name: label })}
                />
              );
            }
            case 'whole-number':
              return <control.NumberField {...common} controlSize="lg" />;
            default:
              return <control.TextField {...common} controlSize="lg" dir="auto" />;
          }
        }}
      </form.AppField>
    );
  },
});

type ChoiceProps = Omit<FieldProps, 'fields'> & {
  label: string;
  source: ReportChoiceSource;
  description?: string;
  listeners?: { onChange: () => void };
};

const ReportChoiceField = withForm({
  defaultValues: EMPTY,
  props: {} as ChoiceProps,
  render: function Render({
    form,
    field,
    source,
    userId,
    label,
    description,
    listeners,
    selections,
    setSelections,
  }) {
    const { t } = useTranslation();
    const parentValues = useStore(form.store, (state) =>
      JSON.stringify(
        source.type === 'lookup'
          ? source.dependencies.map(({ parentKey }) => state.values[parentKey] ?? null)
          : [],
      ),
    );
    const params = useMemo(() => {
      if (source.type !== 'lookup') return {};
      const values = JSON.parse(parentValues) as (string | null)[];
      const params: Record<string, string> = {};
      source.dependencies.forEach(({ parentKey, placeholder, property }, index) => {
        const value = values[index];
        if (!value) return;
        const selected = selections[parentKey];
        const param =
          property && selected?.value === value ? choiceText(selected.record[property]) : value;
        if (param) params[placeholder] = param;
      });
      return params;
    }, [parentValues, selections, source]);
    const lookup = source.type === 'lookup' ? source.lookup : null;
    const query = useQuery({
      ...reportParameterOptionsOptions(userId, lookup ?? { method: 'GET', path: '' }, params),
      enabled: Boolean(lookup),
    });
    const records = query.data;
    const options = useMemo(
      () =>
        lookup && records
          ? projectOptions(records, lookup.valueProperty, lookup.labelProperty)
          : [],
      [lookup, records],
    );
    const emptyInput =
      source.type === 'lookup' &&
      records !== undefined &&
      options.length === 0 &&
      source.emptyInput;
    if (emptyInput) {
      const props = { label, description, required: field.required, controlSize: 'lg' } as const;
      return (
        <form.AppField name={field.key} listeners={listeners}>
          {(control) =>
            emptyInput === 'whole-number' ? (
              <control.NumberField {...props} />
            ) : (
              <control.TextField {...props} dir="auto" />
            )
          }
        </form.AppField>
      );
    }
    const items: readonly ComboboxFieldItem[] = source.type === 'static' ? source.options : options;
    const loading = Boolean(lookup) && query.isPending;
    const loadingKey =
      field.name === 'district'
        ? 'reports.generate.loading-districts'
        : LOOKUP_LOADING_KEYS[lookup?.path.split('?')[0] ?? ''];
    const failed = Boolean(lookup) && query.isError;
    const unsupported = source.type === 'unsupported';
    const blocked = unsupported || loading || (failed && !records);

    const choiceListeners = listeners && {
      onChange: ({ value }: { value: string | null }) => {
        if (lookup) {
          const record =
            value &&
            records?.find((item): item is Record<string, unknown> =>
              Boolean(
                item &&
                  typeof item === 'object' &&
                  choiceText((item as Record<string, unknown>)[lookup.valueProperty]) === value,
              ),
            );
          setSelections((previous) => ({
            ...previous,
            [field.key]: value && record ? { value, record } : undefined,
          }));
        }
        listeners.onChange();
      },
    };

    return (
      <div className="flex flex-col gap-2" data-report-field={field.key}>
        <form.AppField name={field.key} listeners={choiceListeners}>
          {(control) => (
            <control.ComboboxField
              label={label}
              required={field.required}
              description={description}
              loading={loading}
              disabled={blocked}
              items={items}
              placeholder={
                loading
                  ? loadingKey
                    ? t(loadingKey)
                    : t('reports.generate.loading-field', { name: label })
                  : !blocked && items.length === 0
                    ? t('reports.generate.no-choices')
                    : t('reports.generate.select-option')
              }
              emptyMessage={t('reports.generate.no-matches')}
              clearLabel={t('reports.generate.clear-choice', { name: label })}
              virtualized
              size="lg"
            />
          )}
        </form.AppField>
        {unsupported && (
          <Alert variant="destructive">
            <TriangleAlertIcon />
            <AlertTitle>{t('reports.generate.unsupported-title')}</AlertTitle>
            <AlertDescription>{t('reports.generate.unsupported-description')}</AlertDescription>
          </Alert>
        )}
        {failed && (
          <LookupError
            name={label}
            error={query.error}
            pending={query.isFetching}
            retry={() => void query.refetch()}
          />
        )}
      </div>
    );
  },
});

function LookupError({
  name,
  error,
  pending,
  retry,
}: {
  name: string;
  error: unknown;
  pending: boolean;
  retry: () => void;
}) {
  const { t } = useTranslation();
  const offline = useOfflineFailure(error, retry);
  useEffect(() => reportCaughtError(error, {}), [error]);
  return (
    <Alert variant="destructive" actionLayout="inline">
      <TriangleAlertIcon />
      <AlertTitle>{t('reports.generate.lookup-error-title', { name })}</AlertTitle>
      <AlertDescription>
        {offline
          ? t('offline.notice-description')
          : isRefused(error)
            ? t('reports.source-refused')
            : error instanceof IncompleteLookupError
              ? t('reports.generate.lookup-incomplete')
              : t('reports.generate.lookup-error-description')}
      </AlertDescription>
      <AlertAction>
        <Button
          type="button"
          data-lookup-retry
          variant="destructive"
          size="sm"
          disabled={pending}
          onClick={retry}
        >
          {pending && <Spinner data-icon="inline-start" />}
          {t('error.try-again')}
        </Button>
      </AlertAction>
    </Alert>
  );
}
