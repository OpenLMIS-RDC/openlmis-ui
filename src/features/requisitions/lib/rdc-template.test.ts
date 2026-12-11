import { createInstance } from 'i18next';
import { expect, it } from 'vitest';
import type { RequisitionTemplate } from '@/features/requisitions/lib/requisition';
import { gridColumns } from '@/features/requisitions/lib/template';
import type { RequisitionColumn } from '@/lib/requisition-template';

function column(name: string, label: string, definition: string): RequisitionColumn {
  return { name, label, definition, displayOrder: 1, isDisplayed: true, source: null };
}

it('uses RDC French column text and the template text in other languages', async () => {
  const i18n = createInstance();
  await i18n.init({
    lng: 'en',
    fallbackLng: 'en',
    load: 'languageOnly',
    keySeparator: false,
    nsSeparator: false,
    resources: {
      en: {
        translation: {
          'requisition.columnLabel.orderable.fullProductName': 'English Product',
          'requisitions.adjustments.stock-based-note': 'Added automatically.',
        },
      },
      fr: {
        translation: {
          'requisition.columnLabel.totalLossesAndAdjustments': 'Total des pertes et ajustements',
          'requisition.columnDescription.totalLossesAndAdjustments': 'Définition en français.',
          'requisitions.adjustments.stock-based-note': 'Ajout automatique.',
          'requisitions.requisition.pack-size': 'Taille du conditionnement',
        },
      },
    },
  });

  const template: RequisitionTemplate = {
    columnsMap: {
      totalLossesAndAdjustments: column(
        'totalLossesAndAdjustments',
        'Template Losses',
        'Template definition.',
      ),
      'orderable.fullProductName': column('orderable.fullProductName', 'Template Product', ''),
    },
    populateStockOnHandFromStockCards: true,
  };
  const columns = () => gridColumns(template, { tab: 'fullSupply', status: 'INITIATED' }, i18n.t);

  expect(columns()[0]).toMatchObject({
    label: 'Template Losses',
    definition: 'Template definition. Added automatically.',
  });

  await i18n.changeLanguage('fr-CA');

  expect(columns()).toMatchObject([
    {
      label: 'Total des pertes et ajustements',
      definition: 'Définition en français. Ajout automatique.',
    },
    { label: 'Template Product', definition: '' },
    { label: 'Taille du conditionnement', definition: '' },
  ]);
});
