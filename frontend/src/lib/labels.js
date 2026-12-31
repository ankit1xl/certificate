// One place for every status word and its tone, so a status looks the same on every screen.
const s = (label, tone = 'neutral') => ({ label, tone });
export const STATUS = {
  payment: { pending: s('Pending', 'warn'), initiated: s('Initiated', 'warn'), successful: s('Successful', 'good'), failed: s('Failed', 'bad'), refunded: s('Refunded'), partially_refunded: s('Partially refunded'), cancelled: s('Cancelled') },
  partner: { pending: s('Awaiting approval', 'warn'), active: s('Active', 'good'), rejected: s('Rejected', 'bad'), inactive: s('Inactive') },
  enrollment: { pending_payment: s('Awaiting payment', 'warn'), active: s('In progress', 'info'), completed: s('Completed', 'good'), cancelled: s('Cancelled') },
  certificate: { valid: s('Valid', 'good'), revoked: s('Revoked', 'bad'), invalid: s('Not found', 'bad') },
  lead: { new: s('New', 'info'), contacted: s('Contacted'), interested: s('Interested', 'good'), follow_up: s('Follow-up', 'warn'), converted: s('Converted', 'good'), not_interested: s('Not interested'), closed: s('Closed') },
  priority: { low: s('Low'), medium: s('Medium'), high: s('High', 'bad') },
  upload: { preview: s('Not confirmed', 'warn'), processing: s('Importing', 'info'), confirmed: s('Imported', 'good'), cancelled: s('Cancelled') },
  course: { published: s('Published', 'good'), draft: s('Draft', 'warn'), archived: s('Archived') },
  account: { true: s('Active', 'good'), false: s('Inactive') },
  access: { active: s('Active', 'good'), inactive: s('Inactive') },
  price: { live: s('Live', 'good'), scheduled: s('Scheduled', 'info'), ended: s('Ended'), off: s('Off') },
  result: { true: s('Passed', 'good'), false: s('Not passed', 'bad') },
};
export const CERT_TYPE = { attendance: 'Attendance', completion: 'Completion', expert: 'Expert' };
export const LEVEL = { beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced' };
export const ENQUIRY = { contact: 'Contact us', course: 'Course enquiry', partner: 'Partner enquiry', demo: 'Demo request', callback: 'Callback request', general: 'General enquiry' };
export const PRICE_KIND = {
  course_fee: 'Course fee', certificate_fee: 'Certificate fee', per_student: 'Per-student fee', bulk_upload_fee: 'Bulk upload fee', service_charge: 'Service charge',
  partner_registration: 'Partner registration fee', discount: 'Discount', tax: 'Tax / GST',
};
export const PAY_METHOD = { razorpay: 'Razorpay', offline: 'Offline', free: 'No charge' };
export const PURPOSE = { student_upload: 'Student upload', partner_registration: 'Registration fee' };
export const MODULES = { students: 'Students', partners: 'Partners', courses: 'Courses', exams: 'Exams', certificates: 'Certificates', pricing: 'Pricing & fees', payments: 'Payments', leads: 'CRM / Leads', reports: 'Overview & reports', settings: 'Settings' };
export const options = (map) => Object.entries(map).map(([value, l]) => ({ value, label: typeof l === 'string' ? l : l.label }));
