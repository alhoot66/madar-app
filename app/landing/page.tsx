import type {Metadata} from 'next';
import {Landing} from '../_components/Landing';

export const metadata: Metadata = {
  title: 'مَدَار | منصة الإدارة والمتابعة المدرسية',
  description: 'منصة مدرسية مستقلة لإدارة المدرسة ومتابعة المعلمين والطلاب. دخول الإدارة ودخول المعلمين.',
};

export default function LandingPage() {
  return <Landing/>;
}
