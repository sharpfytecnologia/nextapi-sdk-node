import { Resource } from './base.js';
import { asyncBatch, batch, novaIdempotencyKey, normalizeCnpj, query } from '../utils.js';
import type {
  CnpjConformidadeResponse,
  CnpjInscricaoEstadualResponse,
  CnpjItemResponse,
  CnpjRelacionamentoResponse,
  CnpjSimplesResponse,
  JobResponse,
} from '../models.js';
import type {
  ArquivoCsv,
  ConsultarCnpjParams,
  CriarLoteParams,
  CriarLoteTempoRealParams,
  ListarRelacionadosParams,
  RequestOptions,
} from '../types.js';

const LOTES = '/v1/cnpj/lotes';
const LOTES_TEMPO_REAL = '/v1/cnpj/lotes/tempo-real';

/** Consultas por CNPJ. Aceita o CNPJ com ou sem pontuação, numérico ou alfanumérico. */
export class CnpjResource extends Resource {
  /**
   * Dados cadastrais do estabelecimento. 1 crédito.
   * @example const empresa = await nextapi.cnpj.consultar('11.222.333/0001-81');
   */
  async consultar(cnpj: string, params: ConsultarCnpjParams = {}): Promise<CnpjItemResponse> {
    const { signal, toleranceDays } = params;
    return this.client.request({ method: 'GET', path: `/v1/cnpj/${normalizeCnpj(cnpj)}${query({ toleranceDays })}`, signal });
  }

  /** O mesmo que `consultar` com `toleranceDays: 0`: força a consulta em tempo real ao provedor (exige plano que permita). */
  async consultarAoVivo(cnpj: string, options: RequestOptions = {}): Promise<CnpjItemResponse> {
    return this.consultar(cnpj, { ...options, toleranceDays: 0 });
  }

  /** Situação no Simples Nacional e no MEI. */
  async obterSimples(cnpj: string, params: ConsultarCnpjParams = {}): Promise<CnpjSimplesResponse> {
    const { signal, toleranceDays } = params;
    return this.client.request({ method: 'GET', path: `/v1/cnpj/${normalizeCnpj(cnpj)}/simples${query({ toleranceDays })}`, signal });
  }

  /** Inscrições estaduais do estabelecimento, uma por UF. */
  async obterInscricoesEstaduais(cnpj: string, options: RequestOptions = {}): Promise<CnpjInscricaoEstadualResponse[]> {
    return this.client.request({ method: 'GET', path: `/v1/cnpj/${normalizeCnpj(cnpj)}/ie`, signal: options.signal });
  }

  /** Sanções (CEIS, CNEP, CEPIM) e dívida ativa da União. Planos pagos ou créditos avulsos. */
  async obterConformidade(cnpj: string, options: RequestOptions = {}): Promise<CnpjConformidadeResponse> {
    return this.client.request({ method: 'GET', path: `/v1/cnpj/${normalizeCnpj(cnpj)}/conformidade`, signal: options.signal });
  }

  /** Sócios e empresas ligadas pelos mesmos sócios (grupo econômico), paginado. */
  async obterRelacionamentos(cnpj: string, params: ListarRelacionadosParams = {}): Promise<CnpjRelacionamentoResponse> {
    const { signal, ...rest } = params;
    return this.client.request({ method: 'GET', path: `/v1/cnpj/${normalizeCnpj(cnpj)}/relacionamentos${query(rest)}`, signal });
  }

  /** Até 100 CNPJs numa chamada; 1 crédito por CNPJ encontrado. Não é repetida automaticamente em falha. */
  async consultarLote(cnpjs: readonly string[], options: RequestOptions = {}): Promise<CnpjItemResponse[]> {
    return this.client.request({ method: 'POST', path: '/v1/cnpj/batch', body: { cnpjs: batch(cnpjs) }, signal: options.signal });
  }

