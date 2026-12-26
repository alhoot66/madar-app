'use client';
import Link from 'next/link';
import {appHome} from '../../lib/roles';
import type {Theme} from '../../lib/theme';

/** رابط ظاهر أعلى الصفحات الفرعية يعيد المستخدم إلى لوحة التحكم. */
export function HomeLink({role, theme, className}: {role?: string | null; theme: Theme; className?: string}) {
  return (
    <Link
      href={appHome(role)}
      className={className}
      style={{display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 44, marginBottom: 12, color: theme.primary, fontWeight: 700, textDecoration: 'none'}}
    >
      <span aria-hidden="true">›</span>
      لوحة التحكم
    </Link>
  );
}
