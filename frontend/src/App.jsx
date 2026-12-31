// featureos:global-header@1.0.0
// featureos:draggable-sidebar@1.1.1
import { Award, BookOpen, Building2, CalendarClock, ChartColumn, ClipboardCheck, CreditCard, FileSpreadsheet, GraduationCap, History, IndianRupee, LayoutDashboard, ListChecks, Settings, Upload, UserRound, Users } from 'lucide-react';
import { lazy, Suspense } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import DashboardLayout from '@/components/layout/DashboardLayout';
import PublicLayout from '@/components/layout/PublicLayout';
import { LEGAL } from '@/components/site/legal';
import { Skeleton } from '@/components/ui';
import { homeFor, useAuth } from '@/context/AuthContext';
import { fileName, PAGES } from '@/pages/public/info/pages';

const pages = import.meta.glob('./pages/**/*.jsx');
const cache = {};
/** <Page of="admin/Students" /> loads that screen only when it is opened. */
const page = (name) => { cache[name] ??= lazy(pages[`./pages/${name}.jsx`]); const P = cache[name]; return <P />; };

// The name is taken from the path. A page without a file is not found; a test makes sure that no file is missing.
const infoRoutes = PAGES.map(({ path }) => [path, `public/info/${fileName(path)}`]).filter(([, name]) => pages[`./pages/${name}.jsx`]);

// The ids of sections and items are in everybody's saved menu order: never change one, whatever happens to its name or address.
const ADMIN = [
  ['manage', 'Manage', [
    { id: 'dashboard', to: '/admin/dashboard', label: 'Overview', icon: LayoutDashboard, permission: 'reports.view' }, { id: 'students', to: '/admin/students', label: 'Students', icon: Users, permission: 'students.view' },
    { id: 'partners', to: '/admin/partners', label: 'Partners', icon: Building2, permission: 'partners.view' }, { id: 'courses', to: '/admin/courses', label: 'Courses', icon: BookOpen, permission: 'courses.view' },
    { id: 'exams', to: '/admin/exams', label: 'Exams', icon: ClipboardCheck, permission: 'exams.view' }, { id: 'certificates', to: '/admin/certificates', label: 'Certificates', icon: Award, permission: 'certificates.view' },
  ]],
  ['business', 'Business', [
    { id: 'pricing', to: '/admin/pricing', label: 'Pricing & Fees', icon: IndianRupee, permission: 'pricing.view' }, { id: 'payments', to: '/admin/payments', label: 'Payments', icon: CreditCard, permission: 'payments.view' },
    { id: 'leads', to: '/admin/leads', label: 'CRM / Leads', icon: ListChecks, permission: 'leads.view' },
  ]],
  ['setup', 'Setup', [
    { id: 'reports', to: '/admin/reports', label: 'Reports', icon: ChartColumn, permission: 'reports.view' }, { id: 'scheduled-reports', to: '/admin/scheduled-reports', label: 'Scheduled Reports', icon: CalendarClock, permission: 'reports.view' },
    { id: 'settings', to: '/admin/settings', label: 'Settings', icon: Settings },
  ]],
].flatMap(([section, group, items]) => items.map((n) => ({ ...n, section, group })));
const PARTNER = [
  { id: 'dashboard', to: '/partner/dashboard', label: 'Dashboard', icon: LayoutDashboard }, { id: 'upload', to: '/partner/upload', label: 'Upload Students', icon: Upload }, { id: 'students', to: '/partner/students', label: 'Students', icon: Users },
  { id: 'payments', to: '/partner/payments', label: 'Payments', icon: CreditCard }, { id: 'certificates', to: '/partner/certificates', label: 'Certificates', icon: Award }, { id: 'uploads', to: '/partner/uploads', label: 'Upload History', icon: History }, { id: 'scheduled-reports', to: '/partner/scheduled-reports', label: 'Scheduled Reports', icon: CalendarClock }, { id: 'profile', to: '/partner/profile', label: 'Profile', icon: UserRound },
];
const STUDENT = [
  { id: 'dashboard', to: '/student/dashboard', label: 'Dashboard', icon: LayoutDashboard }, { id: 'courses', to: '/student/courses', label: 'My Courses', icon: BookOpen }, { id: 'exams', to: '/student/exams', label: 'Exams', icon: ClipboardCheck },
  { id: 'results', to: '/student/results', label: 'Results', icon: FileSpreadsheet }, { id: 'certificates', to: '/student/certificates', label: 'My Certificates', icon: GraduationCap }, { id: 'profile', to: '/student/profile', label: 'Profile', icon: UserRound },
];