  /** Simples Nacional de até 100 CNPJs numa chamada. Não é repetida automaticamente em falha. */
  async obterSimplesLote(cnpjs: readonly string[], options: RequestOptions = {}): Promise<CnpjSimplesResponse[]> {
    return this.client.request({ method: 'POST', path: '/v1/cnpj/batch/simples', body: { cnpjs: batch(cnpjs) }, signal: options.signal });
  }

  /**
   * Lote assíncrono na base local: até 10.000 CNPJs, processados em segundo plano. Responde na hora com o job
   * (`estado: recebido`); acompanhe com `jobs.obter`/`jobs.aguardar` ou pelo webhook `job.*`. 1 crédito por CNPJ
   * encontrado. CNPJ inválido vira item `invalido`, sem derrubar o job. Só é repetido sozinho com Idempotency-Key.
   * @example const job = await nextapi.cnpj.criarLote(cnpjs, { referencia: 'pedido-42', gerarIdempotencyKey: true });
   */
  async criarLote(cnpjs: readonly string[], params: CriarLoteParams = {}): Promise<JobResponse> {
    return this.#criar(LOTES, { cnpjs: asyncBatch(cnpjs) }, params);
  }

  /**
   * Lote assíncrono em tempo real: cada CNPJ é a consulta em tempo real (até 500 por job), ao preço dela. Com
   * `toleranceDays`, dado local mais novo que isso sai da base, a 1 crédito.
   */
  async criarLoteTempoReal(cnpjs: readonly string[], params: CriarLoteTempoRealParams = {}): Promise<JobResponse> {
    return this.#criar(LOTES_TEMPO_REAL, { cnpjs: asyncBatch(cnpjs) }, params, params.toleranceDays);
  }

  /** Como `criarLote`, com os CNPJs num CSV de uma coluna (cabeçalho opcional, até 5 MB), enviado em multipart. */
  async criarLoteCsv(arquivo: ArquivoCsv, params: CriarLoteParams = {}): Promise<JobResponse> {
    return this.#criar(LOTES, csvBlob(arquivo), params);
  }

  /** Como `criarLoteTempoReal`, com os CNPJs num CSV de uma coluna, enviado em multipart. */
  async criarLoteTempoRealCsv(arquivo: ArquivoCsv, params: CriarLoteTempoRealParams = {}): Promise<JobResponse> {
    return this.#criar(LOTES_TEMPO_REAL, csvBlob(arquivo), params, params.toleranceDays);
  }

  #criar(path: string, input: { cnpjs: string[] } | Blob, params: CriarLoteParams, toleranceDays?: number): Promise<JobResponse> {
    const { signal, referencia, permitirParcial } = params;
    const key = params.idempotencyKey ?? (params.gerarIdempotencyKey ? novaIdempotencyKey() : undefined);
    const headers = key ? { 'Idempotency-Key': key } : undefined;
    if (input instanceof Blob) {
      const form = new FormData();
      form.append('arquivo', input, 'cnpjs.csv');
      if (referencia !== undefined) form.append('referencia', referencia);
      if (permitirParcial !== undefined) form.append('permitirParcial', String(permitirParcial));
      if (toleranceDays !== undefined) form.append('toleranceDays', String(toleranceDays));
      return this.client.request({ method: 'POST', path, form, headers, retry: key !== undefined, signal });
    }
    const body: Record<string, unknown> = { cnpjs: input.cnpjs };
    if (referencia !== undefined) body.referencia = referencia;
    if (permitirParcial !== undefined) body.permitirParcial = permitirParcial;
    if (toleranceDays !== undefined) body.toleranceDays = toleranceDays;
    return this.client.request({ method: 'POST', path, body, headers, retry: key !== undefined, signal });
  }
}

function csvBlob(arquivo: ArquivoCsv): Blob {
  if (arquivo instanceof Blob) return arquivo;
  return new Blob([arquivo as BlobPart], { type: 'text/csv' });
}
