export interface DefaultCategory {
  name: string;
  defaultTaxRate: number;
  tracksExpiryDefault: boolean;
}

// Starting categories from the project doc. Tax rates are common GST slabs for each group
// and only pre-fill new products; the owner or manager can change them.
export const DEFAULT_CATEGORIES: readonly DefaultCategory[] = [
  { name: 'GROCERY', defaultTaxRate: 5, tracksExpiryDefault: true },
  { name: 'DAIRY', defaultTaxRate: 5, tracksExpiryDefault: true },
  { name: 'BEVERAGES', defaultTaxRate: 12, tracksExpiryDefault: true },
  { name: 'SNACKS', defaultTaxRate: 12, tracksExpiryDefault: true },
  { name: 'PERSONAL_CARE', defaultTaxRate: 18, tracksExpiryDefault: true },
  { name: 'HOUSEHOLD', defaultTaxRate: 18, tracksExpiryDefault: false },
  { name: 'OTHERS', defaultTaxRate: 18, tracksExpiryDefault: false },
];
