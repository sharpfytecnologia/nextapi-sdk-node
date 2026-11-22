import { Resource } from './base.js';
import { batch, normalizeCnpj, query } from '../utils.js';
import type {
  MonitoramentoEventosResponse,
  MonitoramentoInscricaoResponse,
  MonitoramentoItemResponse,
  Page,
} from '../models.js';
import type {
  IncluirMonitoramentoParams,
  ListarEventosMonitoramentoParams,
  ListarMonitoramentosParams,
  RequestOptions,
} from '../types.js';

/**
 * Monitoramento de empresas: a carteira de CNPJs acompanhados e os eventos de mudança deles.
 * Cada CNPJ custa créditos por mês, debitados na inclusão; a chave de teste (`nxa_test_`) não debita.
 */
export class MonitoramentosResource extends Resource {
  /**
   * Inclui até 100 CNPJs na carteira. O resultado vem CNPJ a CNPJ (inscritos, atualizados, inválidos, não encontrados).
   * Sem saldo para todos, lança `NextApiInsufficientCreditsError` e não inclui nenhum. Nunca é repetida sozinha.
   */
  async incluir(cnpjs: readonly string[], params: IncluirMonitoramentoParams = {}): Promise<MonitoramentoInscricaoResponse> {
    const { signal, eventos, cadencia, canais } = params;
    const body: Record<string, unknown> = { cnpjs: batch(cnpjs) };
    if (eventos !== undefined) body.eventos = eventos;
    if (cadencia !== undefined) body.cadencia = cadencia;
    if (canais !== undefined) body.canais = canais;
    return this.client.request({ method: 'POST', path: '/v1/monitoramentos', body, signal });
  }

  /** CNPJs ativos na carteira, em ordem de CNPJ, paginados. */
  async listar(params: ListarMonitoramentosParams = {}): Promise<Page<MonitoramentoItemResponse>> {
    const { signal, ...rest } = params;
    return this.client.request({ method: 'GET', path: `/v1/monitoramentos${query(rest)}`, signal });
  }

  /** Tira o CNPJ da carteira. Os eventos já observados continuam no polling. */
  async remover(cnpj: string, options: RequestOptions = {}): Promise<void> {
    await this.client.request({ method: 'DELETE', path: `/v1/monitoramentos/${normalizeCnpj(cnpj)}`, signal: options.signal });
  }

  /** Eventos da carteira, em ordem. Entrega pelo menos uma vez: deduplique pelo `id`. */
  async listarEventos(params: ListarEventosMonitoramentoParams = {}): Promise<MonitoramentoEventosResponse> {
    const { signal, ...rest } = params;
    return this.client.request({ method: 'GET', path: `/v1/monitoramentos/eventos${query(rest)}`, signal });
  }
}
