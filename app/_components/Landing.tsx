import Link from 'next/link';
import {SCHOOL_SIGNUP_OPEN} from '../../lib/school-signup';
import {LANDING_CREDIT, MANAGER_LOGIN, MANAGER_REGISTER, TEACHER_LOGIN} from '../../lib/sites';
import {LandingTrialCta, LandingTrialEmail} from './LandingTrial';

const FEATURES: {title: string; text: string}[] = [
  {title: 'الإدارة المدرسية', text: 'بيانات المدرسة والمعلمين وإسناد الفصول، وجدول المعلمين وحصص الانتظار، ومتابعة الغياب والسلوك.'},
  {title: 'المعلمون', text: 'جدول المعلم وفصوله، ورصد الحضور والغياب والسلوك، والدرجات، وطلب الاعتماد من الإدارة.'},
  {title: 'الحضور والسلوك', text: 'رصد يومي للغياب والتأخر، ومتابعة السلوك والمواظبة، وتنبيهات الغياب المتكرر.'},
  {title: 'الدرجات والاختبارات', text: 'رصد الدرجات والكشوف، وجدول الاختبارات واللجان والملاحظة وغياب الاختبارات.'},
  {title: 'الاعتماد والتقارير', text: 'طلبات اعتماد إلكترونية يراجعها المدير، وتقارير قابلة للطباعة لكشوف الفصول والحضور والسلوك.'},
  {title: 'الجرس والإدارة الصفية', text: 'جرس المدرسة والفصل، وأدوات الحصة: الكتب الدراسية والمقاعد والمشاركة والاختيار العشوائي والمؤقت والمجموعات.'},
];

const TRIAL_POINTS: {title: string; text: string}[] = [
  {title: 'تجربة على عمل المدرسة اليومي', text: 'ترى الإدارة والمعلمون الغياب والجدول والمتابعة كما تُستخدم في اليوم الدراسي.'},
  {title: 'برنامجان واضحان', text: 'برنامج للإدارة وبرنامج للمعلمين، ولكل مدرسة بياناتها وصلاحياتها.'},
  {title: 'طلب التجربة مباشرة', text: 'راسلنا عبر واتساب برسالة جاهزة، أو بالبريد، لنرتّب تجربة مناسبة لمدرستك.'},
];

