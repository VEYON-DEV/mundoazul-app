// Genera los glifos web de Ops desde el export SVG aprobado y copia el logo vectorial existente.
// Verifica cada archivo contra svg-manifest.json; si un hash no coincide, falla sin escribir nada.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const exportDir = `${root}output/icons-2026-10-28/svg/`;
const out = fileURLToPath(new URL('../src/ui/icons/glyphs.generated.ts', import.meta.url));
const logoSource = `${root}apps/mobile/assets/brand/logo-lockup.svg`;
const logoTarget = fileURLToPath(new URL('../src/assets/brand/logo-lockup.svg', import.meta.url));

// Solo los glifos que Ops usa. Los gestos toman el color del texto (currentColor).
const GLYPHS = ['conversaciones', 'personas', 'modelos', 'ajustes', 'cuaderno', 'memoria', 'trabajos', 'costos',
  'latencia', 'eventos', 'voz', 'llave', 'ojo', 'calendario', 'alerta', 'info', 'candado', 'lista', 'reloj'];
const GESTURES = ['check', 'cerrar', 'atras', 'girar', 'deshacer', 'derecha', 'abajo'];
const INK = '#0E2A5C';

const manifest = JSON.parse(readFileSync(`${exportDir}svg-manifest.json`, 'utf8'));
const sha = text => createHash('sha256').update(text).digest('hex');
const camel = name => name.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());

function parse(svg, gesture) {
  const stack = [{ children: [] }];
  for (const match of svg.matchAll(/<(\/?)([a-zA-Z]+)([^>]*?)(\/?)>/g)) {
    const [, closing, tag, rawAttrs, selfClosing] = match;
    if (tag === 'svg') continue;
    if (closing) { const node = stack.pop(); stack.at(-1).children.push(node); continue; }
    if (!['path', 'g', 'ellipse', 'circle', 'rect'].includes(tag)) throw new Error(`Etiqueta no admitida: ${tag}`);
    const attrs = {};
    for (const [, name, value] of rawAttrs.matchAll(/([a-zA-Z:-]+)="([^"]*)"/g)) {
      attrs[camel(name)] = gesture && value === INK ? 'currentColor' : value;
    }
    const node = { tag, attrs, children: [] };
    if (selfClosing) stack.at(-1).children.push(node); else stack.push(node);
  }
  if (stack.length !== 1) throw new Error('SVG mal formado');
  return stack[0].children;
}

const encode = nodes => nodes.map(node => node.children.length
  ? [node.tag, node.attrs, encode(node.children)] : [node.tag, node.attrs]);

function load(palette, name) {
  const key = `standalone/${palette}/${name}.svg`;
  const text = readFileSync(`${exportDir}${key}`, 'utf8');
  if (manifest.files[key] !== sha(text)) throw new Error(`Hash distinto en ${key}`);
  return { key, nodes: encode(parse(text, GESTURES.includes(name))) };
}

const lines = [];
for (const palette of ['marca', 'claro']) {
  lines.push(`  ${palette}: {`);
  for (const name of [...GLYPHS, ...GESTURES]) {
    const { nodes } = load(palette, name);
    lines.push(`    ${JSON.stringify(name)}: ${JSON.stringify(nodes)},`);
  }
  lines.push('  },');
}

const source = `// Generado por scripts/generate-icons.mjs desde output/icons-2026-10-28/svg/standalone (hashes de svg-manifest.json).
// No editar a mano: volver a ejecutar \`pnpm --filter @mundoazul/ops icons\`.
export type GlyphNode = readonly [tag: 'path' | 'g' | 'ellipse' | 'circle' | 'rect', attrs: Readonly<Record<string, string>>, children?: readonly GlyphNode[]];
export const GESTURES = ${JSON.stringify(GESTURES)} as const;
export const glyphs = {
${lines.join('\n')}
} as const satisfies Record<'marca' | 'claro', Record<string, readonly GlyphNode[]>>;
export type GlyphName = keyof typeof glyphs.marca;
export const LOGO_SHA256 = ${JSON.stringify(sha(readFileSync(logoSource)))};
`;

mkdirSync(fileURLToPath(new URL('../src/ui/icons/', import.meta.url)), { recursive: true });
mkdirSync(fileURLToPath(new URL('../src/assets/brand/', import.meta.url)), { recursive: true });
writeFileSync(out, source);
copyFileSync(logoSource, logoTarget);
console.log(`Glifos: ${GLYPHS.length + GESTURES.length} × 2 paletas → ${out}`);
