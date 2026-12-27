import type {Metadata} from 'next';
import {Landing} from '../_components/Landing';

export const metadata: Metadata = {
  title: 'مَدَار | منصة الإدارة والمتابعة المدرسية',
  description: 'منصة مدرسية مستقلة لإدارة المدرسة ومتابعة المعلمين والطلاب. اطلب تجربة لمدرستك، أو ادخل إلى برنامج الإدارة أو برنامج المعلمين.',
};

export default function LandingPage() {
  return <Landing/>;
}