/** صفحة الهبوط العامة لمدار: عربية، خفيفة، وتعمل أولًا على الجوال. */
export function Landing() {
  return (
    <div className="madar-landing">
      <style>{LANDING_CSS}</style>
      <header className="madar-landing-top">
        <a className="madar-landing-brand" href="#top">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon-192.png" alt="" width={44} height={44}/>
          <span>مَدَار</span>
        </a>
        <nav className="madar-landing-nav" aria-label="روابط الصفحة">
          <a className="madar-landing-jump" href="#features">المزايا</a>
          {SCHOOL_SIGNUP_OPEN && <a className="madar-landing-jump" href="#trial">التجربة</a>}
          <a className="madar-landing-jump" href="#enter">الدخول</a>
        </nav>
      </header>

      <main id="top">
        <section className="madar-landing-hero">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="madar-landing-mark" src="/splash/principal.jpg" alt="" width={220} height={220}/>
          <p className="madar-landing-kicker">منصة مدرسية مستقلة</p>
          <h1>مَدَار</h1>
          <p className="madar-landing-lead">إدارة المدرسة ومتابعة المعلمين والطلاب من مكان واحد: برنامج للمدير والإدارة، وبرنامج للمعلمين.</p>
          <div className="madar-landing-actions" id="enter">
            <a className="madar-landing-btn madar-landing-btn-manager" href={MANAGER_LOGIN}>
              دخول الإدارة
              <small>للمدير والوكيل والمرشد</small>
            </a>
            <a className="madar-landing-btn madar-landing-btn-teacher" href={TEACHER_LOGIN}>
              دخول المعلمين
              <small>للفصول والجدول والحضور</small>
            </a>
            {SCHOOL_SIGNUP_OPEN && <LandingTrialCta className="madar-landing-btn madar-landing-btn-trial"/>}
            {SCHOOL_SIGNUP_OPEN && (
              <a className="madar-landing-btn madar-landing-btn-register" href={MANAGER_REGISTER}>سجّل مدرستك</a>
            )}
          </div>
        </section>

        <section className="madar-landing-about" id="features" aria-labelledby="about-title">
          <h2 id="about-title">ماذا يقدّم مدار للمدرسة؟</h2>
          <p>يجمع مدار عمل الإدارة والمعلمين في منصة واحدة بالعربية، لكل مدرسة بياناتها وصلاحياتها. الإدارة تدخل من برنامج الإدارة، والمعلمون من برنامج المعلمين.</p>
          <div className="madar-landing-grid">
            {FEATURES.map(f => (
              <article key={f.title}>
                <h3>{f.title}</h3>
                <p>{f.text}</p>
              </article>
            ))}
          </div>
        </section>

        {/* دعوة المدارس للتجربة موقوفة مع تسجيل المدارس حتى ترد إدارة التعليم. */}
        {SCHOOL_SIGNUP_OPEN && <section className="madar-landing-trial" id="trial" aria-labelledby="trial-title">
          <h2 id="trial-title">جرّب مدار في مدرستك</h2>
          <p>اطلب تجربة واضحة قبل الاعتماد: نعرض لك كيف تدير المدرسة الحضور والمتابعة والتقارير من مكان واحد.</p>
          <div className="madar-landing-trial-grid">
            {TRIAL_POINTS.map(item => (
              <article key={item.title}>
                <h3>{item.title}</h3>
                <p>{item.text}</p>
              </article>
            ))}
          </div>
          <div className="madar-landing-trial-cta">
            <LandingTrialCta className="madar-landing-btn madar-landing-btn-trial"/>
            <p className="madar-landing-trial-mail">أو راسلنا على <LandingTrialEmail/></p>
          </div>
        </section>}
      </main>

      <footer className="madar-landing-foot">
        <p className="madar-landing-credit">
          <span>{LANDING_CREDIT[0]}</span>
          <span>{LANDING_CREDIT[1]}</span>
        </p>
        <p>نظام مدرسي مستقل، ولا يمثل منصة رسمية تابعة لوزارة التعليم.</p>
        <p><Link href="/privacy">سياسة الخصوصية</Link></p>
        <p>للتواصل: <LandingTrialEmail/></p>
        <small>جميع الحقوق محفوظة © 2026 — سعيد سعدي القرني</small>
      </footer>
    </div>
  );
}

