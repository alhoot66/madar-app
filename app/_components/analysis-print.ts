// طباعة قسم التحليل: لا يخرج مع الكشف إلا إذا طُلب، وفي ورقة وحده. القسم يحمل الصنف print-analysis.
export const ANALYSIS_CSS = `
.print-analysis .pa-row{display:flex;flex-wrap:wrap;gap:18px;align-items:center}
@media print{
body:not([data-print]) .print-analysis{display:none!important}
body[data-print=both] .print-analysis{break-before:page}
body[data-print=analysis] main section:not(.print-analysis){display:none!important}
.print-analysis{margin:0!important;padding:0 1px!important}
.print-analysis .pa-row{flex-wrap:nowrap}
.print-analysis .chart-scroll{overflow:visible!important;--col-min:0px}
}`;

/** الطباعة تبدأ داخل الضغطة نفسها (سفاري يمنع المؤجلة)، وتُزال العلامة عند أول لمسة بعدها لأن print() في الآيباد لا تنتظر. */
export function printAnalysis(mode: 'both' | 'analysis') {
  document.body.dataset.print = mode;
  window.print();
  const back = () => { removeEventListener('pointerdown', back, true); removeEventListener('keydown', back, true); delete document.body.dataset.print; };
  addEventListener('pointerdown', back, true); addEventListener('keydown', back, true);
}

/** لون الحالات التي تحتاج انتباهًا في الرسوم. */
export const LOW = '#c2493f';
