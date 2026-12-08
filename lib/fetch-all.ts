// يجلب كل الصفوف على دفعات، لأن Supabase يقطع النتيجة عند 1000 صف افتراضيًا.
type Page<T> = PromiseLike<{data: T[] | null; error: {message: string} | null}>;

export async function fetchAll<T>(build: (from: number, to: number) => Page<T>, size = 1000): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += size) {
    const {data, error} = await build(from, from + size - 1);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if (!data || data.length < size) return out;
  }
}
