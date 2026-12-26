// روابط مدار العامة على النطاق madarschool.net.
// صفحة الهبوط على النطاق الجذر، وبرنامج الإدارة على manager، وبرنامج المعلمين على teacher.
// admin.madarschool.net محجوز ولا يُربط من هنا ولا يُوجَّه في الشيفرة.

import {ADMIN_WEB, TEACHER_WEB} from './variant';

function trimUrl(url: string) {
  return url.replace(/\/+$/, '');
}

function hostOf(value: string | null | undefined) {
  return (value ?? '').split(':')[0].trim().toLowerCase();
}

/** النطاق الجذر وwww يعرضان صفحة الهبوط العامة. */
export const LANDING_HOSTS = (process.env.NEXT_PUBLIC_LANDING_HOSTS || 'madarschool.net,www.madarschool.net')
  .split(',')
  .map(h => h.trim().toLowerCase())
  .filter(Boolean);

export function isLandingHost(host: string | null | undefined) {
  return LANDING_HOSTS.includes(hostOf(host));
}

/** الموقع العام لصفحة الهبوط. */
export const LANDING_WEB = trimUrl(process.env.NEXT_PUBLIC_LANDING_WEB || 'https://madarschool.net');

/** برنامج الإدارة المدرسية (المدير والوكيل والمرشد). يتبع NEXT_PUBLIC_ADMIN_WEB. */
export const MANAGER_WEB = ADMIN_WEB;

/** برنامج المعلمين. يتبع NEXT_PUBLIC_TEACHER_WEB. */
export const TEACHER_SITE = TEACHER_WEB;

export const MANAGER_LOGIN = `${MANAGER_WEB}/login`;
export const TEACHER_LOGIN = `${TEACHER_SITE}/login`;
export const MANAGER_REGISTER = `${MANAGER_WEB}/register`;

/** سطرا الحقوق كما يظهران في صفحة الهبوط. */
export const LANDING_CREDIT = ['برمجة وتطوير سعيد سعدي القرني', 'بإشراف محمد آل قريزيح'] as const;
