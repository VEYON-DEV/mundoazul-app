import { z } from 'zod';
import { LETTERS_ACTIVITY_GUIDANCE } from '../../juego/letters-guidance.js';
import { ACTIVITY_IDS,activityById,NOTEBOOK_PAGES,personalFactValueSchema,type ActivityId,type PersonalFactValue } from '@mundoazul/shared';
import { MAX_MISSION_CREDITS } from '../../juego/avatar-missions.js';
import { NOTICE_OPEN,type NoticeOpen } from '../../avisos/avatar-notices.js';
import type { ExecutableTool } from './agent.js';
import type { ToolContext } from './tools.js';
import { toolContract } from './tool-contract.js';

/** Typed, bounded domain tools on the canonical loop. No second conversation or model. */
export function personalTools(context:ToolContext):ExecutableTool[]{
  const domain=context.personal;if(!domain)return [];
  const result:ExecutableTool[]=[];
  const add=(name:string,description:string,schema:z.ZodType,execute:ExecutableTool['execute'],completes=false,afterComplete?:ExecutableTool['afterComplete'])=>{
    if(context.runtime.configuration.tools.some(t=>t.name===name&&!t.enabled))return;
    result.push(toolContract(name,description,schema,{execute,completes,afterComplete}));
  };
  const alias=z.string().regex(/^[a-z]+-[1-9][0-9]{0,8}$/).describe('Copia el alias de consultar_cuaderno o del resultado de creación, por ejemplo objetivo-2, alergia-3 o nota-1. No lo inventes.');
  const goalAlias=z.string().regex(/^objetivo-[1-9][0-9]{0,8}$/).describe('Alias del objetivo devuelto al crearlo o consultar goals, por ejemplo objetivo-2. Copia el alias de ese objetivo concreto.');
  add('consultar_cuaderno','Consulta datos vigentes de esta cuenta por apartado y, opcionalmente, alias. Son declaraciones, no diagnósticos. No supongas que la app abrió una página. Para notas sin alias solo muestra títulos.',
    z.object({section:z.enum(['today','facts','goals','plans','notes','assessments']).describe('today: plan de hoy; facts: ficha vigente; goals: objetivos y pasos; plans: versiones del plan; notes: notas; assessments: cuestionarios históricos.'),alias:alias.optional()}).strict(),
    call=>domain.read(context.identity,context.turn,String(call.input.section),call.input.alias as string|undefined));
  add('anotar_dato','Anota en su ficha un dato que la persona dijo de sí misma y devuelve su alias. Úsala sin volver a preguntar cuando te pide anotarlo («anota que soy alérgico a la penicilina») o acepta tu oferta, y cuando cuenta una preferencia de las que tiene la ficha: cómo prefiere moverse, minutos que tiene, actividades de la app que le gustan o cómo prefiere conversar. Alergias, condiciones y medicinas solo si pide anotarlas o acepta tu oferta. Otros gustos (música, comidas, su equipo, pasatiempos) van con anotar_nota. No anotes lo que deduzcas de fotos, pantallas u otras personas. Nunca guardes que alguien no sabe leer. Si ya está anotado te lo dice; para corregir o borrar, la persona usa su ficha.',
    z.object({fact:personalFactValueSchema.describe('El dato tal como lo dijo la persona. Ejemplo: {kind:"allergy",value:{name:"Penicilina"}}. No inventes dosis ni datos que no dijo.')}).strict(),call=>domain.addFact(context.identity,context.turn,call.id,call.input.fact as PersonalFactValue),true);
  add('guardar_nombre','Guarda cómo quiere que la llames y devuelve la confirmación. Úsala cuando te dice cómo quiere que la llames, por ejemplo «llámame Beto» o «Rosa María» al responder tu pregunta. No uses nombres de otras personas.',
    z.object({name:z.string().trim().min(1).max(40).describe('Solo el nombre, tal como lo dijo, por ejemplo Beto o Rosa María.')}).strict(),
    call=>/^\p{L}[\p{L}' .-]*$/u.test(String(call.input.name))?domain.saveName(context.identity,context.turn,String(call.input.name))
      :Promise.resolve('No lo guardé: envía solo el nombre, con letras, por ejemplo Rosa María.'),true);
  add('crear_objetivo','Crea un objetivo en borrador y devuelve su alias. Úsala cuando la persona quiere lograr algo y le parece bien guardarlo como objetivo. No lo activa ni inventa criterios clínicos. Si aún no acordaron pasos, usa el propio título como único paso provisional.',
    z.object({title:z.string().trim().min(1).max(160).describe('Lo que la persona quiere lograr, por ejemplo Aprender a escribir mensajes.'),steps:z.array(z.string().trim().min(1).max(160)).min(1).max(12).describe('Pasos acordados; si no los dio, repite el título como único paso provisional. No inventes tareas externas.')}).strict(),
    call=>domain.change(context.identity,context.turn,call.id,{kind:'goal',title:String(call.input.title),steps:call.input.steps as string[]}),true);
  add('activar_objetivo','Activa un objetivo en borrador y devuelve la confirmación. Úsala cuando la persona acepta empezar ese objetivo.',
    z.object({alias:goalAlias}).strict(),call=>domain.change(context.identity,context.turn,call.id,{kind:'activate_goal',alias:String(call.input.alias)}),true);
  add('proponer_plan','Prepara un plan en borrador con actividades del catálogo, a partir de la ficha y los objetivos activos, y devuelve su alias (plan-N). Úsala cuando la persona pide o acepta un plan. No es una prescripción y no lo activa.',
    z.object({days:z.number().int().min(1).max(7).describe('Cantidad de días solicitada, de 1 a 7. Si no precisó, propone un día.')}).strict(),call=>domain.change(context.identity,context.turn,call.id,{kind:'plan',days:Number(call.input.days)}),true);
  add('activar_plan','Activa la versión de plan que la persona eligió y devuelve la confirmación. Consulta antes los planes; no actives una versión que necesita actualización.',
    z.object({alias:z.string().regex(/^plan-[1-9][0-9]{0,8}$/).describe('Alias de la versión elegida, devuelto al proponer o consultar planes, por ejemplo plan-2.')}).strict(),call=>domain.change(context.identity,context.turn,call.id,{kind:'activate_plan',alias:String(call.input.alias)}),true);
  add('anotar_nota','Guarda una nota en su cuaderno y devuelve su alias. Úsala sin pedir confirmación cuando la persona quiere anotar algo («anota que el jueves viene mi nieta») y cuando te cuenta un gusto o pasatiempo, aunque no pida anotarlo («me gusta la marinera», «de joven bailaba huayno»); si después suma otro gusto, guárdalo en ese mismo turno con una nota nueva; si cuenta varios a la vez, van todos en una sola nota. No repitas uno que ya guardaste. Dolores, enfermedades o medicinas solo si pide anotarlos. Conserva sus palabras; puedes ordenarlas, sin añadir lo que no dijo. Nunca guardes que alguien no sabe leer.',
    z.object({body:z.string().trim().min(1).max(2000).describe('Texto de la nota con las palabras de la persona, por ejemplo El jueves viene mi nieta, o Me gusta la marinera.')}).strict(),call=>domain.change(context.identity,context.turn,call.id,{kind:'note',body:String(call.input.body)}),true);
  add('registrar_avance','Anota que la persona avanzó o terminó un paso de su objetivo y devuelve la confirmación. Úsala cuando te lo cuenta. Queda como autoinforme: no concede Energía Azul ni premios. Ver una pantalla o recibir una guía no es un avance.',
    z.object({goal:goalAlias,step:z.number().int().min(1).max(12).describe('Número de paso mostrado al consultar el objetivo, empezando en 1.'),outcome:z.enum(['progress','completed']).describe('progress: dijo que avanzó; completed: dijo que terminó ese paso concreto.')}).strict(),
    call=>domain.change(context.identity,context.turn,call.id,{kind:'progress',goal:String(call.input.goal),step:Number(call.input.step),outcome:call.input.outcome as 'progress'|'completed'}),true);
  const offered=ACTIVITY_IDS.filter(id=>id!=='terapia'||context.therapy===true);
  add('crear_mision',`Crea una misión con actividades de la app y el premio de Energía Azul que tú elijas, sin tope, y devuelve su alias (mision-N). Propónla tú cuando la conversación dé pie: algo que quiere lograr, una actividad que disfruta o algo que quiere hacer más. Hazlo ligero, en una frase con lo esencial («¿Te pongo una misión? Caminar 3 días esta semana, por 300 de Energía Azul») y créala apenas diga que sí; si ella te la pide con lo esencial, créala sin volver a preguntar. No la ofrezcas en cada turno, si acaba de decir que no o si ya tiene varias activas (las ves en el contexto del turno). Se cumple sola al completar esas actividades en la app antes del plazo y la Energía Azul se acredita una vez. Aparece en Mis logros, pestaña Misiones. No la des por cumplida por lo que te cuenten. ${LETTERS_ACTIVITY_GUIDANCE}`,
    z.object({title:z.string().trim().min(1).max(60).describe('Nombre corto que dirás, por ejemplo Caminar 3 días.'),
      activities:z.array(z.enum(offered as [ActivityId,...ActivityId[]])).min(1).max(8).describe('Actividades que cuentan: '+offered.map(id=>`${id}: ${activityById(id)!.title}`).join('; ')),
      count:z.enum(['dias','veces']).describe('dias: días distintos con al menos una; veces: cantidad total.'),
      target:z.number().int().min(1).max(60).describe('Cuántos días o veces, por ejemplo 3.'),
      days:z.number().int().min(1).max(60).describe('Plazo en días contando hoy: 1 es solo hoy, 7 es una semana.'),
      reward:z.number().int().min(1).max(MAX_MISSION_CREDITS).describe('Energía Azul que da al cumplirse, la que tú decidas, por ejemplo 300.')}).strict(),
    call=>domain.createMission(context.identity,context.turn,call.id,{title:String(call.input.title),activities:call.input.activities as ActivityId[],
      count:call.input.count as 'dias'|'veces',target:Number(call.input.target),days:Number(call.input.days),credits:Number(call.input.reward)}),true);
  add('crear_mision_charla',`Crea una misión que se cumple conversando contigo, con el premio de Energía Azul que tú elijas, y devuelve su alias (mision-N). Úsala para retos a su medida, sacados de lo que te cuenta, que no son actividades de la app: contarte una receta familiar, recordar una canción de su juventud, practicar cómo pedir una cita, decirte tres cosas buenas del día. Propónla tú cuando la conversación dé pie, en una frase («¿Te pongo una misión? Me cuentas la receta de tu mamá esta semana y ganas 200 de Energía Azul») y créala apenas diga que sí; si ella te la pide, créala sin volver a preguntar. No la ofrezcas en cada turno, si acaba de decir que no o si ya tiene varias activas. Tú decides cuándo se cumplió y la marcas con cumplir_mision. Aparece en Mis logros, pestaña Misiones.`,
    z.object({title:z.string().trim().min(1).max(60).describe('Nombre corto que dirás, por ejemplo La receta de la abuela.'),
      task:z.string().trim().min(1).max(200).describe('Qué hará la persona en la charla, en una frase, por ejemplo Contarme paso a paso la receta del ají de gallina de tu mamá.'),
      days:z.number().int().min(1).max(60).describe('Plazo en días contando hoy: 1 es solo hoy, 7 es una semana.'),
      reward:z.number().int().min(1).max(MAX_MISSION_CREDITS).describe('Energía Azul que da al cumplirse, la que tú decidas, por ejemplo 300.')}).strict(),
    call=>domain.createTalkMission(context.identity,context.turn,call.id,{title:String(call.input.title),task:String(call.input.task),days:Number(call.input.days),credits:Number(call.input.reward)}),true);
  add('cumplir_mision','Da por cumplida una misión de charla en cuanto tú juzgas que la persona ya la hizo en la conversación, y devuelve cuánta Energía Azul se acreditó (una sola vez). Celébralo en una frase. Las misiones de actividades se cumplen solas con la app; esta herramienta no las cumple.',
    z.object({alias:z.string().regex(/^mision-[1-9][0-9]{0,8}$/).describe('Alias de la misión de charla en el contexto del turno, por ejemplo mision-3.')}).strict(),
    call=>domain.completeTalkMission(context.identity,String(call.input.alias)),true);
  add('cancelar_mision','Cancela una misión activa cuando la persona lo pide y devuelve la confirmación. Ya no dará Energía Azul.',
    z.object({alias:z.string().regex(/^mision-[1-9][0-9]{0,8}$/).describe('Alias de la misión en el contexto del turno, por ejemplo mision-2.')}).strict(),
    call=>domain.cancelMission(context.identity,String(call.input.alias)),true);
  if(domain.notices){
    add('programar_aviso',`Programa avisos que llegan al celular de la persona a la hora acordada, aunque la app esté cerrada, una vez o cada día, y devuelve sus alias (aviso-N). Úsala de una vez, sin preguntar si quiere que le avises, cuando te pide que le recuerdes algo o cuando te cuenta una medicina con sus horas, o una cita o fecha con su hora; luego dile en una frase cuándo le avisarás. No lo repitas si el contexto del turno ya muestra un aviso igual (la agenda de la app programa los suyos). Con lo que ya te dijo basta: no pidas el nombre de una medicina ni otros datos para el texto, y pregunta solo la hora si falta, una vez; si además pidió anotarlo, anótalo antes con anotar_nota. Para una cita, un aviso un rato antes suele bastar. El texto se lee en la pantalla del celular y pasa por el servicio de avisos de Google: escríbelo corto y cálido, sin diagnósticos ni nombres de medicinas: deja fuera enfermedades, condiciones y nombres de medicinas aunque la persona los haya dicho («Hora de tu medicina de las 8 💊», «Hora de tu pastilla de la noche 💊»). Las horas son de Lima. El contexto del turno dice si su celular ya recibe avisos.`,
      z.object({text:z.string().trim().min(1).max(160).describe('Lo que dirá el aviso en la pantalla del celular, por ejemplo «¡Hora de tu caminata! Tu misión de la semana te espera 🚶». Si son varias horas, que sirva para todas: «Hora de tu medicina 💊». Pasa por el servicio de avisos de Google: sin enfermedades, condiciones ni nombres de medicinas, aunque la persona los haya dicho.'),
        date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe('Día en Lima, AAAA-MM-DD, por ejemplo 2026-11-14. Si es cada día, el primero.'),
        times:z.array(z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)).min(1).max(6).describe('Horas en Lima, HH:MM de 24 horas; un aviso por hora. Por ejemplo ["20:00"], o ["08:00","20:00"] para una medicina de las 8 de la mañana y de la noche.'),
        daily:z.boolean().describe('true si se repite cada día a esa hora; false si es una sola vez.'),
        open:z.enum(NOTICE_OPEN).describe('Qué abre al tocarlo: casa, hoy (cuaderno de hoy), objetivos, notas, misiones (Mis logros), mundos o medicinas.')}).strict(),
      call=>domain.createNotices(context.identity,context.turn,call.id,{text:String(call.input.text),date:String(call.input.date),
        daily:call.input.daily===true,open:call.input.open as NoticeOpen},call.input.times as string[]),true);
    add('cancelar_aviso','Cancela un aviso programado cuando la persona ya no lo quiere y devuelve la confirmación. Ya no llegará.',
      z.object({alias:z.string().regex(/^aviso-[1-9][0-9]{0,8}$/).describe('Alias del aviso en el contexto del turno, por ejemplo aviso-2.')}).strict(),
      call=>domain.cancelNotice(context.identity,String(call.input.alias)),true);
  }
  const pending=new Map<string,Awaited<ReturnType<typeof domain.target>>>();
  if(!context.guidanceOnly)add('abrir_cuaderno','Abre en la app una página de su cuaderno y puede resaltar un dato, objetivo o nota por su alias. Úsala en cuanto quiera ver, buscar o corregir algo suyo («¿dónde veo lo que me anotaste?», «muéstrame mis notas»), sin preguntar si quiere que la abras; para corregir o borrar, abre la entrada y deja que ella revise el cambio. Devuelve que pediste abrirla; si la app no puede mostrarla, te llega un aviso.',
    z.object({page:z.enum(NOTEBOOK_PAGES).describe('Página: today (hoy y planes), facts (ficha), goals (objetivos), notes (notas).'),alias:alias.optional(),step:z.number().int().min(1).max(12).describe('Solo para señalar un paso del objetivo indicado, con su número desde 1.').optional()}).strict(),async call=>{
      if(pending.size)return 'Ya hay una apertura de cuaderno solicitada en este turno.';
      const target=await domain.target(context.identity,context.turn,call.input.page as typeof NOTEBOOK_PAGES[number],call.input.alias as string|undefined,call.input.step as number|undefined);
      if(!target)return 'No encontré esa entrada en esa página. Consulta el cuaderno actual.';
      if(context.claimNavigation&&!context.claimNavigation())return 'Ya hay una apertura solicitada en este turno. No solicites otra.';
      pending.set(call.id,target);return 'Pedí a la app abrir esa página del cuaderno. Si no puede mostrarla, te llegará un aviso.';
    },false,async call=>{const target=pending.get(call.id);if(target)await context.emitAction(call.id,target);});
  return result;
}
