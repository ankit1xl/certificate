import Pricing from '../models/Pricing.js';
import PricingHistory from '../models/PricingHistory.js';
import Course from '../models/Course.js';
import AppError, { notFound } from '../utils/AppError.js';
import { audit } from '../utils/audit.js';
import { percentOf, toMinor } from '../utils/money.js';

const same = (a, b) => String(a) === String(b);
const specificity = (r) => (r.partner ? 4 : 0) + (r.course ? 2 : 0) + (r.certificateType ? 1 : 0);

export const liveRules = (at = new Date()) => Pricing.find({
  isActive: true, deletedAt: null, effectiveFrom: { $lte: at }, $or: [{ effectiveTo: null }, { effectiveTo: { $gt: at } }],
}).lean();

/** Matching rules, most specific first; ties go to the most recently effective rule. */
function matching(rules, kind, { partner, course = null, certificateType = null, quantity = 1 }) {
  return rules
    .filter((r) => r.kind === kind
      && (!r.partner || same(r.partner, partner))
      && (!r.course || same(r.course, course))
      && (!r.certificateType || r.certificateType === certificateType)
      && r.minQuantity <= quantity)
    .sort((a, b) => specificity(b) - specificity(a) || b.minQuantity - a.minQuantity || b.effectiveFrom - a.effectiveFrom);
}
const ruleRef = (r) => ({ ruleId: r._id, version: r.version, name: r.name });

/**
 * The only place where fees are calculated. Pure: rules in, breakdown out, all in minor units.
 * items: [{ course, courseTitle, certificateType, chargeCourseFee }]
 */
export function calculate(rules, { partner, items }) {
  const groups = new Map();
  for (const item of items) {
    const key = `${item.course}|${item.certificateType}`;
    const g = groups.get(key) ?? { course: item.course, courseTitle: item.courseTitle, certificateType: item.certificateType, quantity: 0, courseFeeQuantity: 0 };
    g.quantity += 1;
    if (item.chargeCourseFee) g.courseFeeQuantity += 1;
    groups.set(key, g);
  }

  const lines = [];
  for (const g of groups.values()) {
    const scope = { partner, course: g.course, certificateType: g.certificateType, quantity: items.length };
    const label = `${g.courseTitle} (${g.certificateType})`;
    const parts = [['course_fee', g.courseFeeQuantity], ['certificate_fee', g.quantity], ['per_student', g.quantity]]
      .map(([kind, quantity]) => ({ kind, quantity, rule: matching(rules, kind, scope)[0] }))
      .filter((p) => p.rule);
    if (!parts.length) {
      throw new AppError(422, `No price is set for ${label}. Ask an administrator to configure pricing.`, { code: 'PRICE_NOT_SET' });
    }
    const fees = parts.filter((p) => p.quantity > 0).map(({ kind, quantity, rule }) => {
      const unitPrice = toMinor(rule.value);
      return { kind, quantity, unitPrice, amount: unitPrice * quantity, rule: ruleRef(rule) };
    });
    const gross = fees.reduce((s, f) => s + f.amount, 0);
    // One discount per line: whichever saves the most.
    const best = matching(rules, 'discount', scope)
      .map((r) => ({ rule: ruleRef(r), amount: Math.min(gross, r.valueType === 'percent' ? percentOf(gross, r.value) : toMinor(r.value) * g.quantity) }))
      .sort((a, b) => b.amount - a.amount)[0];
    const discount = best?.amount ? best : null;
    lines.push({ course: g.course, courseTitle: g.courseTitle, certificateType: g.certificateType, quantity: g.quantity, fees, gross, discount, net: gross - (discount?.amount ?? 0) });
  }

  const subtotal = lines.reduce((s, l) => s + l.net, 0);
  const amountOf = (r) => (r.valueType === 'percent' ? percentOf(subtotal, r.value) : toMinor(r.value));
  const bulkFee = matching(rules, 'bulk_upload_fee', { partner, quantity: items.length })[0];
  const charges = [...(bulkFee ? [bulkFee] : []), ...matching(rules, 'service_charge', { partner, quantity: items.length })]
    .map((r) => ({ kind: r.kind, amount: amountOf(r), rule: ruleRef(r) }));
  return withTax(rules, partner, {
    lines, subtotal, charges,
    grossTotal: lines.reduce((s, l) => s + l.gross, 0),
    discountTotal: lines.reduce((s, l) => s + (l.discount?.amount ?? 0), 0),
    taxable: subtotal + charges.reduce((s, c) => s + c.amount, 0),
  });
}
function withTax(rules, partner, quote) {
  const rule = matching(rules, 'tax', { partner })[0];
  const tax = rule ? { percent: rule.value, amount: percentOf(quote.taxable, rule.value), rule: ruleRef(rule) } : null;
  return { ...quote, tax, total: quote.taxable + (tax?.amount ?? 0), currency: 'INR', calculatedAt: new Date() };
}

