'use client';
import {waLink} from '../../lib/messages';
import {useSupport} from '../../lib/support';

export const TRIAL_EMAIL = 'info@madarschool.net';
export const TRIAL_MESSAGE = [
  'السلام عليكم ورحمة الله',
  'أرغب في طلب تجربة نظام مدار لمدرستي.',
  '',
  'اسم المدرسة:',
  'المدينة:',
  'صفتي في المدرسة:',
].join('\n');

const MAILTO = `mailto:${TRIAL_EMAIL}?subject=${encodeURIComponent('طلب تجربة مدار لمدرسة')}&body=${encodeURIComponent(TRIAL_MESSAGE)}`;

/** زر طلب التجربة: يفتح واتساب الدعم بنفس رقم ContactButton، مع رسالة عربية جاهزة. */
export function LandingTrialCta({className}: {className?: string}) {
  const phone = useSupport();
  if (phone === undefined) {
    return <span className={className} aria-busy="true">جارٍ تجهيز الطلب...</span>;
  }
  if (phone) {
    return (
      <a className={className} href={waLink(TRIAL_MESSAGE, phone)} target="_blank" rel="noreferrer">
        اطلب تجربة لمدرستك
      </a>
    );
  }
  return <a className={className} href={MAILTO}>اطلب تجربة لمدرستك</a>;
}

export function LandingTrialEmail() {
  return <a href={`mailto:${TRIAL_EMAIL}`}>{TRIAL_EMAIL}</a>;
}
