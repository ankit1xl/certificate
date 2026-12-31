export const ROLES = { SUPER_ADMIN: 'super_admin', ADMIN: 'admin', STUDENT: 'student', PARTNER: 'partner' };
export const ADMIN_ROLES = [ROLES.SUPER_ADMIN, ROLES.ADMIN];

export const PERMISSION_MODULES = [
  'students', 'partners', 'courses', 'exams', 'certificates', 'pricing', 'payments', 'leads', 'reports', 'settings',
];
export const PERMISSIONS = PERMISSION_MODULES.flatMap((m) => [`${m}.view`, `${m}.manage`]);

export const CERTIFICATE_TYPES = ['attendance', 'completion', 'expert'];
export const PARTNER_STATUSES = ['pending', 'active', 'rejected', 'inactive'];
export const PAYMENT_STATUSES = [
  'pending', 'initiated', 'successful', 'failed', 'refunded', 'partially_refunded', 'cancelled',
];
export const PRICING_KINDS = [
  'course_fee', 'certificate_fee', 'per_student', 'bulk_upload_fee', 'service_charge',
  'partner_registration', 'discount', 'tax',
];
export const LEAD_STATUSES = ['new', 'contacted', 'interested', 'follow_up', 'converted', 'not_interested', 'closed'];
export const LEAD_PRIORITIES = ['low', 'medium', 'high'];
export const ENQUIRY_TYPES = ['contact', 'course', 'partner', 'demo', 'callback', 'general'];
