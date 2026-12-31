import { money } from '@/lib/format';
import { PRICE_KIND } from '@/lib/labels';

const Row = ({ label, value, strong, muted }) => <div className={`flex justify-between gap-4 py-1.5 ${strong ? 'text-lg font-semibold' : ''} ${muted ? 'text-sm text-muted' : ''}`}><span>{label}</span><span className="tabular-nums">{value}</span></div>;

/** Renders a quote exactly as the server calculated it. No fee is ever worked out in the browser. */
export default function PriceBreakdown({ quote }) {
  return (
    <div>
      {quote.lines.map((l) => (
        <div key={l.label ?? `${l.course}${l.certificateType}`} className="border-b border-line pb-2">
          <Row label={<span className="font-semibold">{l.label ?? `${l.courseTitle}, ${l.certificateType} × ${l.quantity}`}</span>} value={money(l.gross)} />
          {!l.label && l.fees.map((f) => <Row key={f.kind} muted label={`${PRICE_KIND[f.kind]}: ${f.quantity} × ${money(f.unitPrice)}`} value={money(f.amount)} />)}
          {l.discount && <Row muted label={l.discount.rule.name} value={`−${money(l.discount.amount)}`} />}
        </div>
      ))}
      {quote.charges.map((c) => <Row key={c.rule.ruleId} label={c.rule.name} value={money(c.amount)} />)}
      {quote.tax && <Row label={`${quote.tax.rule.name} (${quote.tax.percent}%)`} value={money(quote.tax.amount)} />}
      <div className="mt-1 border-t border-line pt-1"><Row strong label="Total" value={money(quote.total)} /></div>
    </div>
  );
}
