import type { AgentModel, AgentRuntimeResponse } from '@mundoazul/shared';
import { formatDateTime, formatInteger } from '../../lib/format';
import { credentialStatus } from '../../lib/status';
import { Notice } from '../../ui/States';
import { KeyValue, StatusChip, Unknown } from '../../ui/Status';

const UNIT: Record<string, string> = {
  inputTokens: 'tokens de entrada', outputTokens: 'tokens de salida', cachedInputTokens: 'tokens en caché',
  reasoningTokens: 'tokens de razonamiento', audioSeconds: 'segundos de audio', characters: 'caracteres', utf8Bytes: 'bytes UTF-8', requests: 'solicitudes',
};

/** Hechos de un modelo del catálogo: proveedor, credencial, precio y ciclo de vida. */
export function ModelFacts({ model, config, full = false }: { model: AgentModel; config: AgentRuntimeResponse; full?: boolean }) {
  const provider = config.configuration.providers.find(item => item.id === model.provider_id);
  const credential = provider && config.credentials.find(item => item.ref === provider.credential_ref);
  const replacement = model.lifecycle?.replacement_model_id
    ? config.configuration.models.find(item => item.id === model.lifecycle!.replacement_model_id)?.label ?? model.lifecycle.replacement_model_id : null;
  const caps = model.capabilities;
  return (
    <div className="field-wide stack">
      {model.lifecycle && (
        <Notice tone="warn" title={model.lifecycle.state === 'retired' ? 'Modelo retirado' : 'Modelo obsoleto'}>
          {model.lifecycle.reason}{replacement ? ` Reemplazo sugerido: ${replacement}.` : ''} Desde {formatDateTime(model.lifecycle.changed_at)}.
        </Notice>
      )}
      {model.pricing === null && <Notice tone="neutral" title="Sin precio: sus costos quedarán como desconocidos" />}
      {provider && !provider.enabled && <Notice tone="warn" title={`El proveedor ${provider.label} está desactivado`} />}
      <KeyValue columns={full ? 3 : 2} items={[
        { label: 'Proveedor', value: provider ? `${provider.label} · ${provider.adapter}` : <Unknown>{model.provider_id} (no existe)</Unknown> },
        { label: 'Id remoto', value: <code>{model.remote_id}</code> },
        { label: 'Credencial', value: provider ? (
          <span className="inline-gap"><code>{provider.credential_ref}</code>
            <StatusChip compact status={credentialStatus(credential?.available)} /></span>
        ) : <Unknown /> },
        { label: 'Precio', value: model.pricing ? `${model.pricing.components.length} componentes · revisado ${formatDateTime(model.pricing.checked_at)}` : <Unknown>Sin precio</Unknown> },
        ...(full ? [
          { label: 'Roles', value: model.roles.join(', ') },
          { label: 'Salida máx.', value: formatInteger(caps.max_output_tokens) },
          { label: 'Contexto', value: formatInteger(caps.context_tokens) },
          { label: 'Razonamiento', value: caps.reasoning_efforts.length ? caps.reasoning_efforts.join(', ') : 'No configurable' },
          { label: 'Capacidades', value: [caps.images && 'imágenes', caps.streaming && 'streaming', caps.tools && 'herramientas',
            caps.structured_output && 'salida estructurada', caps.temperature && 'temperatura'].filter(Boolean).join(', ') || 'Ninguna marcada' },
        ] : []),
      ]} />
      {full && model.pricing && (
        <div className="table-wrap">
          <table className="table">
            <caption className="sr-only">Precio por componente</caption>
            <thead><tr><th scope="col">Unidad</th><th scope="col">Precio (USD)</th><th scope="col">Por</th><th scope="col">Mínimo</th></tr></thead>
            <tbody>
              {model.pricing.components.map(component => (
                <tr key={component.unit}>
                  <th scope="row">{UNIT[component.unit] ?? component.unit}</th>
                  <td data-label="Precio">{component.price}</td>
                  <td data-label="Por">{formatInteger(component.per)}</td>
                  <td data-label="Mínimo">{component.minimum}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="muted small">Fuente: <a href={model.pricing.source_url} target="_blank" rel="noopener noreferrer">{new URL(model.pricing.source_url).host}</a></p>
        </div>
      )}
    </div>
  );
}
