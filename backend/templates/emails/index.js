const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Each template returns { subject, lines, action? }. Lines are plain text and escaped by the layout. */
const templates = {
  accountCreated: (d) => ({
    subject: `Your ${d.org} account is ready`,
    lines: [`Hello ${d.name},`, 'An account has been created for you. Choose a password to sign in.', 'This link works for 7 days. After that, use "Forgot password" on the sign-in page.'],
    action: { label: 'Set my password', url: d.url },
  }),
  passwordReset: (d) => ({
    subject: 'Reset your password',
    lines: [`Hello ${d.name},`, 'Use the button below to choose a new password. The link works for 30 minutes.', 'If you did not ask for this, you can ignore this email.'],
    action: { label: 'Reset password', url: d.url },
  }),
  courseEnrolled: (d) => ({
    subject: `You are enrolled in ${d.course}`,
    lines: [`Hello ${d.name},`, `You now have access to ${d.course}.`],
    action: { label: 'Open my courses', url: d.url },
  }),
  examCompleted: (d) => ({
    subject: `Your result for ${d.exam}`,
    lines: [`Hello ${d.name},`, `You scored ${d.percentage}% in ${d.exam}. Result: ${d.passed ? 'Passed' : 'Not passed'}.`],
    action: { label: 'View my results', url: d.url },
  }),
  certificateIssued: (d) => ({
    subject: `Your ${d.type} certificate for ${d.course}`,
    lines: [`Congratulations ${d.name},`, `Your ${d.type} certificate for ${d.course} has been issued.`, `Certificate ID: ${d.certificateId}`],
    action: { label: 'View my certificates', url: d.url },
  }),
  certificateRevoked: (d) => ({
    subject: `Certificate ${d.certificateId} has been revoked`,
    lines: [`Hello ${d.name},`, `Your certificate for ${d.course} (${d.certificateId}) is no longer valid.`, 'Contact support if you have questions.'],
  }),
  partnerReceived: (d) => ({
    subject: 'We received your partner application',
    lines: [`Hello ${d.name},`, `Thank you for registering ${d.organization}. We will email you once it has been reviewed.`],
  }),
  partnerApproved: (d) => ({
    subject: 'Your partner account is approved',
    lines: [`Hello ${d.name},`, `${d.organization} is approved. You can now sign in and upload students.`],
    action: { label: 'Sign in', url: d.url },
  }),
  partnerRejected: (d) => ({
    subject: 'Update on your partner application',
    lines: [`Hello ${d.name},`, `We could not approve ${d.organization} at this time.`, ...(d.reason ? [`Reason: ${d.reason}`] : [])],
  }),
  uploadCompleted: (d) => ({
    subject: `Student import finished: ${d.count} students`,
    lines: [`Hello ${d.name},`, `${d.count} ${d.count === 1 ? 'row' : 'rows'} from ${d.file} ${d.count === 1 ? 'was' : 'were'} imported.`, d.due ? `Amount due: ${d.due}. Enrollments start after payment.` : 'No payment is due.'],
    action: { label: 'View upload', url: d.url },
  }),
  paymentSuccess: (d) => ({
    subject: `Payment received: ${d.amount}`,
    lines: [`Hello ${d.name},`, `We received ${d.amount} for order ${d.orderRef}.`],
    action: { label: 'View payments', url: d.url },
  }),
  paymentFailed: (d) => ({
    subject: `Payment failed for order ${d.orderRef}`,
    lines: [`Hello ${d.name},`, `Your payment of ${d.amount} did not go through. You can try again from your dashboard.`],
    action: { label: 'Try again', url: d.url },
  }),
  paymentRefunded: (d) => ({
    subject: `Refund for order ${d.orderRef}: ${d.amount}`,
    lines: [`Hello ${d.name},`, `We refunded ${d.amount} for order ${d.orderRef}.`, ...(d.full ? ['The order is now fully refunded, so the certificates it paid for are no longer included.'] : [])],
    action: { label: 'View payments', url: d.url },
  }),
  paymentReview: (d) => ({
    subject: `Payment ${d.orderRef} needs review`,
    lines: [d.reason],
    action: { label: 'Open payments', url: d.url },
  }),
  leadAdmin: (d) => ({
    subject: `New enquiry from ${d.name}`,
    lines: [`Source: ${d.source}`, `Name: ${d.name}`, `Email: ${d.email}`, ...(d.phone ? [`Phone: ${d.phone}`] : []), ...(d.message ? [`Message: ${d.message}`] : [])],
    action: { label: 'Open in CRM', url: d.url },
  }),
  leadAssigned: (d) => ({
    subject: `Lead assigned to you: ${d.lead}`,
    lines: [`Hello ${d.name},`, `${d.by} assigned you the lead ${d.lead}.`],
    action: { label: 'Open in CRM', url: d.url },
  }),
  leadAck: (d) => ({
    subject: 'We received your enquiry',
    lines: [`Hello ${d.name},`, `Thank you for contacting ${d.org}. Our team will reply soon.`],
  }),
  exportReady: (d) => ({
    subject: `Your ${d.source} export is ready`,
    lines: [`Hello ${d.name},`, `${d.filename} is ready, with ${d.rows} ${d.rows === 1 ? 'row' : 'rows'}.`, 'The link works for 24 hours. You will be asked to sign in with the same account.'],
    action: { label: 'Download the file', url: d.url },
  }),
  exportFailed: (d) => ({
    subject: `Your ${d.source} export did not finish`,
    lines: [`Hello ${d.name},`, `${d.filename} could not be made. ${d.reason}`],
  }),
};

export function renderEmail(name, data) {
  const template = templates[name];
  if (!template) throw new Error(`Unknown email template: ${name}`);
  const { subject, lines, action } = template(data);
  const paragraphs = lines.map((l) => `<p style="margin:0 0 14px;line-height:1.6">${esc(l)}</p>`).join('');
  const button = action
    ? `<p style="margin:24px 0"><a href="${esc(action.url)}" style="background:#1d4e89;color:#fff;padding:12px 22px;border-radius:6px;text-decoration:none;font-weight:600">${esc(action.label)}</a></p>`
    : '';
  return {
    subject: subject.replace(/[\r\n]+/g, ' '),
    html: `<!doctype html><html><body style="margin:0;background:#f3f5f8;font-family:Segoe UI,Arial,sans-serif;color:#1b2733"><div style="max-width:560px;margin:32px auto;background:#fff;padding:32px;border-radius:8px"><h2 style="margin:0 0 20px;font-size:18px">${esc(data.org)}</h2>${paragraphs}${button}</div></body></html>`,
    text: [...lines, action ? `${action.label}: ${action.url}` : ''].join('\n'),
  };
}
