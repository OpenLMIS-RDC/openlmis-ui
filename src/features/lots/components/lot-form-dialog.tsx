import { revalidateLogic } from '@tanstack/react-form';
import { useIsMutating, useQuery, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { z } from 'zod';
import { QueryBoundary } from '@/components/app-shell/query-boundary';
import {
  DialogLoadError,
  DialogNotFound,
  ErrorAlert,
  FieldSkeleton,
  SkeletonLine,
} from '@/components/display/dialog-parts';
import { useAppForm } from '@/components/form/form';
import {
  FormDialog,
  FormDialogBody,
  FormDialogCancel,
  FormDialogDescription,
  FormDialogFooter,
  FormDialogForm,
  FormDialogHeader,
  FormDialogSubmit,
  FormDialogTitle,
} from '@/components/form-dialog/form-dialog';
import { useDialogTarget } from '@/components/form-dialog/use-dialog-target';
import { FieldGroup } from '@/components/ui/field';
import { createLot, updateLot } from '@/features/lots/api/api';
import { lotDetailOptions, lotProductsOptions } from '@/features/lots/api/queries';
import {
  LOT_FIELD_ERRORS,
  lotFormSchema,
  toLotBody,
  toLotFormValues,
} from '@/features/lots/lib/lot-form';
import type { Lot } from '@/features/lots/lib/types';
import { orderablesByTradeItemsOptions } from '@/features/reference-data/api/queries';
import { productName } from '@/features/reference-data/lib/product-name';
import type { Orderable } from '@/features/reference-data/lib/types';
import { useOpening } from '@/hooks/use-opening';
import { useSessionMutation } from '@/hooks/use-session-mutation';
import { apiErrorText, fieldErrorFor } from '@/lib/api-error';
import { isNotFound, isOfflineError } from '@/lib/http';
import { queryKeys } from '@/lib/key-factory';
import { reportApiError } from '@/lib/report-error';

const saveKey = (id: string) => [...queryKeys.lots.all, 'save', id] as const;

type LotFormDialogProps = {
  target: string | undefined;
  onClose: () => void;
};

export function LotFormDialog({ target, onClose }: LotFormDialogProps) {
  const { shown, close, dialogProps } = useDialogTarget(target, onClose);
  const isSaving = useIsMutating({ mutationKey: saveKey(shown ?? '') }) > 0;

  return (
    <FormDialog {...dialogProps(isSaving)}>
      {shown && <LotDialogContent lotId={shown} onDone={close} />}
    </FormDialog>
  );
}

function LotDialogContent({ lotId, onDone }: { lotId: string; onDone: () => void }) {
  const { t } = useTranslation();
  const creating = lotId === 'new';
  const title = t(creating ? 'adminLotAdd.addLot' : 'lots.form.title');
  const opening = useOpening();

  return (
    <QueryBoundary
      errorComponent={({ error, reset }) =>
        !creating && isNotFound(error) ? (
          <DialogNotFound description={t('lots.form.not-found')} title={title} />
        ) : (
          <DialogLoadError
            error={error}
            errorTitle={t(creating ? 'adminLotAdd.load-error' : 'lots.form.load-error-title')}
            onRetry={reset}
            title={title}
          />
        )
      }
      pendingFallback={<LotFormSkeleton creating={creating} />}
      resetKey={lotId}
    >
      {creating ? (
        <NewLot onDone={onDone} />
      ) : (
        <ExistingLot key={lotId} lotId={lotId} onDone={onDone} opening={opening} />
      )}
    </QueryBoundary>
  );
}

type ExistingLotProps = { lotId: string; opening: number; onDone: () => void };

function ExistingLot({ lotId, opening, onDone }: ExistingLotProps) {
  const { data: lot } = useSuspenseQuery(lotDetailOptions(lotId, opening));
  return <LotForm lot={lot} onDone={onDone} />;
}

function NewLot({ onDone }: { onDone: () => void }) {
  const { data: products } = useSuspenseQuery(lotProductsOptions());
  return <LotForm products={products} onDone={onDone} />;
}

function LotProduct({ tradeItemId }: { tradeItemId: string }) {
  const { t } = useTranslation();
  const { data, isPending, isError, error } = useQuery(
    orderablesByTradeItemsOptions([tradeItemId]),
  );
  if (isPending) return <SkeletonLine width="medium" />;
  const product = data?.[0];
  return (
    <FormDialogDescription>
      {isError
        ? t(isOfflineError(error) ? 'offline.notice-title' : 'lots.form.product-error')
        : product
          ? t('lots.form.product', { product: productName(product), code: product.productCode })
          : t('lots.form.no-product')}
    </FormDialogDescription>
  );
}

type LotFormProps = ({ lot: Lot; products?: never } | { lot?: never; products: Orderable[] }) & {
  onDone: () => void;
};

function LotForm({ lot, products, onDone }: LotFormProps) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [refused, setRefused] = useState<ReadonlyMap<string, string[]>>(new Map());
  const tradeItems = useMemo(
    () => new Map(products?.map(({ id, identifiers }) => [id, identifiers?.tradeItem])),
    [products],
  );
  const productItems = useMemo(
    () =>
      products?.map((product) => ({
        value: product.id,
        label: `${productName(product)} (${product.productCode})`,
      })),
    [products],
  );
  const schema = useMemo(
    () =>
      lotFormSchema(lot ? (refused.get(lot.tradeItemId) ?? []) : [])
        .extend({
          product: z
            .string()
            .nullable()
            .refine(
              (id) => !products || (id !== null && tradeItems.has(id)),
              'adminLotAdd.product-required',
            ),
        })
        .refine(
          ({ lotCode, product }) => {
            const tradeItem = product === null ? undefined : tradeItems.get(product);
            return !tradeItem || !refused.get(tradeItem)?.includes(lotCode.toLowerCase());
          },
          { path: ['lotCode'], message: 'lots.form.code-taken' },
        ),
    [lot, products, refused, tradeItems],
  );
  const title = t(lot ? 'lots.form.title' : 'adminLotAdd.addLot');

  const save = useSessionMutation({
    mutationKey: saveKey(lot?.id ?? 'new'),
    mutationFn: (values: z.infer<typeof schema>) => {
      if (lot) return updateLot(toLotBody(values, lot));
      const tradeItemId = values.product === null ? undefined : tradeItems.get(values.product);
      if (!tradeItemId) throw new Error(t('adminLotAdd.product-required'));
      return createLot(toLotBody(values, { tradeItemId, active: true }));
    },
    onSuccess: (saved) => {
      toast.success(t(lot ? 'lots.form.saved-title' : 'adminLotAdd.save.success'), {
        description: t(lot ? 'lots.form.saved' : 'adminLotAdd.saved', { lot: saved.lotCode }),
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.lots.all,
        predicate: (query) => query.queryKey[1] !== 'detail',
      });
    },
    onError: (error, values) => {
      reportApiError(error);
      if (fieldErrorFor(error, LOT_FIELD_ERRORS)) {
        const tradeItemId =
          lot?.tradeItemId ??
          (values.product === null ? undefined : tradeItems.get(values.product));
        if (tradeItemId)
          setRefused((taken) =>
            new Map(taken).set(tradeItemId, [
              ...(taken.get(tradeItemId) ?? []),
              values.lotCode.toLowerCase(),
            ]),
          );
      } else if (!lot) {
        const description = apiErrorText(error, 'error.description', t, { write: true });
        if (description) toast.error(t('adminLotAdd.save.failure'), { description });
      }
    },
  });

  const form = useAppForm({
    defaultValues: {
      ...(lot ? toLotFormValues(lot) : { lotCode: '', expirationDate: '', manufactureDate: '' }),
      product: null as string | null,
    },
    validationLogic: revalidateLogic({ mode: 'submit', modeAfterSubmission: 'change' }),
    validators: { onDynamic: schema },
    onSubmit: ({ value }) => save.mutateAsync(value, { onSuccess: onDone }).catch(() => undefined),
  });

  useEffect(() => {
    if (refused.size > 0) void form.validate('change');
  }, [refused, form]);

  return (
    <FormDialogForm onSubmit={form.handleSubmit}>
      <FormDialogHeader>
        <FormDialogTitle>{title}</FormDialogTitle>
        {lot && <LotProduct tradeItemId={lot.tradeItemId} />}
      </FormDialogHeader>
      <FormDialogBody>
        <FieldGroup>
          {lot && save.isError && !fieldErrorFor(save.error, LOT_FIELD_ERRORS) && (
            <ErrorAlert
              description={apiErrorText(save.error, 'error.description', t, { write: true })}
              title={t('lots.form.save-error-title')}
            />
          )}
          {productItems && (
            <form.AppField name="product">
              {(field) => (
                <field.ComboboxField
                  clearLabel={t('data-table.clear-filter', { label: t('adminLotAdd.product') })}
                  emptyMessage={t(
                    productItems.length ? 'data-table.no-matches' : 'adminLotAdd.noProducts',
                  )}
                  items={productItems}
                  label={t('adminLotAdd.product')}
                  placeholder={t(
                    productItems.length ? 'orders.edit.select-product' : 'adminLotAdd.noProducts',
                  )}
                  required
                  virtualized
                />
              )}
            </form.AppField>
          )}
          <form.AppField name="lotCode">
            {(field) => (
              <field.TextField
                autoComplete="off"
                dir="ltr"
                label={t(lot ? 'lots.lot-code' : 'adminLotAdd.lotCode')}
                required
              />
            )}
          </form.AppField>
          <form.AppField name="expirationDate">
            {(field) => (
              <field.DateField
                clearLabel={t('lots.form.clear-expiration-date')}
                label={t(lot ? 'lots.expiration-date' : 'adminLotAdd.lotExpiryDate')}
              />
            )}
          </form.AppField>
          <form.AppField name="manufactureDate">
            {(field) => (
              <field.DateField
                clearLabel={t('lots.form.clear-manufacture-date')}
                label={t(lot ? 'lots.manufacture-date' : 'adminLotAdd.lotManufactureDate')}
              />
            )}
          </form.AppField>
        </FieldGroup>
      </FormDialogBody>
      <FormDialogFooter>
        <FormDialogCancel disabled={save.isPending}>{t('dialog.cancel')}</FormDialogCancel>
        <FormDialogSubmit disabled={productItems?.length === 0} pending={save.isPending}>
          {lot ? t('lots.form.save') : title}
        </FormDialogSubmit>
      </FormDialogFooter>
    </FormDialogForm>
  );
}

function LotFormSkeleton({ creating }: { creating: boolean }) {
  const { t } = useTranslation();
  const title = t(creating ? 'adminLotAdd.addLot' : 'lots.form.title');
  return (
    <>
      <FormDialogHeader>
        <FormDialogTitle>{title}</FormDialogTitle>
        {!creating && <SkeletonLine width="medium" />}
      </FormDialogHeader>
      <FormDialogBody>
        <FieldGroup>
          {creating && <FieldSkeleton label={t('adminLotAdd.product')} required />}
          <FieldSkeleton label={t(creating ? 'adminLotAdd.lotCode' : 'lots.lot-code')} required />
          <FieldSkeleton
            label={t(creating ? 'adminLotAdd.lotExpiryDate' : 'lots.expiration-date')}
          />
          <FieldSkeleton
            label={t(creating ? 'adminLotAdd.lotManufactureDate' : 'lots.manufacture-date')}
          />
        </FieldGroup>
      </FormDialogBody>
      <FormDialogFooter>
        <FormDialogCancel>{t('dialog.cancel')}</FormDialogCancel>
        <FormDialogSubmit disabled>{creating ? title : t('lots.form.save')}</FormDialogSubmit>
      </FormDialogFooter>
    </>
  );
}
