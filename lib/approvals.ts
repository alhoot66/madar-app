// أنواع طلبات الاعتماد وحالاتها.
export const REQUEST_TYPES: {value: string; label: string}[] = [
  {value: 'leave', label: 'استئذان أو إجازة'},
  {value: 'lesson_plan', label: 'اعتماد خطة دروس'},
  {value: 'exam', label: 'اعتماد اختبار أو أسئلة'},
  {value: 'activity', label: 'نشاط أو رحلة'},
  {value: 'grades', label: 'اعتماد درجات أو كشف'},
  {value: 'other', label: 'طلب آخر'},
];
export const typeLabel = (v?: string | null) => REQUEST_TYPES.find(t => t.value === v)?.label ?? (v || 'طلب');
export const STATUS: Record<string, [string, string]> = {
  pending: ['بانتظار الاعتماد', '#b26a00'], approved: ['معتمد', '#1f6b45'], rejected: ['مرفوض', '#a12222'],
};
export type ApprovalRequest = {
  id: string; requested_by: string; request_type: string | null; title: string | null; details: string | null;
  status: string; decided_by: string | null; decided_at: string | null; decision_note: string | null; created_at: string;
};
export const REQUEST_COLUMNS = 'id,requested_by,request_type,title,details,status,decided_by,decided_at,decision_note,created_at';
