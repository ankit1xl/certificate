import { Router } from 'express';
import * as admin from '../controllers/adminController.js';
import * as certs from '../controllers/certificateController.js';
import * as courses from '../controllers/courseController.js';
import * as exams from '../controllers/examController.js';
import * as leads from '../controllers/leadController.js';
import * as partners from '../controllers/partnerController.js';
import * as payments from '../controllers/paymentController.js';
import * as pricing from '../controllers/pricingController.js';
import { updateLegal } from '../controllers/siteController.js';
import * as students from '../controllers/studentController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requirePermission as may, requireRole } from '../middleware/roleMiddleware.js';
import { iconUpload, documentUpload, imageUpload } from '../middleware/uploadMiddleware.js';
import { validate as check } from '../middleware/validationMiddleware.js';
import { idParam } from '../validators/common.js';
import * as v from '../validators/index.js';

const r = Router();
const id = check(idParam);
r.use(authenticate, requireRole('super_admin', 'admin'));

r.get('/dashboard', may('reports.view'), admin.dashboard);
r.get('/reports/:key', may('reports.view'), check(v.admin.report), admin.report);

r.get('/students', may('students.view'), check(v.student.list), students.list);
r.post('/students', may('students.manage'), check(v.student.create), students.create);
r.get('/students/:id', may('students.view'), id, students.detail);
r.put('/students/:id', may('students.manage'), check(v.student.update), students.update);
r.delete('/students/:id', may('students.manage'), id, students.remove);
r.post('/students/:id/enrollments', may('students.manage'), check(v.student.assign), students.assign);
r.get('/enrollments', may('students.view'), check(v.enrollment.list), students.enrollmentList);
r.put('/enrollments/:id', may('students.manage'), check(v.enrollment.update), students.updateEnrollment);

r.get('/partners', may('partners.view'), check(v.partner.list), partners.list);
r.get('/partners/:id', may('partners.view'), id, partners.detail);
r.put('/partners/:id', may('partners.manage'), check(v.partner.adminUpdate), partners.update);
r.get('/partners/:id/documents/:key', may('partners.manage'), check(v.partner.document), partners.downloadDocument);
r.post('/partners/:id/documents/:key', may('partners.manage'), check(v.partner.document), documentUpload, partners.replaceDocument);
r.post('/partners/:id/status', may('partners.manage'), check(v.partner.status), partners.setStatus);

r.get('/uploads', may('partners.view'), check(v.upload.list), partners.allUploads);

r.get('/courses', may('courses.view'), check(v.course.list), courses.list);
r.post('/courses', may('courses.manage'), check(v.course.create), courses.create);
r.get('/courses/:id', may('courses.view'), id, courses.detail);
r.put('/courses/:id', may('courses.manage'), check(v.course.update), courses.update);
r.delete('/courses/:id', may('courses.manage'), id, courses.archive);
r.post('/courses/:id/restore', may('courses.manage'), id, courses.restore);

r.get('/exams', may('exams.view'), check(v.exam.list), exams.list);
r.get('/exams/results', may('exams.view'), check(v.exam.results), exams.results);
r.post('/exams', may('exams.manage'), check(v.exam.create), exams.create);
r.get('/exams/:id', may('exams.view'), id, exams.detail);
r.put('/exams/:id', may('exams.manage'), check(v.exam.update), exams.update);
r.delete('/exams/:id', may('exams.manage'), id, exams.remove);
r.get('/exams/:id/questions', may('exams.view'), id, check(v.admin.list), exams.questions);
r.post('/exams/:id/questions', may('exams.manage'), check(v.exam.question), exams.addQuestion);
r.put('/questions/:id', may('exams.manage'), check(v.exam.question), exams.updateQuestion);
r.delete('/questions/:id', may('exams.manage'), id, exams.removeQuestion);

r.get('/certificates', may('certificates.view'), check(v.certificate.list), certs.list);
r.get('/certificates/export', may('certificates.view'), check(v.certificate.export), certs.exportRecords);
r.get('/certificates/verifications', may('certificates.view'), check(v.certificate.logs), certs.verificationLogs);
r.get('/certificate-templates', may('certificates.view'), certs.templates);
r.put('/certificate-templates/:type', may('certificates.manage'), check(v.certificate.template), certs.updateTemplate);
r.post('/certificate-templates/:type/preview', may('certificates.view'), check(v.certificate.template), certs.previewTemplate);
r.post('/certificate-templates/:type/signature', may('certificates.manage'), check(v.certificate.templateType), imageUpload, certs.uploadSignature);
r.post('/certificate-templates/:type/background', may('certificates.manage'), check(v.certificate.templateType), imageUpload, certs.uploadBackground);

r.get('/pricing', may('pricing.view'), check(v.pricing.list), pricing.list);
r.post('/pricing', may('pricing.manage'), check(v.pricing.create), pricing.create);
r.put('/pricing/:id', may('pricing.manage'), check(v.pricing.update), pricing.update);
r.delete('/pricing/:id', may('pricing.manage'), id, pricing.remove);
r.get('/pricing/:id/history', may('pricing.view'), id, pricing.history);

r.get('/payments', may('payments.view'), check(v.payment.list), payments.list);
r.get('/payments/:id', may('payments.view'), id, payments.detail);
r.get('/payments/:id/refunds', may('payments.view'), id, check(v.admin.list), payments.refunds);
r.post('/payments/:id/offline', may('payments.manage'), check(v.payment.offline), payments.offline);
r.post('/payments/:id/refund', may('payments.manage'), check(v.payment.refund), payments.refund);
r.post('/payments/:id/cancel', may('payments.manage'), id, payments.cancel);

r.get('/leads', may('leads.view'), check(v.lead.list), leads.list);
r.get('/leads/analytics', may('leads.view'), leads.analytics);
r.get('/leads/assignees', may('leads.view'), admin.assignees);
r.get('/leads/export', may('leads.view'), check(v.lead.export), leads.exportLeads);
r.get('/leads/:id', may('leads.view'), id, leads.detail);
r.put('/leads/:id', may('leads.manage'), check(v.lead.update), leads.update);
r.delete('/leads/:id', may('leads.manage'), id, leads.remove);

r.get('/settings', may('settings.view'), admin.settings);
r.put('/settings', may('settings.manage'), check(v.admin.settings), admin.updateSettings);
r.put('/settings/legal/:key', may('settings.manage'), check(v.admin.legal), updateLegal);
r.post('/settings/logo', may('settings.manage'), imageUpload, certs.uploadLogo);
r.post('/settings/favicon', may('settings.manage'), iconUpload, certs.uploadFavicon);
r.get('/audit-logs', may('settings.view'), check(v.admin.audit), admin.auditLogs);
r.get('/staff', requireRole('super_admin'), admin.staff);
r.post('/staff', requireRole('super_admin'), check(v.admin.staffCreate), admin.addStaff);
r.put('/staff/:id', requireRole('super_admin'), check(v.admin.staffUpdate), admin.editStaff);
export default r;