const LANDING_CSS = `
body{background:#040a1f !important;color:#e9e4d6 !important}
.madar-landing{min-height:100vh;min-height:100dvh;background:radial-gradient(circle at 50% 0%,#0b1736 0%,#081230 42%,#040a1f 100%);color:#e9e4d6;font-family:'Segoe UI',Tahoma,Arial,sans-serif}
.madar-landing *{box-sizing:border-box}
.madar-landing-top{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:16px 20px;max-width:980px;margin:0 auto}
.madar-landing-brand{display:flex;align-items:center;gap:10px;color:#f1dcae;text-decoration:none;font-weight:700;font-size:22px}
.madar-landing-brand img{width:44px;height:44px;border-radius:12px;display:block}
.madar-landing-nav{display:flex;align-items:center;gap:14px;flex-wrap:wrap;justify-content:flex-end}
.madar-landing-jump{color:#c9a469;text-decoration:none;font-weight:700;padding:8px 4px}
.madar-landing-hero{max-width:760px;margin:0 auto;padding:12px 20px 36px;text-align:center}
.madar-landing-mark{width:min(52vw,220px);height:auto;aspect-ratio:1/1;object-fit:cover;border-radius:50%;display:block;margin:8px auto 18px;-webkit-mask-image:radial-gradient(closest-side,#000 86%,transparent 100%);mask-image:radial-gradient(closest-side,#000 86%,transparent 100%)}
.madar-landing-kicker{margin:0 0 8px;color:#c9a469;font-weight:700;letter-spacing:.02em}
.madar-landing h1{margin:0;font-size:clamp(42px,12vw,72px);line-height:1.15;font-weight:700;background:linear-gradient(180deg,#f1dcae,#c9a469);-webkit-background-clip:text;background-clip:text;color:transparent}
.madar-landing-lead{margin:14px auto 0;max-width:34em;font-size:clamp(16px,4.2vw,20px);line-height:1.9;color:#e9e4d6}
.madar-landing-actions{display:grid;gap:12px;margin:28px auto 0;max-width:520px}
.madar-landing-btn{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;min-height:64px;padding:14px 18px;border-radius:14px;text-decoration:none;font-weight:800;font-size:20px;line-height:1.3}
.madar-landing-btn small{font-weight:600;font-size:13px;opacity:.9}
.madar-landing-btn-manager{background:linear-gradient(180deg,#f1dcae,#c9a469);color:#1a1408}
.madar-landing-btn-teacher{background:#0f6b4f;color:#fff}
.madar-landing-btn-trial{background:#128c4a;color:#fff;grid-column:1/-1;box-shadow:0 8px 24px rgba(18,140,74,.28)}
.madar-landing-btn-register{background:transparent;color:#f1dcae;border:1.5px solid #c9a469;font-size:18px}
.madar-landing-about,.madar-landing-trial{max-width:980px;margin:0 auto;padding:12px 20px 28px}
.madar-landing-about h2,.madar-landing-trial h2{margin:0 0 10px;text-align:center;color:#f1dcae;font-size:clamp(22px,5vw,30px)}
.madar-landing-about>p,.madar-landing-trial>p{margin:0 auto 22px;max-width:40em;text-align:center;line-height:1.9;color:#d7d0c0}
.madar-landing-grid,.madar-landing-trial-grid{display:grid;gap:12px}
.madar-landing-grid article,.madar-landing-trial-grid article{background:rgba(255,255,255,.04);border:1px solid rgba(201,164,105,.28);border-radius:16px;padding:16px 16px 14px}
.madar-landing-grid h3,.madar-landing-trial-grid h3{margin:0 0 8px;color:#f1dcae;font-size:18px}
.madar-landing-grid p,.madar-landing-trial-grid p{margin:0;line-height:1.8;color:#d7d0c0;font-size:15px}
.madar-landing-trial{padding-top:8px;padding-bottom:36px}
.madar-landing-trial-cta{display:grid;gap:12px;max-width:520px;margin:22px auto 0;text-align:center}
.madar-landing-trial-mail{margin:0;color:#d7d0c0}
.madar-landing-trial-mail a,.madar-landing-foot a{color:#c9a469;font-weight:700}
.madar-landing-foot{max-width:980px;margin:0 auto;padding:36px 20px 48px;text-align:center;border-top:1px solid rgba(201,164,105,.22);color:#cfc6b4;line-height:1.9}
.madar-landing-credit{margin:0 0 18px;color:#f1dcae;font-weight:700;font-size:16px}
.madar-landing-credit span{display:block}
.madar-landing-foot p{margin:0 0 12px}
.madar-landing-foot small{display:block;margin-top:18px;opacity:.85}
@media (min-width:720px){
  .madar-landing-actions{grid-template-columns:1fr 1fr;max-width:640px}
  .madar-landing-btn-register{grid-column:1/-1}
  .madar-landing-grid{grid-template-columns:1fr 1fr}
  .madar-landing-trial-grid{grid-template-columns:1fr 1fr 1fr}
}
@media (min-width:980px){
  .madar-landing-grid{grid-template-columns:1fr 1fr 1fr}
}
`;
