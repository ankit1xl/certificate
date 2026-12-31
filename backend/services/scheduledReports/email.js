/* featureos:scheduled-reports-module@1.0.8 */
// The fixed report email: thirteen blocks in a set order. Only the fourteen colours, the two type stacks and the names are this product's.
import env from '../../config/env.js';
import { dateLabel, stamp, zoneName } from './schedule.js';
import { number } from './words.js';

const P = {
  ground: '#f4f6f8', card: '#ffffff', band: '#163e6e', brand: '#1d4e89', brandOnDark: '#8db8ea', soft: '#e4edf7', ok: '#17633a', warn: '#d19318', grey: '#c3ccd5', alert: '#a92525', ink: '#1b2733', mut: '#52616f', sub: '#5f6e7c', line: '#d5dce3',
};
const SANS = "'Source Sans 3','Segoe UI',Arial,sans-serif"; const DISPLAY = "'Source Serif 4',Georgia,'Times New Roman',serif";
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const br = (v) => esc(v).replace(/\n/g, '<br>');
const table = (style, body, cls = '') => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"${cls && ` class="${cls}"`} style="width:100%;border-collapse:collapse;${style}">${body}</table>`;
const caption = (t) => table('margin:18px 0 8px', `<tr><td width="40%" style="width:40%;font-size:0;line-height:0"><div style="border-top:1px solid ${P.line};height:0">&nbsp;</div></td><td align="center" style="padding:0 10px;white-space:nowrap;font:700 10.5px/1.2 ${SANS};letter-spacing:1.6px;text-transform:uppercase;color:${P.mut}">${esc(t)}</td><td width="40%" style="width:40%;font-size:0;line-height:0"><div style="border-top:1px solid ${P.line};height:0">&nbsp;</div></td></tr>`);
const changeColor = (t) => (t.delta.dir === 'same' ? P.mut : (t.delta.dir === 'up') === (t.bad !== 'up') ? P.ok : P.alert);

function tileRows(list) {
  const rows = []; for (let i = 0; i < list.length; i += 4) rows.push(list.slice(i, i + 4));
  return rows.map((row, k) => {
    const slots = rows.length > 1 ? 4 : row.length; const w = `${100 / slots}%`;
    const cells = Array.from({ length: slots }, (_, i) => {
      const t = row[i]; if (!t) return `<td width="${w}" style="width:${w}">&nbsp;</td>`;
      const change = t.delta ? `<div style="font:400 11px/1.4 ${SANS};color:${P.mut};margin-top:3px"><span style="color:${changeColor(t)};font-weight:600">${esc(t.delta.text)}</span> ${esc(t.delta.versus)}</div>` : '';
      return `<td width="${w}" valign="top" height="96" align="center" class="tile" style="width:${w};height:96px;background:${P.soft};border-top:3px solid ${P.brand};border-left:${i ? `4px solid ${P.card}` : '0'};padding:10px 6px;text-align:center"><div class="fig" style="font:600 26px/1.1 ${DISPLAY};color:${P.band}">${esc(t.figure)}</div><div style="font:700 9.5px/1.3 ${SANS};letter-spacing:1px;text-transform:uppercase;color:${P.mut};margin-top:5px">${esc(t.label)}</div><div style="font:400 11px/1.4 ${SANS};color:${P.mut};margin-top:3px">${esc(t.meaning)}</div>${change}</td>`;
    }).join('');
    return table(`table-layout:fixed;${k ? 'margin-top:8px' : ''}`, `<tr>${cells}</tr>`);
  }).join('');
}
const SLICE = { ok: P.ok, warn: P.warn, grey: P.grey };

/** Every tile the report has, grouped the way the builder groups the parts. */
export function tileGroups(model, groups) {
  const out = groups.map(([key, label]) => ({ caption: label, tiles: model.sections.filter((s) => s.group === key) })).filter((g) => g.tiles.length);
  const extra = [...model.sheets.map((s) => ({ label: s.label, figure: s.figure, meaning: s.meaning, sentence: s.sentence, formulas: s.formulas })), ...(model.login ? [{ label: 'Logins', figure: number(model.login.count), meaning: `in Login history (${model.login.window})`, sentence: model.login.sentence, formulas: [`Logins = logins of the people in this report (${number(model.login.count)}) = ${number(model.login.count)}`] }] : [])];
  return extra.length ? [...out, { caption: 'Extra Excel sheets', tiles: extra }] : out;
}

