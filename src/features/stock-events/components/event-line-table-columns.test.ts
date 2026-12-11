import { describe, expect, it } from 'vitest';
import { resolveColumnVisibility } from '@/components/data-table/responsive-columns';
import {
  EVENT_HIDEABLE_COLUMNS,
  eventFitColumns,
  eventHideableColumns,
  usesCompactEventColumns,
} from '@/features/stock-events/components/event-line-table';

describe('event line column defaults', () => {
  it.each([358, 736, 1000, 1104])('reserves editable cells at %i px of content', (width) => {
    expect(resolveColumnVisibility(EVENT_HIDEABLE_COLUMNS, {}, width)).toMatchObject({
      productCode: false,
      packSize: false,
      expiry: false,
      total: false,
    });
  });

  it.each([
    ['total', 1150],
    ['expiry', 1250],
    ['packSize', 1400],
    ['productCode', 1500],
  ])('restores %s only when its width budget fits', (id, threshold) => {
    expect(resolveColumnVisibility(EVENT_HIDEABLE_COLUMNS, {}, threshold - 1)[id]).toBe(false);
    expect(resolveColumnVisibility(EVENT_HIDEABLE_COLUMNS, {}, threshold)[id]).toBe(true);
  });

  it('keeps every read-only column available as a user choice at any width', () => {
    const choices = { productCode: true, packSize: true, expiry: true, total: true };
    expect(resolveColumnVisibility(EVENT_HIDEABLE_COLUMNS, choices, 358)).toMatchObject(choices);
  });
});

it('keeps the Issue lot details and the four optional columns in View', () => {
  expect(eventHideableColumns('issue').map(({ id }) => id)).toEqual([
    'manufacturer',
    'manufactureDate',
    'productCode',
    'packSize',
    'total',
    'expiry',
  ]);
});

it('lets View restore all optional Issue columns on a phone', () => {
  const columns = eventHideableColumns('issue');
  const choices = Object.fromEntries(columns.map(({ id }) => [id, true]));
  expect(resolveColumnVisibility(columns, choices, 341)).toEqual(choices);
});

it('keeps Product Code out of measured fit only where the kind asks', () => {
  const eligible = (kind: 'unpack' | 'issue' | 'receive') =>
    eventFitColumns(kind)
      .filter((column) => !('keepInFit' in column && column.keepInFit))
      .map(({ id }) => id);
  expect(eligible('unpack')).toEqual(['packSize', 'total', 'expiry']);
  for (const kind of ['issue', 'receive'] as const) {
    expect(eligible(kind)).toEqual(['productCode', 'packSize', 'total', 'expiry']);
  }
});

it('uses compact columns only for transfers with a known wide container', () => {
  for (const kind of ['issue', 'receive'] as const) {
    expect(usesCompactEventColumns(kind)).toBe(false);
    expect(usesCompactEventColumns(kind, 2000)).toBe(true);
  }
  for (const kind of ['adjustment', 'unpack'] as const) {
    expect(usesCompactEventColumns(kind)).toBe(false);
    expect(usesCompactEventColumns(kind, 2000)).toBe(false);
  }
});
