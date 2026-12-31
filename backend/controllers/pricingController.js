import { validate } from '../middleware/validationMiddleware.js';
import { createRule, deleteRule, liveRules, updateRule } from '../services/pricingService.js';
import { queryAll, querySource } from '../services/tables/index.js';
import { reqCtx } from '../utils/audit.js';
import { created, ok, paged } from '../utils/http.js';
import { tableQuery } from '../utils/query.js';
import { admin } from '../validators/index.js';

/** Live prices. A signed-in partner also sees their own special prices, never anyone else's. */
export const current = async (req, res) => {
  const rules = (await liveRules()).filter((r) => !r.partner || String(r.partner) === String(req.partner?._id));
  ok(res, rules.map(({ _id, name, kind, valueType, value, course, certificateType, minQuantity, partner }) => ({ _id, name, kind, valueType, value, course, certificateType, minQuantity, special: Boolean(partner) })));
};
export const list = async (req, res) => paged(res, await querySource('admin-pricing', req, tableQuery(req.valid.query)));
export const create = async (req, res) => created(res, await createRule(req.valid.body, reqCtx(req)), 'Price added');
export const update = async (req, res) => ok(res, await updateRule(req.valid.params.id, req.valid.body, reqCtx(req)), 'Price saved. Existing orders keep their old price.');
export const remove = async (req, res) => { await deleteRule(req.valid.params.id, reqCtx(req)); ok(res, null, 'Price deleted'); };
// Returns every change unless a page is asked for.
export const history = [validate(admin.wholeList), async (req, res) => paged(res, await (req.valid.query.limit ? querySource : queryAll)('admin-price-history', req, tableQuery(req.valid.query, { price: req.valid.params.id })))];
