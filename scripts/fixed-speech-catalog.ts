// Build: pnpm exec esbuild scripts/fixed-speech-catalog.ts --bundle --platform=node --format=cjs --packages=external --alias:@mundoazul/shared=./packages/shared/src/index.ts --outfile=.dev-logs/local-speech/catalog.cjs
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { isWheel, ROUTINES, START, counted, type State } from '../apps/mobile/src/features/actividades/movimiento/routine-model';
import { routineNarration, wheelQuestion } from '../apps/mobile/src/features/actividades/movimiento/routine-narration';
import { PASSPORTS } from '../apps/mobile/src/features/actividades/movimiento/passport-model';
import { splitSpeech } from '../apps/mobile/src/lib/voice/speech-text';
import { expressiveSpeech, normalizeSpokenText, SPEECH_RENDER_VERSION } from '../apps/mobile/src/lib/voice/speech-style';
import { ACTIVITIES, ISLANDS, QUESTIONS } from '@mundoazul/shared';
import { ACCOUNT_EXPLANATIONS } from '../apps/mobile/src/features/account/account-model';
import { WALK_CUES } from '../apps/mobile/src/features/actividades/movimiento/walk-narration';
import { textosFijosLetras } from '../apps/mobile/src/features/actividades/letras/voz-textos';
const lines=new Set<string>();
const add=(text:string)=>splitSpeech(normalizeSpokenText(text)).forEach(p=>lines.add(p));
const plansFor=(level:keyof typeof ROUTINES)=>isWheel(level)?[1,7,13].flatMap(week=>(level==='B'||level==='C'?[false,true]:[false]).map(plus=>({plus,week}))):[null];
for(const level of Object.keys(ROUTINES) as (keyof typeof ROUTINES)[]) for(let i=0;i<ROUTINES[level].length;i++) for(const camera of [false,true]) for(const plan of plansFor(level)) {
 for(const kind of ['inicio','camara','listo','preparado','comprobacion','descanso','fin'] as const) {
  const state={...START,level,plan,camera,phase:kind==='inicio'||kind==='camara'||kind==='fin'?{kind}:{kind,i}} as State;
  for(const available of [false,true]) {const text=routineNarration(state,available);if(text)add(text);}
 }
 const ex=ROUTINES[level][i]!;
 for(let n=1;n<=ex.reps;n++){const cue=ex.cue?ex.cue(n):counted(n);if(cue)add(cue);}
}
function scan(dir:string){for(const entry of fs.readdirSync(dir,{withFileTypes:true})) {
 const file=path.join(dir,entry.name);
 if(file==='apps/mobile/src/features/actividades/letras')continue; // Letras declara cada texto hablado en textosFijosLetras.
 if(entry.isDirectory()){scan(file);continue;}if(!/\.tsx?$/.test(file))continue;
 const source=ts.createSourceFile(file,fs.readFileSync(file,'utf8'),ts.ScriptTarget.Latest,true);
 function visit(node:ts.Node){
  if(ts.isStringLiteral(node)||ts.isNoSubstitutionTemplateLiteral(node)){
   const value=node.text;
   if(value.length>=25 && value.length<=1000 && value.split(/\s+/).length>=4 && /[.!?…]$/.test(value) && !/^(?:\.?\.?\/|@)/.test(value) && /[a-záéíóúñ]/i.test(value) && !/https?:|\n|\bimport\b|\bclass\b|\{/.test(value))add(value);
  }ts.forEachChild(node,visit);
 }visit(source);
}}
scan('apps/mobile/src/features/actividades');
PASSPORTS.forEach(p=>add(wheelQuestion(p)));
Object.values(WALK_CUES).forEach(add);
Object.values(ACCOUNT_EXPLANATIONS).forEach(add);
textosFijosLetras().forEach(add);
ACTIVITIES.forEach(a=>add(a.intro));
ISLANDS.forEach(i=>add(i.description));
const cheers=['¡Bien! Sigamos.','Gracias. Otra más.','Vamos muy bien.','Tómate tu tiempo.','¡Ya casi!'];
QUESTIONS.forEach((q,i)=>add(`${i===0?`Quiero conocerte un poco: ${QUESTIONS.length} preguntas cortas. No hay respuestas buenas ni malas.`:cheers[i%cheers.length]} ${q.text}`));
['¡Gracias! Ahora cuéntame de ti. ¿Qué te gusta hacer?','¿Qué música te gusta?','¿Qué te gustaría lograr?'].forEach(add);
for(const a of ACTIVITIES) for(const i of ISLANDS.filter(i=>i.id===a.island)) {add(`${a.title}: ${a.short}`);add(`Bienvenido a ${i.name}. ${a.title}: ${a.short}`);}
for(const t of ['Esta isla aún duerme. Se despierta cuando avances en las otras.','Tu casa, tus vecinos y la plaza. Desde aquí viajas a cada isla.','Hola. Así va a sonar mi voz cuando estemos juntos.','Listo. Ya puedo hablar contigo.','Listo. Cuando me necesites, llámame.'])add(t);
fs.mkdirSync('.dev-logs/local-speech', {recursive:true});
fs.writeFileSync('.dev-logs/local-speech/catalog.json',JSON.stringify({version:SPEECH_RENDER_VERSION,clips:[...lines].sort().map(text=>({text,renderText:expressiveSpeech(text)}))},null,2));
process.stdout.write(JSON.stringify({clips:lines.size,voices:2,maxCalls:lines.size*2}));
