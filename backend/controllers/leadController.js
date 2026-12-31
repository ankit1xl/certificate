import Lead from '../models/Lead.js';
import { buildSheet, XLSX_TYPE } from '../services/excelService.js';
import * as service from '../services/leadService.js';
import { syncSearch } from '../services/search/index.js';
import { querySource, sourceFirst } from '../services/tables/index.js';
import { notFound } from '../utils/AppError.js';
import { audit, reqCtx } from '../utils/audit.js';
import { created, ok, paged, sendFile } from '../utils/http.js';
import { tableQuery } from '../utils/query.js';

const populate = [{ path: 'assignedTo', select: 'name' }, { path: 'course', select: 'title' }];
export const create = async (req, res) => {
  const { website, ...data } = req.valid.body;
  // "website" is a hidden field people never see; only bots fill it in.
  if (!website) await service.createLead(data);
  created(res, null, 'Thank you. We received your enquiry and will reply soon.');
};
export const list = async (req, res) => paged(res, await querySource('admin-leads', req, tableQuery(req.valid.query)));
export const analytics = async (_req, res) => {
  const [byStatus, sources, dueFollowUps] = await Promise.all([
    Lead.aggregate([{ $match: { deletedAt: null } }, { $group: { _id: '$status', value: { $sum: 1 } } }]), Lead.distinct('source', { deletedAt: null }),
    Lead.countDocuments({ deletedAt: null, followUpAt: { $lte: new Date() }, status: { $nin: ['converted', 'closed', 'not_interested'] } }),
  ]);
  ok(res, { byStatus, sources, dueFollowUps });
};
export const detail = async (req, res) => {
  const lead = await Lead.findOne({ _id: req.valid.params.id, deletedAt: null }).populate(populate).lean();
  if (!lead) throw notFound('Lead');
  ok(res, lead);
};
export const update = async (req, res) => ok(res, await service.updateLead(req.valid.params.id, req.valid.body, reqCtx(req)), 'Lead saved');
export const remove = async (req, res) => {
  const lead = await Lead.findOneAndUpdate({ _id: req.valid.params.id, deletedAt: null }, { deletedAt: new Date() });
  if (!lead) throw notFound('Lead');
  await audit(reqCtx(req), 'lead.deleted', 'Lead', lead._id, { summary: lead.name });
  await syncSearch('leads', lead._id);
  ok(res, null, 'Lead deleted');
};
export const exportLeads = async (req, res) => {
  const { format } = req.valid.query;
  const rows = await sourceFirst('admin-leads', req, tableQuery(req.valid.query), 50_000);
  const columns = [
    ['Name', (r) => r.name], ['Email', (r) => r.email], ['Phone', (r) => r.phone], ['Organization', (r) => r.organization], ['Source', (r) => r.source], ['Enquiry type', (r) => r.enquiryType],
    ['Course', (r) => r.course?.title], ['Message', (r) => r.message], ['Status', (r) => r.status], ['Priority', (r) => r.priority], ['Assigned to', (r) => r.assignedTo?.name],
    ['Follow-up', (r) => r.followUpAt?.toISOString().slice(0, 10)], ['Received', (r) => r.createdAt.toISOString().slice(0, 10)],
  ].map(([label, value]) => ({ label, value }));
  sendFile(res, { buffer: buildSheet(columns, rows, { format, sheetName: 'Leads' }), filename: `leads.${format}`, type: format === 'csv' ? 'text/csv; charset=utf-8' : XLSX_TYPE });
};
