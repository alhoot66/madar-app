// هل يظهر «مساعد مدار»؟ تقرؤه كل البرامج، بما فيها المثبّتة على الأجهزة، من موقع المعلمين (lib/assistant.ts).
// يُضبط في Vercel، مشروع madar-teachers، المتغير SUPPORT_ASSISTANT ثم إعادة النشر:
// ready إجابات جاهزة فقط، ai ذكاء اصطناعي. بلا قيمة لا يظهر المساعد لأحد.
export const dynamic = 'force-static';

export function GET() {
  const mode = process.env.SUPPORT_ASSISTANT;
  return Response.json(
    {mode: mode === 'ready' || mode === 'ai' ? mode : 'off'},
    {headers: {'Access-Control-Allow-Origin': '*', 'Cache-Control': 'public, max-age=0, must-revalidate'}},
  );
}
