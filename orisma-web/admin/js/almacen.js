// Dónde se guarda el trabajo. Hoy: este navegador (IndexedDB). En la integración se cambia SOLO este archivo.
// Dos espacios que nunca se mezclan: «demo» y «real».
{
  let abierta = null;
  const abrir = () => { abierta ||= new Promise((si, no) => { const r = indexedDB.open('orisma-web-admin', 1); r.onupgradeneeded = () => r.result.createObjectStore('espacios', { keyPath: 'id' }); r.onsuccess = () => si(r.result); r.onerror = () => no(r.error); }).catch((e) => { abierta = null; throw e; }); return abierta; };
  window.OrismaAdmin = Object.assign(window.OrismaAdmin || {}, {
    almacen: {
      /** → { id, rev, datos } o null. */
      async leer(id) { const b = await abrir(); return new Promise((si, no) => { const r = b.transaction('espacios').objectStore('espacios').get(id); r.onsuccess = () => si(r.result || null); r.onerror = () => no(r.error); }); },
      /** Guarda si nadie guardó antes desde otra pestaña (rev). → nueva rev. Error «otra-pestana» si cambió. */
      async guardar(id, datos, rev) {
        const b = await abrir();
        return new Promise((si, no) => {
          let causa = null; const x = b.transaction('espacios', 'readwrite'); const s = x.objectStore('espacios'); const r = s.get(id);
          r.onsuccess = () => { if ((r.result ? r.result.rev : 0) !== rev) { causa = new Error('otra-pestana'); x.abort(); } else s.put({ id, rev: rev + 1, datos }); };
          x.oncomplete = () => si(rev + 1); x.onabort = () => no(causa || x.error); x.onerror = () => {};
        });
      },
    },
  });
}
