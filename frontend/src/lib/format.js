const locale = 'en-IN';
export const money = (minor, currency = 'INR') => new Intl.NumberFormat(locale, { style: 'currency', currency, minimumFractionDigits: minor % 100 ? 2 : 0 }).format((minor ?? 0) / 100);
export const compactMoney = (minor) => new Intl.NumberFormat(locale, { style: 'currency', currency: 'INR', notation: 'compact', maximumFractionDigits: 1 }).format((minor ?? 0) / 100);
export const number = (n) => new Intl.NumberFormat(locale).format(n ?? 0);
export const date = (d) => (d ? new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(d)) : '–');
export const dateTime = (d) => (d ? new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(d)) : '–');
export const monthLabel = (ym) => new Intl.DateTimeFormat(locale, { month: 'short', year: '2-digit', timeZone: 'UTC' }).format(new Date(`${ym}-01T00:00:00Z`));
export const inputDate = (d) => { if (!d) return ''; const x = new Date(d); return new Date(x - x.getTimezoneOffset() * 60_000).toISOString().slice(0, 10); };
export const inputDateTime = (d) => { if (!d) return ''; const x = new Date(d); return new Date(x - x.getTimezoneOffset() * 60_000).toISOString().slice(0, 16); };
export const device = (ua = '') => {
  const browser = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Unknown browser';
  const os = /Windows/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Mac OS/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'unknown system';
  return `${browser} on ${os}`;
};
