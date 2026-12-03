interface InputEndPorts {
  silence():void;
  error(code:string):void;
}

/** An invitation can go unanswered. A manually requested capture keeps its retry feedback. */
export function finishVoiceInput(code:string|null,manual:boolean,ports:InputEndPorts){
  if(!code||code==='aborted')return;
  if(code==='no-speech'&&!manual)ports.silence();
  else ports.error(code);
}
