import {normalizePhone} from '../../lib/phone';

// رقم واتساب الدعم لكل البرامج، بما فيها المثبّتة على الأجهزة: تقرؤه من موقع المعلمين (lib/support.ts).
// يُضبط في Vercel، مشروع madar-teachers، المتغير SUPPORT_WHATSAPP ثم إعادة النشر. لا يُكتب في الكود لأن المستودع عام.
export const dynamic = 'force-static';

export function GET() {
  return Response.json(
    {whatsapp: normalizePhone(process.env.SUPPORT_WHATSAPP ?? '')},
    {headers: {'Access-Control-Allow-Origin': '*', 'Cache-Control': 'public, max-age=0, must-revalidate'}},
  );
}
