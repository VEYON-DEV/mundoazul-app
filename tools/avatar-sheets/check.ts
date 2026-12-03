import { AvatarVisualCatalog } from '../../apps/api/src/avatar-ai/visual-catalog';

/*
 * Comprueba las hojas generadas con el mismo cargador que usa la API: versión,
 * personaje base, cobertura y orden de alias, tamaños y huellas sha256.
 *
 *   node_modules/.bin/tsx tools/avatar-sheets/check.ts
 */
const sheets = await new AvatarVisualCatalog().load();
const bytes = sheets.reduce((sum, s) => sum + s.bytes.length, 0);
console.log(`${sheets.length} hojas válidas, ${(bytes / 1024 / 1024).toFixed(2)} MB`);
for (const s of sheets) console.log(`${s.id}: ${s.label}`);
