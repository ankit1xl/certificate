// featureos:global-header@1.0.0
import { Award, BookOpen, Building2, ClipboardCheck, CreditCard, File, ListChecks, PanelLeft, Upload, Users } from 'lucide-react';

export const MODULES = {
  students: { label: 'Students', icon: Users }, partners: { label: 'Partners', icon: Building2 }, courses: { label: 'Courses', icon: BookOpen }, exams: { label: 'Exams', icon: ClipboardCheck },
  certificates: { label: 'Certificates', icon: Award }, payments: { label: 'Payments', icon: CreditCard }, leads: { label: 'Leads', icon: ListChecks }, uploads: { label: 'Uploads', icon: Upload },
  pages: { label: 'Pages', icon: File }, actions: { label: 'Actions', icon: PanelLeft },
};
export const moduleLabel = (key) => MODULES[key]?.label ?? key.charAt(0).toUpperCase() + key.slice(1);
export const moduleIcon = (key) => MODULES[key]?.icon ?? File;
