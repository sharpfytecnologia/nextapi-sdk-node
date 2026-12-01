import { Resource } from './base.js';
import { jobId, query } from '../utils.js';
import { NextApiTimeoutError } from '../errors.js';
import type { JobItemResponse, JobItensResponse, JobListResponse, JobResponse } from '../models.js';
import type {
  AguardarJobParams,
  BaixarResultadoParams,
  IterarItensJobParams,
  ListarItensJobParams,
  ListarJobsParams,
  RequestOptions,
} from '../types.js';

/** Estados em que o job não muda mais. `pausado_*` não é final: o job retoma sozinho. */
export const ESTADOS_FINAIS_JOB: readonly string[] = ['concluido', 'concluido_parcial', 'falhou', 'cancelado'];

/**
 * Acompanhamento dos lotes assíncronos (jobs), criados por `cnpj.criarLote` e `cnpj.criarLoteTempoReal`.
 * Consultar não consome créditos. O jeito recomendado de saber do fim é o webhook `job.*`; `aguardar` é o atalho
 * por polling.
 */
export class JobsResource extends Resource {
  /** Jobs do workspace no ambiente da chave, do mais recente para o mais antigo. */
  async listar(params: ListarJobsParams = {}): Promise<JobListResponse> {
    const { signal, ...rest } = params;
    return this.client.request({ method: 'GET', path: `/v1/jobs${query(rest)}`, signal });
  }

  /** Estado, contagens, custo estimado e realizado de um job. */
  async obter(id: string, options: RequestOptions = {}): Promise<JobResponse> {
    return this.client.request({ method: 'GET', path: `/v1/jobs/${jobId(id)}`, signal: options.signal });
  }

  /** Uma página de itens, em ordem de posição. Use `proximoCursor` em `cursor` enquanto `temMais`. */
  async listarItens(id: string, params: ListarItensJobParams = {}): Promise<JobItensResponse> {
    const { signal, ...rest } = params;
    return this.client.request({ method: 'GET', path: `/v1/jobs/${jobId(id)}/itens${query(rest)}`, signal });
  }

  /**
   * Todos os itens, página a página, seguindo o cursor.
   * @example for await (const item of nextapi.jobs.iterarItens(job.id, { situacao: 'ok' })) console.log(item.cnpj);
   */
  async *iterarItens(id: string, params: IterarItensJobParams = {}): AsyncGenerator<JobItemResponse, void, undefined> {
    const path = jobId(id);
    let cursor: string | undefined;
    do {
      const page = await this.listarItens(path, { ...params, cursor });
      for (const item of page.items ?? []) yield item;
      cursor = page.temMais && page.proximoCursor ? page.proximoCursor : undefined;
    } while (cursor);
  }

  /**
   * O resultado completo em streaming (`jsonl` ou `csv`), sem carregar tudo em memória.
   * @example
   * ```ts
   * import { createWriteStream } from 'node:fs';
   * import { Readable } from 'node:stream';
   * const stream = await nextapi.jobs.baixarResultado(job.id, { formato: 'csv' });
   * Readable.fromWeb(stream).pipe(createWriteStream('resultado.csv'));
   * ```
   */
  async baixarResultado(id: string, params: BaixarResultadoParams = {}): Promise<ReadableStream<Uint8Array>> {
    const { signal, formato } = params;
    return this.client.request({ method: 'GET', path: `/v1/jobs/${jobId(id)}/resultado${query({ formato })}`, signal, stream: true });
  }

  /** Cancela o que ainda não rodou; o que já foi processado continua cobrado e disponível. Não é repetido sozinho. */
  async cancelar(id: string, options: RequestOptions = {}): Promise<JobResponse> {
    return this.client.request({ method: 'POST', path: `/v1/jobs/${jobId(id)}/cancelamento`, signal: options.signal });
  }

  /**
   * Consulta o job até um estado final (concluido, concluido_parcial, falhou, cancelado), com espera crescente entre
   * as consultas, e devolve o job. Passou de `timeoutMs`: `NextApiTimeoutError` (o job continua rodando).
   * Para produção, prefira o webhook `job.*`.
   */
  async aguardar(id: string, params: AguardarJobParams = {}): Promise<JobResponse> {
    const path = jobId(id);
    const { signal, aoAtualizar } = params;
    const interval = Math.max(0, params.intervaloMs ?? 2_000);
    const maxInterval = Math.max(interval, params.intervaloMaximoMs ?? 30_000);
    const timeout = params.timeoutMs ?? 30 * 60_000;
    const deadline = Date.now() + timeout;
    let wait = interval;
    for (;;) {
      const job = await this.obter(path, { signal });
      aoAtualizar?.(job);
      if (job.estado && ESTADOS_FINAIS_JOB.includes(job.estado)) return job;
      const left = deadline - Date.now();
      if (left <= 0) {
        throw new NextApiTimeoutError({
          status: 0,
          message: `O job ${path} não terminou em ${timeout} ms (estado ${job.estado ?? 'desconhecido'}). Ele continua rodando na API.`,
          body: job,
        });
      }
      await delay(Math.min(wait, left), signal);
      wait = Math.min(maxInterval, Math.max(1, Math.ceil(wait * 1.5)));
    }
  }
}

function delay(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(signal.reason);
    }, { once: true });
  });
}
