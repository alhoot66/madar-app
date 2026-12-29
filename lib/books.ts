// كتب المعلم المحلية: تُحفظ على هذا الجهاز فقط (IndexedDB) ولا تُرفع إلى مدار.
// مبني على أداة «الكتاب» غير المنشورة، مع قائمة بالكتب المفتوحة مؤخرًا.

import {localRead, localWrite} from './classroom';

export type Book = {name: string; file: Blob};
export type RecentBook = {key: string; name: string; openedAt: number; catalogId?: string};

const RECENT = 'madar_books_recent';
const MAX_RECENT = 12;

function store(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('madar-books', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('books');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result, tx = db.transaction('books', mode), req = run(tx.objectStore('books'));
      tx.oncomplete = () => { db.close(); resolve(req.result); };
      tx.onerror = tx.onabort = () => { db.close(); reject(tx.error); };
    };
  });
}

export const readBook = async (key: string) => (await store('readonly', s => s.get(key)) as Book | undefined) ?? null;
export const saveBook = async (key: string, book: Book) => { await store('readwrite', s => s.put(book, key)); };
export const removeBook = async (key: string) => { await store('readwrite', s => s.delete(key)); };

export const recentBooks = (): RecentBook[] => localRead<RecentBook[]>(RECENT) ?? [];

export function rememberBook(entry: RecentBook) {
  const next = [entry, ...recentBooks().filter(x => x.key !== entry.key)].slice(0, MAX_RECENT);
  localWrite(RECENT, next);
}

export function forgetBook(key: string) {
  localWrite(RECENT, recentBooks().filter(x => x.key !== key));
}

/** «الثالث المتوسط / أ» ← «الثالث المتوسط»: كتاب واحد لكل شعب الصف. */
export const gradeOf = (className: string) => className.split(/\s*[\/\-–|]\s*/)[0].trim();
