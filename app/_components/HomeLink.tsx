'use client';
import Link from 'next/link';
import {appHome} from '../../lib/roles';
import {readProfile} from '../../lib/offline';
import type {Theme} from '../../lib/theme';

/** رابط ظاهر أعلى الصفحات الفرعية يعيد المستخدم إلى لوحة التحكم. */
export function HomeLink({role, solo, theme, className}: {role?: string | null; solo?: boolean; theme: Theme; className?: string}) {
  const cached = readProfile()?.p;
  return (
    <Link
      href={appHome(role ?? cached?.role, solo ?? cached?.schools?.solo)}
      className={className}
      style={{display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 44, marginBottom: 12, color: theme.primary, fontWeight: 700, textDecoration: 'none'}}
    >
      <span aria-hidden="true">›</span>
      لوحة التحكم
    </Link>
  );
}
