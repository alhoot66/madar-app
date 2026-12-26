import {I18nManager, type TextStyle} from 'react-native';

export const BRAND = '#1b4843';
export const BRAND_DARK = '#0d2f2c';
export const GOLD = '#c4a35a';
export const BG = '#edf2ee';
export const CARD = '#ffffff';
export const TEXT = '#24384a';
export const MUTED = '#64748b';
export const DANGER = '#a12222';
export const OK = '#1d6f6b';
export const LINE = '#b9cbd8';
export const SOFT = '#e7eeea';

export const PRIVACY_URL = 'https://manager.madarschool.net/privacy';
export const SITE_URL = 'https://manager.madarschool.net';
export const RESET_URL = 'https://teacher.madarschool.net/reset-password';

/** صف أفقي يبقى من اليمين حتى لو لم يُفعَّل RTL الأصلي بعد. */
export const rtlRow: 'row' | 'row-reverse' = I18nManager.isRTL ? 'row' : 'row-reverse';

export const rtlText: TextStyle = {textAlign: 'right', writingDirection: 'rtl'};

export function isManager(role?: string | null): boolean {
  return role === 'admin' || role === 'deputy' || role === 'counselor';
}

export function roleLabel(role: string | null | undefined, girls: boolean): string {
  if (role === 'admin') return girls ? 'مديرة' : 'مدير';
  if (role === 'deputy') return girls ? 'وكيلة' : 'وكيل';
  if (role === 'counselor') return girls ? 'موجهة طلابية' : 'مرشد طلابي';
  return girls ? 'معلمة' : 'معلم';
}
