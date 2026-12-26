import {SCHOOL_SIGNUP_OPEN} from '../lib/school-signup';
import Link from 'next/link';
import {APP_TITLE, IS_PRINCIPAL_APP, IS_ROLE_APP} from '../lib/variant';
import {OpenRoleApp} from './_components/OpenRoleApp';
import {principalTheme} from '../lib/theme';
// في «مدار للإدارة المدرسية» تكون الروابط خضراء؛ وفي «مدار» العام تبقى بلونها الافتراضي.
const link = IS_PRINCIPAL_APP ? {color: principalTheme.primary} : undefined;
export default function Home(){if(IS_ROLE_APP)return <OpenRoleApp/>;return <main style={{maxWidth:760,margin:'12vh auto',padding:24,textAlign:'center'}}><h1 style={{fontSize:54}}>{APP_TITLE}</h1><h2>{IS_PRINCIPAL_APP?'برنامج المدير والوكيل لإدارة المدرسة':'منصة موحدة للإدارة والمعلمين'}</h2><Link href="/login" style={link}>الدخول إلى المنصة</Link>{SCHOOL_SIGNUP_OPEN&&<p><Link href="/register" style={link}>تسجيل مدرسة جديدة</Link></p>}<p style={{marginTop:90,fontSize:12}}>نظام مدرسي مستقل، ولا يمثل منصة رسمية تابعة لوزارة التعليم.</p><small>جميع الحقوق محفوظة © الأستاذ سعيد سعدي القرني</small></main>}