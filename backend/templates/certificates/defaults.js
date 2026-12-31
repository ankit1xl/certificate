// Starting designs, one per certificate type. Admins edit the stored copies from the Certificates > Templates screen.
export default [
  {
    type: 'attendance', layout: 'modern', title: 'Certificate of Attendance', preamble: 'This certificate is presented to',
    body: 'for attending the sessions of {{courseName}}.', primaryColor: '#1d4e89', accentColor: '#4a90c2',
  },
  {
    type: 'completion', layout: 'classic', title: 'Certificate of Completion', preamble: 'This is to certify that',
    body: 'has successfully completed the course {{courseName}}.', primaryColor: '#14532d', accentColor: '#b08d3c',
  },
  {
    type: 'expert', layout: 'ornate', title: 'Certificate of Expertise', preamble: 'This is to certify that',
    body: 'has completed {{courseName}} and passed the expert examination.', primaryColor: '#3b1c5a', accentColor: '#c19a3f',
  },
];
