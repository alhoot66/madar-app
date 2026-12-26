'use client';
import {usePathname} from 'next/navigation';
import PwaRegister from '../pwa-register';
import {Splash} from './Splash';
import {AndroidLinks} from './AndroidLinks';
import {AdminFrame} from './AdminFrame';
import {IS_ROLE_APP} from '../../lib/variant';

/** هيكل البرنامج: الشاشة الافتتاحية وعامل الخدمة وإطار الإدارة. صفحة الهبوط تعرض المحتوى وحده. */
export function AppChrome({landingHost, children}: {landingHost: boolean; children: React.ReactNode}) {
  const path = usePathname() ?? '';
  const landing = landingHost || path === '/landing' || path.startsWith('/landing/');
  if (landing) return <>{children}</>;
  return (
    <>
      <PwaRegister />
      <AndroidLinks />
      {IS_ROLE_APP && <Splash />}
      <AdminFrame>{children}</AdminFrame>
    </>
  );
}
