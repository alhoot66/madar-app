// الكتاب المدرسي الذي يختاره المعلم من جهازه: يُحفظ على هذا الجهاز فقط (IndexedDB) ولا يُرفع إلى مدار.

export type Book = {name: string; file: Blob};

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

/** «الثالث المتوسط / أ» ← «الثالث المتوسط»: كتاب واحد لكل شعب الصف. */
export const gradeOf = (className: string) => className.split('/')[0].trim();
