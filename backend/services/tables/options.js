// featureos:table-standard-format1@1.8.2
// Filter choices for enum columns. The wording matches frontend/src/lib/labels.js.
const from = (map) => Object.entries(map).map(([value, label]) => ({ value, label }));

export const CERTIFICATE_TYPE = from({ attendance: 'Attendance', completion: 'Completion', expert: 'Expert' });
export const CERTIFICATE_STATUS = from({ valid: 'Valid', revoked: 'Revoked' });
export const CERTIFICATE_SOURCE = from({ automatic: 'Automatic', manual: 'Issued by staff', reissue: 'Reissue' });
export const VERIFY_RESULT = from({ valid: 'Valid', revoked: 'Revoked', invalid: 'Not found' });
export const VERIFY_METHOD = from({ manual: 'Typed in', link: 'Link or QR code' });
export const ENROLLMENT_STATUS = from({ pending_payment: 'Awaiting payment', active: 'In progress', completed: 'Completed', cancelled: 'Cancelled' });
export const PARTNER_STATUS = from({ pending: 'Awaiting approval', active: 'Active', rejected: 'Rejected', inactive: 'Inactive' });
export const PAYMENT_STATUS = from({
  pending: 'Pending', initiated: 'Initiated', successful: 'Successful', failed: 'Failed', refunded: 'Refunded', partially_refunded: 'Partially refunded', cancelled: 'Cancelled',
});
export const PAYMENT_METHOD = from({ razorpay: 'Razorpay', offline: 'Offline', free: 'No charge' });
export const PURPOSE = from({ student_upload: 'Student upload', partner_registration: 'Registration fee' });
export const UPLOAD_STATUS = from({ preview: 'Not confirmed', processing: 'Importing', confirmed: 'Imported', cancelled: 'Cancelled' });
export const LEAD_STATUS = from({ new: 'New', contacted: 'Contacted', interested: 'Interested', follow_up: 'Follow-up', converted: 'Converted', not_interested: 'Not interested', closed: 'Closed' });
export const PRIORITY = from({ low: 'Low', medium: 'Medium', high: 'High' });
export const ENQUIRY = from({ contact: 'Contact us', course: 'Course enquiry', partner: 'Partner enquiry', demo: 'Demo request', callback: 'Callback request', general: 'General enquiry' });
export const ACCOUNT = from({ active: 'Active', inactive: 'Inactive' });
export const STUDENT_SOURCE = from({ admin: 'Added by staff', partner: 'Partner upload', self: 'Self-registered' });
export const COURSE_STATUS = from({ published: 'Published', draft: 'Draft', archived: 'Archived' });
export const EXAM_STATUS = from({ published: 'Published', draft: 'Draft' });
export const LEVEL = from({ beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced' });
export const PARTNER_ACCESS = from({ all: 'All partners', assigned: 'Chosen partners' });
export const PRICE_KIND = from({
  course_fee: 'Course fee', certificate_fee: 'Certificate fee', per_student: 'Per-student fee', bulk_upload_fee: 'Bulk upload fee', service_charge: 'Service charge',
  partner_registration: 'Partner registration fee', discount: 'Discount', tax: 'Tax / GST',
});
export const PRICE_CHANGE = from({ created: 'Added', updated: 'Changed', deleted: 'Deleted' });
export const VALUE_TYPE = from({ flat: 'Fixed amount', percent: 'Percentage' });
export const PRICE_STATE = from({ live: 'Live', scheduled: 'Scheduled', ended: 'Ended', off: 'Off' });
export const ATTEMPT_STATUS = from({ submitted: 'Submitted', auto_submitted: 'Time ran out' });
export const STAFF_ROLE = from({ super_admin: 'Super admin', admin: 'Staff' });
export const AUDIT_AREA = [
  ...['Certificate', 'Course', 'Enrollment', 'Exam', 'Lead', 'Partner', 'Payment', 'Pricing', 'Setting', 'Student'].map((v) => ({ value: v, label: v })),
  { value: 'CertificateTemplate', label: 'Certificate template' }, { value: 'ExcelUpload', label: 'Upload' }, { value: 'User', label: 'Staff' },
];
