import { createInstance } from 'i18next';
import { expect, it } from 'vitest';
import type { RequisitionTemplate } from '@/features/requisitions/lib/requisition';
import { gridColumns } from '@/features/requisitions/lib/template';
import type { RequisitionColumn } from '@/lib/requisition-template';

function column(name: string, label: string, definition: string): RequisitionColumn {
  return { name, label, definition, displayOrder: 1, isDisplayed: true, source: null };
}

it('resolves RDC text again after a language change and uses template text for missing overrides', async () => {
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
          'requisition.columnLabel.totalLossesAndAdjustments': 'Total Losses And Adjustments',
          'requisition.columnDescription.totalLossesAndAdjustments': 'English definition.',
        },
      },
      fr: {
        translation: {
          'requisition.columnLabel.totalLossesAndAdjustments': 'Total des pertes et ajustements',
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
    label: 'Total Losses And Adjustments',
    definition: expect.stringContaining('English definition.'),
  });

  await i18n.changeLanguage('fr-CA');

  expect(columns()).toMatchObject([
    {
      label: 'Total des pertes et ajustements',
      definition: 'Template definition. Ajout automatique.',
    },
    { label: 'Template Product', definition: '' },
    { label: 'Taille du conditionnement', definition: '' },
  ]);
});
