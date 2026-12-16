// Servidor de sincronización simulado (Etapa 7, D-30): implementa el contrato v1 en memoria con las mismas reglas de
// fusión que el dispositivo (src/business/sync-rules.js). Solo para pruebas; no es parte de la app.
import { fusionar } from '../../src/business/sync-rules.js';

export function crearServidor() {
  const negocios = new Map(); // negocioId → { seq, registros: Map(`${c}|${id}` → { c, registro, seq, origen }) }
  const del = (id) => { if (!negocios.has(id)) negocios.set(id, { seq: 0, registros: new Map() }); return negocios.get(id); };
  return {
    /** POST /v1/negocios/{id}/sync */
    enviar({ negocioId, dispositivoId, cambios }) {
      const n = del(negocioId);
      let aceptados = 0;
      for (const [c, lista] of Object.entries(cambios || {})) {
        for (const r of lista) {
          if (!r || r.negocioId !== negocioId) continue; // aislamiento por negocio
          const k = `${c}|${r.id}`;
          const previo = n.registros.get(k);
          const f = fusionar(c, previo ? previo.registro : null, r);
          if (!f.cambio) continue;
          n.seq += 1; aceptados += 1;
          // Si el servidor guardó exactamente lo que mandó el dispositivo, no se lo devuelve; si fusionó, sí.
          n.registros.set(k, { c, registro: f.registro, seq: n.seq, origen: f.registro === r ? dispositivoId : 'servidor' });
        }
      }
      return { aceptados };
    },
    /** GET /v1/negocios/{id}/sync?desde=…&dispositivo=… */
    recibir({ negocioId, dispositivoId, desde }) {
      const n = del(negocioId);
      const d = Number(desde) || 0;
      const cambios = {};
      for (const x of n.registros.values()) {
        if (x.seq <= d || x.origen === dispositivoId) continue;
        (cambios[x.c] ||= []).push(x.registro);
      }
      return { cambios, cursor: String(n.seq) };
    },
    /** Para las pruebas: todos los registros de un negocio. */
    contenido: (negocioId) => [...del(negocioId).registros.values()].map((x) => x.registro),
  };
}
