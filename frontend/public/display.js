/* featureos:global-header@1.0.0 - Display settings. Loaded in <head> as a blocking script so the saved look is on the page before anything is drawn; the app then uses the same functions through window.certDisplay. */
(function () {
  'use strict';
  var KEY = 'cert.display';
  // [key, name, light, dark]
  var PRESETS = [
    ['ocean', 'Ocean teal', '#0b6b7a', '#4fb9c6'], ['navy', 'Ink blue', '#1d4e89', '#8db8ea'], ['blue', 'Blue', '#3d71d6', '#7fa6ef'], ['indigo', 'Indigo', '#7e62d2', '#ab9beb'],
    ['violet', 'Violet', '#9b58c0', '#c295df'], ['fuchsia', 'Fuchsia', '#b84c9a', '#db8dc2'], ['rose', 'Rose', '#c84769', '#e88b9c'],
    ['coral', 'Coral', '#c84d24', '#e88f74'], ['amber', 'Amber', '#a26900', '#d49b4f'], ['citron', 'Citron', '#7f7700', '#afa94c'],
    ['lime', 'Lime', '#37850a', '#7eb46c'], ['emerald', 'Emerald', '#008653', '#5cb886'], ['teal', 'Teal', '#008379', '#2eb9ab'], ['cyan', 'Cyan', '#008096', '#30b5cf'],
  ].map(function (p) { return { key: p[0], name: p[1], light: p[2], dark: p[3] }; });
  // 'auto' is "not chosen": ocean teal in the staff area and on the public site, ink blue for partners and students. It replaced 'ink', which was saved as the default without anyone choosing it.
  var DEFAULTS = { theme: 'light', accent: 'auto', custom: null, size: 'm', density: 'default' };

  function cleanHex(value) { var m = /^#?([0-9a-fA-F]{6})$/.exec(typeof value === 'string' ? value.trim() : ''); return m ? '#' + m[1].toUpperCase() : null; }
  function rgb(hex) { return [1, 3, 5].map(function (i) { return parseInt(hex.slice(i, i + 2), 16); }); }
  function mix(a, b, share) { var y = rgb(b); return '#' + rgb(a).map(function (v, i) { return Math.round(v * share + y[i] * (1 - share)).toString(16).padStart(2, '0'); }).join(''); }
  function luminance(hex) { var c = rgb(hex).map(function (v) { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
  function contrast(a, b) { var x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  /** White or near-black, whichever is easier to read on the colour. */
  function textOn(hex) { return contrast(hex, '#ffffff') >= contrast(hex, '#0f1113') ? '#ffffff' : '#0f1113'; }
  /** The accent as text: darker in light, paler in dark, and further still until it reads at 4.5:1 on every tint we use. */
  function inkFor(hex, theme) {
    var dark = theme === 'dark', to = dark ? '#ffffff' : '#000000', share = dark ? 0.5 : 0.72;
    var tints = document.documentElement.dataset.look ? { light: ['#e3eff1', '#ffffff'], dark: ['#1c3037', '#14242a'] } : { light: ['#eaeef2', '#ffffff'], dark: ['#232e39', '#1a232c'] };
    var on = [tints[dark ? 'dark' : 'light'][0], mix(hex, tints[dark ? 'dark' : 'light'][1], dark ? 0.2 : 0.1)];
    var ink = mix(hex, to, share);
    while (share > 0 && on.some(function (bg) { return contrast(ink, bg) < 4.5; })) { share -= 0.06; ink = mix(hex, to, Math.max(0, share)); }
    return ink;
  }
  /** The chosen accent, or the one this part of the site uses when nobody chose. */
  function accentKey(s) {
    var look = document.documentElement.dataset.look;
    if (look === 'paper') return 'ocean'; // visitors only choose light or dark
    return s.accent === 'auto' ? (look ? 'ocean' : 'navy') : s.accent;
  }
  function accentOf(s) {
    var key = accentKey(s);
    if (key === 'custom') return s.custom;
    return PRESETS.filter(function (p) { return p.key === key; })[0][s.theme];
  }

  /** Anything unknown falls back to its default, so a damaged value can never break a page. */
  function clean(raw, theme) {
    raw = raw && typeof raw === 'object' ? raw : {};
    var custom = cleanHex(raw.custom);
    var known = PRESETS.some(function (p) { return p.key === raw.accent; }) || (raw.accent === 'custom' && custom);
    return {
      theme: raw.theme === 'light' || raw.theme === 'dark' ? raw.theme : theme || DEFAULTS.theme,
      accent: known ? raw.accent : DEFAULTS.accent, custom: custom,
      size: ['s', 'm', 'l'].indexOf(raw.size) >= 0 ? raw.size : DEFAULTS.size,
      density: ['compact', 'default', 'roomy'].indexOf(raw.density) >= 0 ? raw.density : DEFAULTS.density,
    };
  }
  function read() {
    var raw = null, old = null;
    try { raw = JSON.parse(localStorage.getItem(KEY)); } catch { /* damaged or blocked storage: use the defaults */ }
    try { old = localStorage.getItem('theme'); } catch { /* blocked storage */ }
    if (old === 'light' || old === 'dark') { // the key used before display settings existed
      raw = Object.assign({}, raw, { theme: old });
      if (save(clean(raw))) { try { localStorage.removeItem('theme'); } catch { /* blocked storage */ } }
    }
    // Until someone chooses, follow the device, as the site always has.
    return clean(raw, window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  }
  function save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); return true; } catch { return false; } }
  var shown = null;
  function apply(s) {
    shown = s;
    var root = document.documentElement, hex = accentOf(s), fg = textOn(hex);
    root.dataset.theme = s.theme; root.dataset.size = s.size; root.dataset.density = s.density;
    root.style.setProperty('--acc', hex);
    root.style.setProperty('--acc-ink', inkFor(hex, s.theme));
    root.style.setProperty('--acc-fg', fg);
    root.style.setProperty('--acc-away', fg === '#ffffff' ? '#000000' : '#ffffff');
  }
  /** The look of an area (src/look): 'ocean' for staff, 'paper' for the public site, null for partners, students and shared reports. */
  function setLook(name) {
    var root = document.documentElement;
    if ((root.dataset.look || null) === name) return;
    if (name) root.dataset.look = name; else delete root.dataset.look;
    if (shown) apply(shown); // the accent nobody chose depends on it
  }
  /** Only a first guess from the address, so nothing flashes. The frames (DashboardLayout, PublicLayout) set the right one once mounted. */
  function lookAt(path) {
    if (/^\/admin(\/|$)/.test(path)) return 'ocean';
    return /^\/(partner|student|search|notifications|exports|r)(\/|$)/.test(path) ? null : 'paper';
  }
  window.certDisplay = { KEY: KEY, PRESETS: PRESETS, DEFAULTS: DEFAULTS, PAGE: { light: '#ffffff', dark: '#0f1113' }, clean: clean, cleanHex: cleanHex, mix: mix, contrast: contrast, textOn: textOn, inkFor: inkFor, accentKey: accentKey, accentOf: accentOf, setLook: setLook, lookAt: lookAt, read: read, save: save, apply: apply };
  setLook(lookAt(window.location ? window.location.pathname : '/partner'));
  apply(read());
})();
