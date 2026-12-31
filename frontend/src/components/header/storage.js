// featureos:global-header@1.0.0
// Per-device storage. Private windows can refuse it, so every call may quietly do nothing.
import { addRecent } from './logic';

export const readStored = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
export const store = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* not saved */ } };
export const forget = (key) => { try { localStorage.removeItem(key); } catch { /* nothing to remove */ } };

const list = (key, max, ok) => ({
  read: () => { const v = readStored(key, []); return Array.isArray(v) ? v.filter(ok).slice(0, max) : []; },
  add(value) { store(key, addRecent(this.read(), value, max)); },
  clear: () => forget(key),
});
export const recentSearches = list('cert.recentSearches', 5, (v) => typeof v === 'string');
export const recentColours = list('cert.recentColours', 8, (v) => window.certDisplay.cleanHex(v) === v);