/** Goes to people who never asked for anything: every word is fixed, and only the organization's name comes from the partner. */
export function buildConfirmEmail({ product, organization, url, days }) {
  const subject = `Do you want reports from ${organization}?`;
  const lines = [`${organization} would like to send you reports by email through ${product}.`, 'Nothing is sent unless you agree. Open the page below and press the button there to say yes.', `The link works for ${days} days. If you do not know this organization, ignore this email, or open the page and choose never to be asked again.`];
  const p = (t) => `<p style="margin:0 0 14px;font:400 14px/1.6 ${SANS};color:${P.ink}">${esc(t)}</p>`;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(subject)}</title></head><body style="margin:0;padding:24px 10px;background:${P.ground}">${table('max-width:600px;margin:0 auto', `<tr><td style="background:${P.band};border-radius:8px 8px 0 0;padding:16px 24px;font:600 16px/1.2 ${DISPLAY};color:#ffffff">${esc(product)}</td></tr><tr><td style="background:${P.card};border-radius:0 0 8px 8px;padding:26px 28px"><h1 style="margin:0 0 14px;font:600 22px/1.3 ${DISPLAY};color:${P.band}">${esc(subject)}</h1>${lines.map(p).join('')}<a href="${esc(url)}" style="display:inline-block;margin-top:6px;padding:12px 24px;background:${P.brand};border-radius:8px;font:600 14px/1 ${SANS};color:#ffffff;text-decoration:none">Answer on the page</a></td></tr>`)}</body></html>`;
  return { subject, html, text: [product, '', subject, '', ...lines, '', `Answer on the page: ${url}`].join('\n') };
}

/** who: { name, owner, openUrl, stopUrl, test, attached } */
export function buildEmail(model, groups, who) {
  const { product } = model; const split = /\s/.test(product.trim()) || product.length < 4 ? null : [product.slice(0, -2), product.slice(-2)];
  const word = split ? `${esc(split[0])}<span style="color:${P.brandOnDark}">${esc(split[1])}</span>` : esc(product);
  const hi = `Hi ${who.name || 'there'} · ${model.short}, ${model.period.label}.`;
  const tiles = tileGroups(model, groups);
  const standing = model.board?.standing; const slices = standing?.parts.filter((p) => p.n > 0) ?? []; const all = slices.reduce((s, p) => s + p.n, 0);
  const funnel = model.board?.funnel; const first = funnel?.steps[0]?.n ?? 0;
  const names = [model.files.pdf && model.fileNames.pdf, model.files.xlsx && model.fileNames.xlsx].filter(Boolean);
  const left = [model.missing ? `${number(model.missing)} chosen partner${model.missing > 1 ? 's no longer exist' : ' no longer exists'} and ${model.missing > 1 ? 'are' : 'is'} left out.` : '', model.dropped.length ? `Left out, because they are not available any more: ${model.dropped.join(', ')}.` : ''].filter(Boolean).join(' ');
  const facts = [
    ['Covers', `${model.covers}${left ? `. ${left}` : ''}`, null], ['Period', model.period.label, null], ...model.sections.map((s) => [s.label, s.sentence, s.formulas[0]]), ...model.sheets.map((s) => [s.label, s.sentence, s.formulas[0]]),
    ...(model.login ? [['Login history', model.login.sentence, 'Every login is listed in the Login history sheet of the Excel file.']] : []), ...(names.length ? [[who.attached === false ? 'To download' : 'Attached', names.join('\n'), who.attached === false ? 'The files are too big for an email. Open the report to download them.' : null]] : []),
  ];
  const filesLine = !names.length ? '' : model.files.pdf && model.files.xlsx ? 'The PDF opens on a one-page summary, then every part in full. The Excel file opens on the same summary as a board.' : model.files.pdf ? 'The PDF opens on a one-page summary, then every part in full.' : 'The Excel file opens on a summary board, then one sheet for each part.';
  const button = who.test ? `Open reports in ${product}` : 'Open this report'; const reports = `${env.APP_URL}${who.reportsPath ?? '/admin/scheduled-reports'}`;
  const why = `You get this because ${who.owner} added you to “${model.name}” · ${model.scheduleLabel}.`; const year = dateLabel(model.madeAt, model.tz).slice(-4); const sent = `Sent: ${stamp(model.madeAt, model.tz)} ${zoneName(model.tz)}`;
  const link = (href, t) => `<a href="${esc(href)}" style="color:${P.brand};text-decoration:underline">${esc(t)}</a>`;

  const body = [
    `<h1 style="margin:0;text-align:center;font:600 23px/1.25 ${DISPLAY};color:${P.band}">${esc(model.name)}</h1>`,
    `<p style="margin:6px 0 16px;text-align:center;font:400 12.5px/1.5 ${SANS};color:${P.mut}">${esc(hi)}</p>`,
    model.note ? table('margin:0 0 14px', `<tr><td style="background:${P.soft};border-left:3px solid ${P.brand};padding:10px 12px;font:400 12.5px/1.55 ${SANS};color:${P.ink}"><b>From ${esc(who.owner)}:</b> ${br(model.note)}</td></tr>`) : '',
    ...tiles.map((g) => caption(g.caption) + tileRows(g.tiles)),
    slices.length > 1 ? caption(standing.caption) + table('table-layout:fixed;height:12px', `<tr>${slices.map((p) => `<td height="12" width="${((p.n / all) * 100).toFixed(2)}%" style="width:${((p.n / all) * 100).toFixed(2)}%;height:12px;background:${SLICE[p.tone]};font-size:0;line-height:0">&nbsp;</td>`).join('')}</tr>`) + `<p style="margin:7px 0 0;text-align:center;font:400 11px/1.8 ${SANS};color:${P.mut}">${slices.map((p) => `<span style="white-space:nowrap;margin:0 6px"><span style="display:inline-block;width:9px;height:9px;background:${SLICE[p.tone]};margin-right:4px">&nbsp;</span>${esc(p.label)} ${number(p.n)}</span>`).join(' ')}${standing.alert ? ` <b style="color:${P.alert};white-space:nowrap;margin-left:6px">${esc(standing.alert)}</b>` : ''}</p>` : '',
    first ? caption(funnel.caption) + table('', funnel.steps.map((s, i) => { const w = Math.round((s.n / first) * 100); return `<tr><td style="padding:4px 0;font:400 12.5px/1.4 ${SANS};color:${P.ink}">${esc(s.label)}</td><td width="52%" style="width:52%;padding:4px 10px">${table(`background:${P.line};height:11px`, `<tr>${w ? `<td width="${w}%" height="11" style="width:${w}%;height:11px;background:${i === funnel.steps.length - 1 ? P.brand : P.band};font-size:0;line-height:0">&nbsp;</td>` : ''}${w < 100 ? '<td height="11" style="height:11px;font-size:0;line-height:0">&nbsp;</td>' : ''}</tr>`)}</td><td align="right" style="text-align:right;font:400 12.5px/1.4 ${SANS};color:${P.mut}"><b style="color:${P.band}">${number(s.n)}</b></td></tr>`; }).join('')) + (funnel.drop ? `<p style="margin:6px 0 0;text-align:center;font:700 11.5px/1.5 ${SANS};color:${P.alert}">${esc(funnel.drop)}</p>` : '') : '',
    table('margin-top:20px;table-layout:fixed', `<tr class="hd"><th width="36%" align="left" style="width:36%;padding:0 10px 6px 0;font:700 10px/1.4 ${SANS};letter-spacing:1px;text-transform:uppercase;color:${P.mut}">&nbsp;</th><th width="32%" style="width:32%">&nbsp;</th><th width="32%" align="left" class="how" style="width:32%;padding:0 0 6px 12px;text-align:left;font:700 10px/1.4 ${SANS};letter-spacing:1px;text-transform:uppercase;color:${P.mut}">How it is worked out</th></tr>${facts.map(([k, v, how], i) => { const edge = `border-top:1px solid ${P.line};${i === facts.length - 1 ? `border-bottom:1px solid ${P.line};` : ''}`; return `<tr><th align="left" valign="top" style="${edge}padding:10px 10px 10px 0;text-align:left;font:700 10px/1.6 ${SANS};letter-spacing:1px;text-transform:uppercase;color:${P.mut}">${esc(k)}</th><td valign="top"${how ? '' : ' colspan="2"'} class="val" style="${edge}padding:10px 0;font:400 12.5px/1.55 ${SANS};color:${P.ink};word-break:break-word;overflow-wrap:anywhere">${br(v)}</td>${how ? `<td valign="top" class="how" style="${edge}padding:10px 0 10px 12px;font:400 11px/1.5 ${SANS};color:${P.mut};word-break:break-word;overflow-wrap:anywhere">${br(how)}</td>` : ''}</tr>`; }).join('')}`, 'facts'),
    filesLine ? `<p style="margin:18px 0 0;text-align:center;font:400 12px/1.6 ${SANS};color:${P.mut}">${esc(filesLine)}</p>` : '',
    `<table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="margin:16px auto 0"><tr><td align="center" bgcolor="${P.brand}" style="background:${P.brand};border-radius:8px"><a href="${esc(who.test ? reports : who.openUrl)}" style="display:inline-block;padding:12px 24px;font:600 13px/1 ${SANS};color:#ffffff;text-decoration:none;border-radius:8px">${esc(button)}</a></td></tr></table>`,
    who.test ? '' : `<p style="margin:10px 0 0;text-align:center;font:400 11.5px/1.6 ${SANS};color:${P.sub}">Opens without signing in. ${link(reports, `Have an account? Open ${product}`)}</p>`,
    `<p style="margin:16px 0 0;text-align:center;font:400 11px/1.6 ${SANS};color:${P.sub}">${esc(why)}${who.test ? '' : ` ${link(who.stopUrl, 'Stop these emails')}`}</p>`,
  ].join('');
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${esc(model.subject)}</title><style>@media (max-width:520px){.body{padding:18px 14px!important}.fig{font-size:21px!important}.facts,.facts tbody,.facts tr{display:block!important;width:100%!important}.facts .hd{display:none!important}.facts th,.facts td{display:block!important;width:auto!important}.facts th{padding:10px 0 2px!important;border-bottom:0!important}.facts .val,.facts .how{border-top:0!important;padding:0 0 8px!important}}</style></head><body style="margin:0;padding:0;background:${P.ground};color-scheme:light"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${P.ground}" style="background:${P.ground}"><tr><td align="center" style="padding:24px 10px"><!--[if mso]><table role="presentation" width="600"><tr><td><![endif]--><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;border-collapse:separate"><tr><td bgcolor="${P.band}" style="background:${P.band};border-radius:8px 8px 0 0;padding:16px 24px">${table('', `<tr><td style="font:600 16px/1.2 ${DISPLAY};color:#ffffff">${word}</td>${who.test ? `<td align="right" style="text-align:right;font:700 10.5px/1.3 ${SANS};letter-spacing:1px;color:#ffffff">TEST — ONLY YOU GOT THIS</td>` : ''}</tr>`)}</td></tr><tr><td class="body" bgcolor="${P.card}" style="background:${P.card};border-radius:0 0 8px 8px;padding:26px 28px 22px">${body}</td></tr><tr><td align="center" style="padding:16px 10px 4px;text-align:center;font:400 10.5px/1.7 ${SANS};color:${P.sub}"><b>${esc(product)}</b> · ${esc(model.tagline)}<br>© ${year} ${esc(product)}. All rights reserved.<br>${esc(sent)}</td></tr></table><!--[if mso]></td></tr></table><![endif]--></td></tr></table></body></html>`;

  const text = [
    `${product}${who.test ? '   TEST — ONLY YOU GOT THIS' : ''}`, '', model.name, hi, ...(model.note ? ['', `From ${who.owner}: ${model.note}`] : []),
    ...tiles.flatMap((g) => ['', g.caption.toUpperCase(), ...g.tiles.map((t) => `${t.figure}  ${t.label}: ${t.meaning}${t.delta ? ` (${t.delta.text} ${t.delta.versus})` : ''}`)]),
    ...(slices.length > 1 ? ['', standing.caption.toUpperCase(), `${slices.map((p) => `${p.label} ${number(p.n)}`).join(' · ')}${standing.alert ? ` · ${standing.alert}` : ''}`] : []),
    ...(first ? ['', funnel.caption.toUpperCase(), ...funnel.steps.map((s) => `${s.label}: ${number(s.n)}`), ...(funnel.drop ? [funnel.drop] : [])] : []),
    '', ...facts.flatMap(([k, v, how]) => [`${k.toUpperCase()}: ${String(v).replace(/\n/g, ', ')}`, ...(how ? [`  How it is worked out: ${how}`] : [])]), ...(filesLine ? ['', filesLine] : []), '', `${button}: ${who.test ? reports : who.openUrl}`, ...(who.test ? [] : [`Opens without signing in. Have an account? Open ${product}: ${reports}`]),
    '', why, ...(who.test ? [] : [`Stop these emails: ${who.stopUrl}`]), '', `${product} · ${model.tagline}`, `© ${year} ${product}. All rights reserved.`, sent,
  ].join('\n');
  return { subject: model.subject, html, text };
}
