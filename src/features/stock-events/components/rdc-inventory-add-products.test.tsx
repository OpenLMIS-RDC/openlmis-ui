import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { InventoryAddProductsDialog } from '@/features/stock-events/components/inventory-add-products-dialog';

it('keeps the selected product so the next lot can be added directly', async () => {
  const user = userEvent.setup();
  const product = {
    id: 'product',
    productCode: 'P',
    fullProductName: 'Product',
    description: null,
  };
  const first = {
    orderable: product,
    lot: { id: 'first-lot', lotCode: 'Batch', expirationDate: null },
    stockOnHand: null,
  };
  const second = {
    ...first,
    lot: { id: 'second-lot', lotCode: 'Second Batch', expirationDate: null },
  };
  const other = { ...first, orderable: { ...product, id: 'other', fullProductName: 'Other' } };
  render(
    <InventoryAddProductsDialog
      eligible={[first, second, other]}
      listed={[]}
      canManageLots={false}
      unit="DOSES"
      onClose={vi.fn()}
      onAdd={vi.fn()}
    />,
  );
  const picker = screen.getByRole('combobox', { name: 'stock-events.product' });
  await user.click(picker);
  await user.click(screen.getByRole('option', { name: 'Product' }));
  await user.click(screen.getByRole('combobox', { name: 'stock-events.lot-code' }));
  await user.click(screen.getByRole('option', { name: /^Batch$/ }));
  await user.click(screen.getByRole('button', { name: 'stock-events.add' }));
  expect(picker).toHaveValue('Product');
  await user.click(screen.getByRole('button', { name: 'stock-events.add' }));
  expect(screen.getByText('Second Batch')).toBeInTheDocument();
});

it('validates a blank new lot code when Add is clicked', async () => {
  const user = userEvent.setup();
  render(
    <InventoryAddProductsDialog
      eligible={[
        {
          orderable: {
            id: 'product',
            productCode: 'P',
            fullProductName: 'Product',
            description: null,
            identifiers: { tradeItem: 'trade' },
          },
          lot: null,
          stockOnHand: null,
        },
      ]}
      listed={[]}
      canManageLots
      unit="DOSES"
      onClose={vi.fn()}
      onAdd={vi.fn()}
    />,
  );
  const code = await screen.findByRole('textbox', { name: 'physical-inventory.new-lot-code' });
  const add = screen.getByRole('button', { name: 'stock-events.add' });
  expect(add).toBeEnabled();
  await user.click(add);
  expect(code).toHaveAttribute('aria-invalid', 'true');
});
