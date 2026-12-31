// Money is stored and computed as integer minor units (paise). Never use floats for totals.
export const toMinor = (major) => Math.round(Number(major) * 100);
export const toMajor = (minor) => minor / 100;
export const percentOf = (minor, percent) => Math.round((minor * percent) / 100);
export const formatMoney = (minor, currency = 'INR') =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency }).format(minor / 100);
