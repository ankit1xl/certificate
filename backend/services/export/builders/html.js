// featureos:export-anywhere@1.0.1
import { withCurrencies } from '../table.js';
import { alignRight, displayText, xmlEscape } from '../values.js';

const STYLE = `
:root { color-scheme: light; }
body { margin: 32px; background: #fff; color: #1f2733; font: 14px/1.5 system-ui, "Segoe UI", Arial, sans-serif; }
h1 { margin: 0 0 12px; font-size: 20px; }
dl { display: grid; grid-template-columns: max-content 1fr; gap: 4px 16px; margin: 0 0 24px; padding: 12px 16px; border: 1px solid #d3d8e0; }
dt { font-weight: 600; } dd { margin: 0; overflow-wrap: anywhere; }
table { border-collapse: collapse; margin: 0 0 32px; }
caption { padding: 0 0 8px; text-align: left; font-size: 16px; font-weight: 600; }
th, td { padding: 6px 10px; border: 1px solid #d3d8e0; text-align: left; vertical-align: top; }
th { background: #f0f2f5; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
td { white-space: pre-wrap; } .n { text-align: right; white-space: nowrap; }
.t { mso-number-format: "\\@"; }
thead { display: table-header-group; } tr { break-inside: avoid; }
@media print { body { margin: 0; font-size: 10px; } }
`;
/** Pasted into Excel, class "t" keeps 007 and =1+1 as plain text. */
function tableHtml({ name, columns, rows }, dateFormat) {
  const classes = columns.map((c) => (alignRight(c.type) ? ' class="n"' : ' class="t"'));
  const head = columns.map((c) => `<th scope="col"${alignRight(c.type) ? ' class="n"' : ''}>${xmlEscape(c.label)}</th>`).join('');
  const body = rows.map((r) => `<tr>${r.map((v, i) => `<td${classes[i]}>${xmlEscape(displayText(v, columns[i], { dateFormat }))}</td>`).join('')}</tr>`).join('\n');
  return `<table>\n<caption>${xmlEscape(name)}</caption>\n<thead><tr>${head}</tr></thead>\n<tbody>\n${body}\n</tbody>\n</table>`;
}
export default function buildHtml(data) {
  const { name, info, options: { cover, dateFormat } } = data;
  const block = cover ? `<header>\n<dl>\n${info.map(([k, v]) => `<dt>${xmlEscape(k)}</dt><dd>${xmlEscape(v)}</dd>`).join('\n')}\n</dl>\n</header>\n` : '';
  return Buffer.from(`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${xmlEscape(name)}</title>
<style>${STYLE}</style>
</head>
<body>
<h1>${xmlEscape(name)}</h1>
${block}${withCurrencies(data.tables).map((t) => tableHtml(t, dateFormat)).join('\n')}
</body>
</html>
`);
}
