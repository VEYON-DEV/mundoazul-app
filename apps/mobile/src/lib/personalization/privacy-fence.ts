import type { JourneyChange } from '@mundoazul/shared';

const listeners=new Set<(userId:string)=>void>();
/** Retiring a personal value also retires transient voice/legacy history before network I/O. */
export function invalidatePersonalConversation(userId:string){for(const listener of listeners){try{listener(userId);}catch{/* Privacy cleanup cannot block the requested domain change. */}}}
export function onPersonalConversationInvalidated(listener:(userId:string)=>void){listeners.add(listener);return()=>{listeners.delete(listener);};}
export function retiresJourneyText(change:JourneyChange){return ['edit_goal','edit_milestone','retract_entry','delete_goal','delete_note'].includes(change.type)
  ||change.type==='save_note'&&Boolean(change.noteId);}
