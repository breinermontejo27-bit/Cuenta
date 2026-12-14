// Verifica las reglas de dependencia entre capas (Etapa 2, §2.2) leyendo los import de src/.
// Uso: node tools/check-architecture.js   · Sale con error y lista las infracciones.

import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative, dirname, sep, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(fileURLToPath(import.meta.url), '..', '..');
const SRC = join(RAIZ, 'src');

// Capa → capas de las que puede importar.
export const PERMITIDO = {
  core: ['core'],
  data: ['core', 'data'],
  business: ['business'],
  operations: ['business', 'data', 'core', 'operations'],
  services: ['core', 'services'],
  features: ['operations', 'business', 'ui', 'services', 'core', 'features'],
  ui: ['core', 'ui'],
  app: ['core', 'data', 'business', 'operations', 'services', 'features', 'ui'],
};

function recorrer(c) {
  return readdirSync(c).flatMap((n) => { const r = join(c, n); return statSync(r).isDirectory() ? recorrer(r) : [r]; });
}
const capaDe = (rel) => (rel.includes('/') ? rel.split('/')[0] : 'app');

// Modernización (docs/02 §1.1): reglas que pasarán a ser errores a medida que cada módulo se migre en la Etapa 4.
// Por ahora solo se cuentan como avisos: (1) las pantallas no deben importar servicios (infraestructura); (2) las
// pantallas no deben leer el estado en memoria con coleccion() (deben usar consultas filtradas por negocio).
export function revisar() {
  const problemas = [];
  const avisos = [];
  const archivos = recorrer(SRC).filter((f) => f.endsWith('.js')).map((f) => relative(SRC, f).split(sep).join('/'));
  for (const rel of archivos) {
    if (rel === 'precache-list.js') continue;
    const texto = readFileSync(join(SRC, rel), 'utf8');
    const capa = capaDe(rel);
    if (!PERMITIDO[capa]) { problemas.push(`${rel}: carpeta desconocida "${capa}"`); continue; }
    if (/\bwindow\.(?:cuentas|ORISMA)\b|\bglobalThis\.\w+\s*=/.test(texto)) problemas.push(`${rel}: crea variables globales`);
    // Importaciones sin usar (código muerto)
    const sinImports = texto.replace(/^\s*import\s[\s\S]*?from\s+['"][^'"]+['"];?$/gm, '').replace(/\bvoid\s+\w+;/g, '');
    for (const m of texto.matchAll(/^\s*import\s+(?:(\w+)|\{([^}]*)\})\s+from/gm)) {
      const nombres = m[1] ? [m[1]] : m[2].split(',').map((x) => x.trim().split(/\s+as\s+/).pop()).filter(Boolean);
      for (const n of nombres) if (!new RegExp(`\\b${n}\\b`).test(sinImports)) problemas.push(`${rel}: importa "${n}" y no lo usa`);
    }
    if (/\bvoid\s+\w+;/.test(texto)) problemas.push(`${rel}: usa "void" para silenciar una importación sin uso`);
    for (const m of texto.matchAll(/^\s*import\s[^'"]*?['"]([^'"]+)['"]/gm)) {
      const destino = m[1];
      if (!destino.startsWith('.')) { problemas.push(`${rel}: importa un paquete externo "${destino}"`); continue; }
      if (!destino.endsWith('.js')) problemas.push(`${rel}: la importación "${destino}" debe terminar en .js`);
      const absoluto = normalize(join(dirname(join(SRC, rel)), destino));
      const destRel = relative(SRC, absoluto).split(sep).join('/');
      if (destRel.startsWith('..')) { problemas.push(`${rel}: importa fuera de src/ (${destino})`); continue; }
      if (!existsSync(absoluto)) problemas.push(`${rel}: importa un archivo que no existe (${destino})`);
      const capaDestino = capaDe(destRel);
      if (!PERMITIDO[capa].includes(capaDestino)) problemas.push(`${rel}: la capa "${capa}" no puede importar de "${capaDestino}" (${destino})`);
      if (capa === 'features' && capaDestino === 'services') avisos.push(`${rel}: una pantalla importa un servicio (${destino})`);
      if (capa === 'features' && destRel === 'core/state.js' && /\bcoleccion\b/.test(m[0])) avisos.push(`${rel}: una pantalla lee coleccion() directamente`);
      if (capa === 'features' && capaDestino === 'features' && rel.split('/')[1] !== destRel.split('/')[1]) {
        problemas.push(`${rel}: un módulo no puede importar de otro módulo (${destino})`);
      }
    }
  }
  return { archivos: archivos.length, listado: archivos, problemas, avisos };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { archivos, problemas, avisos } = revisar();
  if (problemas.length) { console.error(`Infracciones de arquitectura (${problemas.length}):\n- ` + problemas.join('\n- ')); process.exit(1); }
  console.log(`Arquitectura correcta: ${archivos} archivos revisados.`);
  if (avisos.length) console.log(`Avisos de la modernización (pasarán a error al migrar cada módulo en la Etapa 4): ${avisos.length}. Detalle: node tools/check-architecture.js --avisos`);
  if (process.argv.includes('--avisos')) for (const a of avisos) console.log('  · ' + a);
}
