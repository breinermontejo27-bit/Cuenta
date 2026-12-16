// Transporte HTTP de la sincronización (Etapa 7, D-30: preparado, sin proveedor). Implementa el contrato de la API
// (docs/08 §4) con fetch. No se usa hasta que el dueño elija la nube: entonces se configura la dirección del
// servidor, el token de la sesión (nunca guardado en el repositorio) y se abre `connect-src` de la CSP a ese servidor.
//
// Contrato (v1):
//   POST {base}/v1/negocios/{negocioId}/sync          cuerpo { dispositivoId, cambios: { coleccion: [registros] } }
//                                                      respuesta { aceptados: número }
//   GET  {base}/v1/negocios/{negocioId}/sync?desde=… (y &dispositivo=…)
//                                                      respuesta { cambios: { coleccion: [registros] }, cursor }
//   POST {base}/v1/negocios/{negocioId}/respaldos     cuerpo: el archivo de respaldo (formato 4)
// El servidor autentica, autoriza por negocio y fusiona con las mismas reglas (business/sync-rules.js).

export const VERSION_API = 'v1';

export const CONTRATO = Object.freeze({
  enviar: (negocioId) => `/${VERSION_API}/negocios/${encodeURIComponent(negocioId)}/sync`,
  recibir: (negocioId, desde, dispositivoId) => `/${VERSION_API}/negocios/${encodeURIComponent(negocioId)}/sync?desde=${encodeURIComponent(desde || '')}&dispositivo=${encodeURIComponent(dispositivoId || '')}`,
  respaldos: (negocioId) => `/${VERSION_API}/negocios/${encodeURIComponent(negocioId)}/respaldos`,
});

/** Transporte { enviar, recibir } contra un servidor con el contrato v1. `token()` da el token vigente. */
export function crearTransporteHttp({ base, token = () => '', fetchFn = (...a) => fetch(...a) }) {
  const raiz = String(base || '').replace(/\/+$/, '');
  const pedir = async (metodo, ruta, cuerpo) => {
    const r = await fetchFn(raiz + ruta, {
      method: metodo,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    });
    if (!r.ok) throw new Error(`El servidor respondió ${r.status}`);
    return r.json();
  };
  return {
    enviar: ({ negocioId, dispositivoId, cambios }) => pedir('POST', CONTRATO.enviar(negocioId), { dispositivoId, cambios }),
    recibir: ({ negocioId, dispositivoId, desde }) => pedir('GET', CONTRATO.recibir(negocioId, desde, dispositivoId)),
  };
}
