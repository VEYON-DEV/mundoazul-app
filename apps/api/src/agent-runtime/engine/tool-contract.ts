import { z } from 'zod';
import type { ExecutableTool } from './agent.js';
import { StepFailure } from './model.js';

type Options = Pick<ExecutableTool,'execute'> & Partial<Pick<ExecutableTool,'completes'|'afterComplete'>> & {maxInputBytes?:number};

/** The loop journals a bounded call first; field errors are ordinary tool results, with no effects. */
export function toolContract(name:string,description:string,schema:z.ZodType,options:Options):ExecutableTool {
  const parameters=z.toJSONSchema(schema) as Record<string,unknown>;
  const maxInputBytes=options.maxInputBytes??4096;
  return {
    declaration:{name,description,parameters,bytes:Buffer.byteLength(JSON.stringify({name,description,parameters})),maxInputBytes},
    completes:options.completes??false,deadlineMs:3000,
    parse(input) {
      if(!input||typeof input!=='object'||Array.isArray(input)||Buffer.byteLength(JSON.stringify(input))>maxInputBytes)throw new StepFailure('invalid_response');
      return input as Record<string,unknown>;
    },
    async execute(call,signal) {
      const parsed=schema.safeParse(call.input);
      if(!parsed.success) {
        const fields=[...new Set(parsed.error.issues.flatMap(issue=>issue.code==='unrecognized_keys'
          ?issue.keys.map(key=>/^[a-z][a-z0-9_]{0,39}$/i.test(key)?key:'claves sobrantes'):[issue.path.join('.')||'argumentos']))].slice(0,6);
        return `No ejecuté ${name}: revisa ${fields.join(', ')}. Elimina las claves no descritas y usa el formato de cada argumento; copia los alias devueltos al consultar y los nombres del catálogo. Puedes corregir la llamada.`;
      }
      return options.execute({...call,input:parsed.data as Record<string,unknown>},signal);
    },
    ...(options.afterComplete?{afterComplete:async call=>{
      const parsed=schema.safeParse(call.input);
      if(parsed.success)await options.afterComplete!({...call,input:parsed.data as Record<string,unknown>});
    }}:{}),
  };
}
