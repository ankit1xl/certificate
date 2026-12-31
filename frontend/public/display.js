/* featureos:global-header@1.0.0 - Display settings. Loaded in <head> as a blocking script so the saved look is on the page before anything is drawn; the app then uses the same functions through window.certDisplay. */
(function () {
  'use strict';
  var KEY = 'cert.display';
  // [key, name, light, dark]. The first one is the default.
  var PRESETS = [
    ['ink', 'Ink blue', '#1d4e89', '#8db8ea'], ['blue', 'Blue', '#3d71d6', '#7fa6ef'], ['indigo', 'Indigo', '#7e62d2', '#ab9beb'],
    ['violet', 'Violet', '#9b58c0', '#c295df'], ['fuchsia', 'Fuchsia', '#b84c9a', '#db8dc2'], ['rose', 'Rose', '#c84769', '#e88b9c'],
    ['coral', 'Coral', '#c84d24', '#e88f74'], ['amber', 'Amber', '#a26900', '#d49b4f'], ['citron', 'Citron', '#7f7700', '#afa94c'],
    ['lime', 'Lime', '#37850a', '#7eb46c'], ['emerald', 'Emerald', '#008653', '#5cb886'], ['teal', 'Teal', '#008379', '#2eb9ab'], ['cyan', 'Cyan', '#008096', '#30b5cf'],
  ].map(function (p) { return { key: p[0], name: p[1], light: p[2], dark: p[3] }; });
  var DEFAULTS = { theme: 'light', accent: 'ink', custom: null, size: 'm', density: 'default' };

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
    var on = dark ? ['#232e39', mix(hex, '#1a232c', 0.2)] : ['#eaeef2', mix(hex, '#ffffff', 0.1)];
    var ink = mix(hex, to, share);
    while (share > 0 && on.some(function (bg) { return contrast(ink, bg) < 4.5; })) { share -= 0.06; ink = mix(hex, to, Math.max(0, share)); }
    return ink;
  }
  function accentOf(s) {
    if (s.accent === 'custom') return s.custom;
    return PRESETS.filter(function (p) { return p.key === s.accent; })[0][s.theme];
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
  function apply(s) {
    var root = document.documentElement, hex = accentOf(s), fg = textOn(hex);
    root.dataset.theme = s.theme; root.dataset.size = s.size; root.dataset.density = s.density;
    root.style.setProperty('--acc', hex);
    root.style.setProperty('--acc-ink', inkFor(hex, s.theme));
    root.style.setProperty('--acc-fg', fg);
    root.style.setProperty('--acc-away', fg === '#ffffff' ? '#000000' : '#ffffff');
  }
  window.certDisplay = { KEY: KEY, PRESETS: PRESETS, DEFAULTS: DEFAULTS, PAGE: { light: '#ffffff', dark: '#0f1113' }, clean: clean, cleanHex: cleanHex, mix: mix, contrast: contrast, textOn: textOn, inkFor: inkFor, accentOf: accentOf, read: read, save: save, apply: apply };
  apply(read());
})();