export const quoteUpload = async (partner, items) => calculate(await liveRules(), { partner, items });

/** Returns null when no registration fee applies. */
export async function quoteRegistration(partner) {
  const rules = await liveRules();
  const rule = matching(rules, 'partner_registration', { partner })[0];
  const amount = rule ? toMinor(rule.value) : 0;
  if (!amount) return null;
  const line = { label: rule.name, quantity: 1, gross: amount, discount: null, net: amount, fees: [{ kind: rule.kind, quantity: 1, unitPrice: amount, amount, rule: ruleRef(rule) }] };
  return withTax(rules, partner, { lines: [line], subtotal: amount, charges: [], grossTotal: amount, discountTotal: 0, taxable: amount });
}

// ---- rule management: every change is versioned ----
async function record(rule, change, ctx, before) {
  const snapshot = rule.toObject();
  await PricingHistory.create({ pricing: rule._id, version: rule.version, change, snapshot, changedBy: ctx.user._id });
  await audit(ctx, `pricing.${change}`, 'Pricing', rule._id, { summary: `${rule.name}: ${rule.value}${rule.valueType === 'percent' ? '%' : ''}`, before, after: snapshot });
}
function assertScope({ kind, valueType, value, course, certificateType, effectiveFrom, effectiveTo }) {
  const problem = (['discount', 'service_charge'].includes(kind) ? null
    : kind === 'tax' ? (valueType !== 'percent' && 'Tax must be a percentage')
      : (valueType !== 'flat' && 'This fee must be a fixed amount'))
    || (valueType === 'percent' && value > 100 && 'A percentage cannot be more than 100')
    || (['tax', 'service_charge', 'bulk_upload_fee', 'partner_registration'].includes(kind) && (course || certificateType)
      && 'This rule applies to a whole order, so it cannot be limited to a course or certificate type')
    || (effectiveTo && new Date(effectiveTo) <= new Date(effectiveFrom ?? Date.now()) && 'The end date must be after the start date');
  if (problem) throw new AppError(422, problem, { code: 'INVALID_RULE' });
}
export async function createRule(data, ctx) {
  assertScope(data);
  if (data.course && !(await Course.exists({ _id: data.course }))) throw notFound('Course');
  const rule = await Pricing.create(data);
  await record(rule, 'created', ctx);
  return rule;
}
export async function updateRule(id, data, ctx) {
  const rule = await Pricing.findOne({ _id: id, deletedAt: null });
  if (!rule) throw notFound('Pricing rule');
  const before = rule.toObject();
  rule.set(data);
  assertScope(rule);
  rule.version += 1;
  await rule.save();
  await record(rule, 'updated', ctx, before);
  return rule;
}
export async function deleteRule(id, ctx) {
  const rule = await Pricing.findOne({ _id: id, deletedAt: null });
  if (!rule) throw notFound('Pricing rule');
  const before = rule.toObject();
  rule.set({ deletedAt: new Date(), isActive: false, version: rule.version + 1 });
  await rule.save();
  await record(rule, 'deleted', ctx, before);
}