const Waiting = () => <div role="status" aria-label="Loading" className="mx-auto max-w-6xl space-y-4 p-8"><Skeleton className="h-10 w-64" /><Skeleton className="h-64" /></div>;
function Guard({ roles }) {
  const { user, ready } = useAuth();
  const location = useLocation();
  if (!ready) return <Waiting />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return roles.includes(user.role) ? <Outlet /> : <Navigate to={homeFor(user)} replace />;
}
/** One frame for every signed-in page, so the header stays put while pages change. */
function RoleLayout() {
  const { user } = useAuth();
  if (user.role === 'student') return <DashboardLayout nav={STUDENT} home="/student/dashboard" area="Student" />;
  if (user.role === 'partner') return <DashboardLayout nav={PARTNER} home="/partner/dashboard" area="Partner" />;
  return <DashboardLayout nav={ADMIN} home="/admin/dashboard" area="Administration" look="ocean" />;
}
/** Staff without access to the overview start on the first screen they can open. */
function AdminHome() {
  const { can } = useAuth();
  return <Navigate to={ADMIN.find((n) => !n.permission || can(n.permission)).to} replace />;
}
function AdminOverview() {
  const { can } = useAuth();
  return can('reports.view') ? page('admin/Overview') : <AdminHome />;
}

export default function App() {
  return (
    <Suspense fallback={<Waiting />}>
      <Routes>
        <Route element={<PublicLayout />}>
          <Route index element={page('public/Home')} />
          <Route path="courses" element={page('public/Courses')} />
          <Route path="courses/:slug" element={page('public/CourseDetail')} />
          <Route path="verify" element={page('public/Verify')} />
          <Route path="verify/:certificateId" element={page('public/Verify')} />
          <Route path="contact" element={page('public/Contact')} />
          <Route path="partners/register" element={page('public/PartnerRegister')} />
          {infoRoutes.map(([path, name]) => <Route key={path} path={path} element={page(name)} />)}
          {Object.keys(LEGAL).map((path) => <Route key={path} path={path} element={page('public/Legal')} />)}
          <Route path="login" element={page('public/Login')} />
          <Route path="register" element={page('public/Register')} />
          <Route path="forgot-password" element={page('public/ForgotPassword')} />
          <Route path="reset-password" element={page('public/ResetPassword')} />
          <Route path="*" element={page('public/NotFound')} />
        </Route>
        <Route path="r/:token" element={page('reports/SharedReport')} />
        <Route path="r/:token/stop" element={page('reports/StopReport')} />
        <Route element={<Guard roles={['student']} />}>
          <Route path="student/exam/:id" element={page('student/TakeExam')} />
        </Route>
        <Route element={<Guard roles={['super_admin', 'admin', 'partner', 'student']} />}><Route element={<RoleLayout />}>
          <Route path="search" element={page('shared/Search')} />
          <Route path="notifications" element={page('shared/Notifications')} />
          <Route path="exports/:id" element={page('exports/ExportDownload')} />
          <Route path="student" element={<Guard roles={['student']} />}>
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={page('student/Dashboard')} />
            <Route path="courses" element={page('student/Courses')} />
            <Route path="courses/:id" element={page('student/CourseView')} />
            <Route path="exams" element={page('student/Exams')} />
            <Route path="results" element={page('student/Results')} />
            <Route path="certificates" element={page('student/Certificates')} />
            <Route path="profile" element={page('student/Profile')} />
          </Route>
          <Route path="partner" element={<Guard roles={['partner']} />}>
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={page('partner/Dashboard')} />
            <Route path="upload" element={page('partner/Upload')} />
            <Route path="uploads" element={page('partner/Uploads')} />
            <Route path="uploads/:id" element={page('partner/UploadDetail')} />
            <Route path="students" element={page('partner/Students')} />
            <Route path="payments" element={page('partner/Payments')} />
            <Route path="payments/:id" element={page('partner/PaymentDetail')} />
            <Route path="certificates" element={page('partner/Certificates')} />
            <Route path="scheduled-reports" element={page('reports/ScheduledReports')} />
            <Route path="scheduled-reports/new" element={page('reports/ReportBuilder')} />
            <Route path="scheduled-reports/:id" element={page('reports/ReportBuilder')} />
            <Route path="profile" element={page('partner/Profile')} />
          </Route>
          <Route path="admin" element={<Guard roles={['super_admin', 'admin']} />}>
            <Route index element={<AdminHome />} />
            <Route path="dashboard" element={<AdminOverview />} />
            <Route path="students" element={page('admin/Students')} />
            <Route path="students/:id" element={page('admin/StudentDetail')} />
            <Route path="partners" element={page('admin/Partners')} />
            <Route path="partners/:id" element={page('admin/PartnerDetail')} />
            <Route path="courses" element={page('admin/Courses')} />
            <Route path="courses/:id" element={page('admin/CourseEdit')} />
            <Route path="exams" element={page('admin/Exams')} />
            <Route path="exams/:id" element={page('admin/ExamDetail')} />
            <Route path="certificates" element={page('admin/Certificates')} />
            <Route path="certificates/:id" element={page('admin/CertificateDetail')} />
            <Route path="pricing" element={page('admin/Pricing')} />
            <Route path="payments" element={page('admin/Payments')} />
            <Route path="payments/:id" element={page('admin/PaymentDetail')} />
            <Route path="leads" element={page('admin/Leads')} />
            <Route path="reports" element={page('admin/Reports')} />
            <Route path="scheduled-reports" element={page('reports/ScheduledReports')} />
            <Route path="scheduled-reports/new" element={page('reports/ReportBuilder')} />
            <Route path="scheduled-reports/:id" element={page('reports/ReportBuilder')} />
            <Route path="settings" element={page('admin/Settings')} />
          </Route>
        </Route></Route>
      </Routes>
    </Suspense>
  );
}
