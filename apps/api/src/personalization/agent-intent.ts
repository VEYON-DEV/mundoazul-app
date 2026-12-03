import type { PersonalFactValue } from '@mundoazul/shared';

/*
 * Qué guardar y cuándo lo decide el personaje con la conversación; aquí no hay reglas de frase.
 * Solo se compara un dato nuevo con los ya anotados para no duplicarlo.
 */
export const normalizePersonalText=(text:string)=>text.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu,' ').replace(/\s+/g,' ').trim();

export function sameDeclaredFact(a:PersonalFactValue,b:PersonalFactValue){
  if(a.kind!==b.kind)return false;
  const name=(value:PersonalFactValue['value'])=>typeof value==='object'&&!Array.isArray(value)&&value!==null&&'name' in value
    ?normalizePersonalText(value.name):null;
  const first=name(a.value),second=name(b.value);
  return first!==null&&second!==null?first===second:JSON.stringify(a.value)===JSON.stringify(b.value);
}
