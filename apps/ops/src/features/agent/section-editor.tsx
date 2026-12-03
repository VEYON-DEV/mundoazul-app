import { useId, useState, type ReactNode } from 'react';
import type { AgentConfiguration, AgentRuntimeResponse } from '@mundoazul/shared';
import { ApiError } from '../../api/http';
import { opsApi } from '../../api/ops';
import { closeDialog } from '../../app/router';
import { useSession } from '../../app/session';
import { shortDigest } from '../../lib/format';
import { REASON_MAX, reasonError } from '../../lib/reason';
import { useDirtyGuard } from '../../ui/Dialog';
import { JsonView } from '../../ui/JsonView';
import { Notice } from '../../ui/States';
import { Tag } from '../../ui/Status';
import { applySection, readSection, sameValue, validate, type Issue, type Section } from './config-draft';

export const APPLIES_NOTE = 'Se aplica desde el siguiente turno; el turno en curso mantiene su configuración.';

type Phase = 'edit' | 'saving' | 'conflict' | 'saved';

export interface SectionEditor<T> {
  draft: T;
  setDraft: (update: (previous: T) => T) => void;
  readOnly: boolean;
  /** Configuración sobre la que se edita (la última leída al abrir o al volver a aplicar). */
  base: AgentRuntimeResponse;
  hideFields: boolean;
  panel: ReactNode;
  footer: ReactNode;
}

const clone = <T,>(value: T): T => structuredClone(value);

/**
 * Edita una sección y guarda el documento completo con `expected_digest`. Un 409 nunca sobrescribe:
 * muestra la revisión ajena y pide volver a aplicar o descartar de forma consciente.
 */
