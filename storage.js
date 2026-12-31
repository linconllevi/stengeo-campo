// Guarda tudo no aparelho (IndexedDB): kv = perfil e lista de lotes, visitas, arquivos = fotos e PDFs.
let db;
const abrir = () => (db ??= new Promise((ok, no) => {
  const r = indexedDB.open('stengeo-campo', 1);
  r.onupgradeneeded = () => {
    r.result.createObjectStore('kv');
    r.result.createObjectStore('visitas', { keyPath: 'id' });
    r.result.createObjectStore('arquivos', { keyPath: 'id' }).createIndex('visita', 'visita');
  };
  r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); db = null; }; ok(r.result); };
  r.onerror = () => { db = null; no(new Error('O navegador não liberou o armazenamento. Não use aba anônima.')); };
}));
// strict: só dá por salvo depois que o celular gravou de fato, para resistir a bateria que acaba ou app fechado à força.
async function tx(loja, modo, fn) {
  const d = await abrir();
  return new Promise((ok, no) => {
    const t = d.transaction(loja, modo, { durability: modo === 'readwrite' ? 'strict' : 'default' }), r = fn(t.objectStore(loja));
    t.oncomplete = () => ok(r?.result);
    t.onerror = t.onabort = () => no(new Error(t.error?.name === 'QuotaExceededError' ? 'O celular está sem espaço. Libere espaço antes de continuar.' : 'Não foi possível salvar no aparelho.'));
  });
}
export const get = k => tx('kv', 'readonly', s => s.get(k));
export const set = (k, v) => tx('kv', 'readwrite', s => s.put(v, k));
export const todos = loja => tx(loja, 'readonly', s => s.getAll());
export const ler = (loja, id) => tx(loja, 'readonly', s => s.get(id));
export const salvar = (loja, o) => tx(loja, 'readwrite', s => s.put(o));
export const apagar = (loja, id) => tx(loja, 'readwrite', s => s.delete(id));
/** Só os identificadores, sem carregar as fotos na memória. */
export const idsDe = visita => tx('arquivos', 'readonly', s => s.index('visita').getAllKeys(visita));
export const arquivosDe = visita => tx('arquivos', 'readonly', s => s.index('visita').getAll(visita));
