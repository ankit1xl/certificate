// featureos:table-standard-format1@1.8.2
export const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const contains = (s) => ({ $regex: escapeRegex(s), $options: 'i' });

const at = (value, time) => new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T${time}+05:30` : value);
/** Inclusive date range; date-only strings cover the whole day in India time, like every report. */
export function dateRange(from, to) {
  if (!from && !to) return undefined;
  return { ...(from && { $gte: at(from, '00:00:00.000') }), ...(to && { $lte: at(to, '23:59:59.999') }) };
}

/** Splits a validated list query into the shape services/tables reads. fixed: params the address decides, such as the exam of its questions. */
export const tableQuery = ({ page, limit, search, searchField, sort, filter, format: _format, ...params }, fixed) => ({ page, limit, search, searchField, sort, filter, params: { ...params, ...fixed } });

/** For lists that are not a table source. Those use services/tables. */
export async function paginate(model, filter, { page = 1, limit = 20, sort = { createdAt: -1 }, populate, select } = {}) {
  const q = model.find(filter).sort(sort).skip((page - 1) * limit).limit(limit);
  if (populate) q.populate(populate);
  if (select) q.select(select);
  const [items, total] = await Promise.all([q.lean(), model.countDocuments(filter)]);
  return { items, total, page, limit };
}