export function useSectionEditor<T>(section: Section, initial: AgentRuntimeResponse, options: {
  onSaved: () => void; prepare?: (draft: T, reason: string, base: AgentConfiguration) => unknown;
}): SectionEditor<T> {
  const session = useSession();
  const readOnly = !session.canEdit;
  const [base, setBase] = useState(initial);
  const [draft, setDraftState] = useState<T>(() => clone(readSection(initial.configuration, section) as T));
  const [reason, setReason] = useState('');
  const [phase, setPhase] = useState<Phase>('edit');
  const [issues, setIssues] = useState<Issue[]>([]);
  const [failure, setFailure] = useState<string | null>(null);
  const [conflict, setConflict] = useState<{ revision: number; latest?: AgentRuntimeResponse; error?: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [savedRevision, setSavedRevision] = useState<number | null>(null);
  const reasonId = useId();

  const dirty = !readOnly && !sameValue(draft, readSection(base.configuration, section));
  useDirtyGuard(dirty && phase !== 'saved');
  const setDraft = (update: (previous: T) => T) => { setDraftState(update); setIssues([]); setFailure(null); };

  const save = async () => {
    const reasonProblem = reasonError(reason);
    const next = applySection(base.configuration, section, options.prepare ? options.prepare(draft, reason.trim(), base.configuration) : draft);
    const problems = validate(next);
    setIssues(problems);
    setFailure(reasonProblem);
    if (reasonProblem || problems.length) return;
    setPhase('saving');
    try {
      const saved = await opsApi.saveConfiguration({ configuration: next, expected_digest: base.digest, reason: reason.trim() });
      setSavedRevision(saved.revision);
      setPhase('saved');
      options.onSaved();
    } catch (error) {
      if (error instanceof ApiError && error.kind === 'conflict') {
        setPhase('conflict');
        setConflict({ revision: error.current?.revision ?? base.revision + 1 });
        // La página, el historial y el chip de revisión también pasan a la rev. vigente; el borrador sigue aquí.
        opsApi.configuration().then(latest => { setConflict({ revision: latest.revision, latest }); options.onSaved(); },
          (reload: unknown) => setConflict(current => current && { ...current, error: reload instanceof ApiError ? reload.message : 'No se pudo recargar.' }));
        return;
      }
      setFailure(error instanceof ApiError ? error.message : 'No se pudo guardar.');
      setPhase('edit');
    }
  };

  const reapply = (latest: AgentRuntimeResponse) => {
    setBase(latest);
    setPhase('edit');
    setNotice(`Tu cambio ahora parte de la rev. ${latest.revision}. Revísalo y vuelve a guardar.`);
  };
  const discardMine = (latest: AgentRuntimeResponse) => {
    setBase(latest);
    setDraftState(clone(readSection(latest.configuration, section) as T));
    setPhase('edit');
    setNotice(`Se descartó tu cambio. Ves la rev. ${latest.revision}.`);
  };

  const panel = (
    <>
      {readOnly && <Notice tone="neutral" icon="lectura" title="Solo lectura">Tu rol puede ver esta configuración, pero no cambiarla.</Notice>}
      {notice && phase === 'edit' && <Notice tone="info" title={notice} />}
      {issues.length > 0 && (
        <Notice tone="error" title="Revisa estos campos antes de guardar">
          <ul className="issue-list">{issues.map(issue => <li key={issue.path + issue.message}><code>{issue.path || 'documento'}</code> {issue.message}</li>)}</ul>
        </Notice>
      )}
      {failure && phase === 'edit' && <Notice tone="error" title={failure} />}
      {phase === 'saved' && <Notice tone="info" icon="completado" title={`Guardado como rev. ${savedRevision}`}>{APPLIES_NOTE}</Notice>}
      {phase === 'conflict' && conflict && (
        <div className="stack">
          <Notice tone="warn" title={`Otra persona guardó la rev. ${conflict.revision}`}>
            Tu cambio no se guardó. Compara su versión de esta sección con la tuya y decide.
          </Notice>
          {conflict.error && <Notice tone="error" title="No se pudo recargar">{conflict.error}</Notice>}
          {conflict.latest && (
            <div className="compare">
              <JsonView label={`Rev. ${conflict.latest.revision} (vigente)`} value={readSection(conflict.latest.configuration, section)} />
              <JsonView label="Tu cambio" value={draft} />
            </div>
          )}
        </div>
      )}
    </>
  );

  const footer = readOnly ? <p className="foot-note"><Tag icon="lectura">Lectura</Tag> Base: rev. {base.revision} · <code>{shortDigest(base.digest)}</code></p>
    : phase === 'saved' ? <button type="button" className="btn btn-primary" onClick={closeDialog}>Listo</button>
      : phase === 'conflict' ? (
        <>
          <button type="button" className="btn btn-quiet" disabled={!conflict?.latest} onClick={() => conflict?.latest && discardMine(conflict.latest)}>Descartar mi cambio</button>
          <button type="button" className="btn btn-primary" disabled={!conflict?.latest} onClick={() => conflict?.latest && reapply(conflict.latest)}>
            Volver a aplicar sobre rev. {conflict?.revision}
          </button>
        </>
      ) : (
        <div className="save-bar">
          <label className="field reason-field" htmlFor={reasonId}>
            <span className="field-label">Motivo del cambio <span className="muted small">({reason.trim().length}/{REASON_MAX})</span></span>
            <input id={reasonId} type="text" value={reason} maxLength={REASON_MAX + 20} required disabled={!dirty && !reason}
              placeholder={dirty ? 'Ej.: bajar el costo del curador' : 'Cambia algo para poder guardar'}
              onChange={event => { setReason(event.target.value); setFailure(null); }} />
          </label>
          <p className="foot-note">{APPLIES_NOTE} Base: rev. {base.revision}.</p>
          <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={!dirty || phase === 'saving'}>
            {phase === 'saving' ? 'Guardando…' : 'Guardar'}
          </button>
        </div>
      );

  return { draft, setDraft, readOnly, base, hideFields: phase === 'conflict' || phase === 'saved', panel, footer };
}
