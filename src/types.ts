export * from './models.js';

/** Opções do cliente. Todas são opcionais: a chave pode vir de `NEXTAPI_KEY`. */
export interface NextApiClientOptions {
  /** Chave de API (`nxa_live_…` em produção, `nxa_test_…` no sandbox). Padrão: `process.env.NEXTAPI_KEY`. */
  apiKey?: string;
  /** Endereço da API. Padrão `https://api.nextapi.com.br`; só `https` (ou `http://localhost`). */
  baseUrl?: string;
  /** Tempo máximo de cada tentativa, em ms. Padrão 30 000. */
  timeoutMs?: number;
  /** Novas tentativas em falha transitória (429, 502, 503, 504, rede), só em leituras. Padrão 2. */
  maxRetries?: number;
  /** `fetch` alternativo (testes, proxies, runtimes sem `fetch` global). */
  fetch?: typeof fetch;
  /** Complemento do User-Agent, para identificar a sua aplicação (ex.: `"minha-app/1.2"`). */
  appInfo?: string;
}

/** Opções de cada chamada. */
export interface RequestOptions {
  /** Cancela a chamada (ex.: `AbortSignal.timeout(5000)` ou o sinal da requisição HTTP de entrada). */
  signal?: AbortSignal;
}

export interface PageParams {
  /** Página, a partir de 1. */
  page?: number;
  /** Itens por página (o máximo depende da rota, em geral 100). */
  pageSize?: number;
}

export interface ConsultarCnpjParams extends RequestOptions {
  /** Idade máxima aceita do dado em cache, em dias (0 a 45). 0 força a consulta em tempo real ao provedor. */
  toleranceDays?: number;
}

export interface ListarRelacionadosParams extends PageParams, RequestOptions {
  /** Inclui empresas baixadas, inaptas e suspensas. Padrão `false`. */
  incluirInativas?: boolean;
}

export interface BuscarCepsParams extends PageParams, RequestOptions {
  uf?: string;
  /** Código do município (o `id` de `/v1/municipios`). */
  idMunicipio?: number;
  nomeMunicipio?: string;
  logradouro?: string;
  /** Busca livre por texto. Não combina com `logradouro`. */
  q?: string;
}

export interface BuscarProximosParams extends PageParams, RequestOptions {
  latitude: number;
  longitude: number;
  /** Raio da busca em metros (maior que zero). */
  raioMetro: number;
}

export interface BuscarProximosDoCepParams extends PageParams, RequestOptions {
  /** Raio da busca em metros (maior que zero). */
  raioMetro: number;
}

export interface PesquisarEmpresasParams extends PageParams, RequestOptions {
  /** Busca livre por razão social ou nome fantasia. */
  q?: string;
  uf?: string;
  codigoMunicipio?: string;
  cnpjRaiz?: string;
  cnpj?: string;
  /** Data mínima de abertura (`Date` ou `AAAA-MM-DD`). */
  dataAberturaInicio?: Date | string;
  dataAberturaFim?: Date | string;
  codigoSituacaoCadastral?: string;
  /** CEPs separados por vírgula. */
  ceps?: string;
  /** CNAEs separados por vírgula. */
  cnaes?: string;
}

export interface ListarMunicipiosParams extends PageParams, RequestOptions {
  uf?: string;
}

export interface MercadoCnaeParams extends RequestOptions {
  uf?: string;
  /** Meses da série de aberturas e baixas (padrão 24, máximo 60). */
  meses?: number;
}

export interface MercadoIndicadorParams extends RequestOptions {
  /** Primeiro período, `AAAAMM`. */
  inicio?: string;
  /** Último período, `AAAAMM`. */
  fim?: string;
}

export interface IncluirMonitoramentoParams extends RequestOptions {
  /** Tipos de evento (`cadastro.alterado`, `socios.alterado`). Ausente: todos os disponíveis. */
  eventos?: string[];
  /** `mensal` (padrão). */
  cadencia?: string;
  /** Avisos além do polling: `email` e/ou `webhook`. Ausente: nenhum. */
  canais?: string[];
}

export interface ListarMonitoramentosParams extends PageParams, RequestOptions {}

export interface ListarEventosMonitoramentoParams extends RequestOptions {
  /** `proximoCursor` da página anterior. Guarde-o para continuar de onde parou. */
  cursor?: string;
  /** Tipos de evento separados por vírgula (ex.: `cadastro.alterado,socios.alterado`). */
  tipo?: string;
  /** Só eventos observados a partir deste instante (ISO 8601, UTC). */
  desde?: string;
  /** Eventos por página (padrão e máximo 100). */
  limite?: number;
}

/** Opções comuns da criação de lote assíncrono. */
export interface CriarLoteParams extends RequestOptions {
  /** Texto livre seu (até 100 caracteres), devolvido no job e nos webhooks: o id do pedido, da planilha... */
  referencia?: string;
  /**
   * Roda até onde o saldo der, em vez de recusar o lote (402, erro 1031) quando o saldo não cobre a estimativa.
   * Se o saldo acabar no meio, o job pausa (`pausado_saldo`) e retoma sozinho quando houver crédito.
   */
  permitirParcial?: boolean;
  /**
   * Idempotency-Key: repetir a criação com a mesma chave em 24 horas devolve o mesmo job, sem cobrar de novo. Com ela
   * (ou com `gerarIdempotencyKey`), o SDK também repete a criação sozinho em falha transitória; sem ela, nunca.
   */
  idempotencyKey?: string;
  /** Gera uma Idempotency-Key nova (UUID) para esta chamada, usada em todas as tentativas. */
  gerarIdempotencyKey?: boolean;
}

export interface CriarLoteTempoRealParams extends CriarLoteParams {
  /** Dado local mais novo que isso (0 a 45 dias) sai da base, a 1 crédito; o resto vai em tempo real. Padrão 0. */
  toleranceDays?: number;
}

/** CSV de uma coluna (cabeçalho opcional), até 5 MB. */
export type ArquivoCsv = Blob | Uint8Array | ArrayBuffer | string;

export interface ListarJobsParams extends RequestOptions {
  /** `recebido`, `processando`, `pausado_saldo`, `pausado_bloqueio`, `concluido`, `concluido_parcial`, `falhou`, `cancelado`. */
  estado?: string;
  /** `cnpj.consulta` ou `cnpj.tempo_real`. */
  tipo?: string;
  /** `proximoCursor` da página anterior. */
  cursor?: string;
  /** Jobs por página (padrão 20, máximo 100). */
  limite?: number;
}

export interface ListarItensJobParams extends RequestOptions {
  /** `proximoCursor` da página anterior. */
  cursor?: string;
  /** `pendente`, `processando`, `ok`, `nao_encontrado`, `invalido`, `erro`, `nao_processado`. */
  situacao?: string;
  /** Itens por página (padrão 100, máximo 500). */
  limite?: number;
}

export type IterarItensJobParams = Omit<ListarItensJobParams, 'cursor'>;

export interface BaixarResultadoParams extends RequestOptions {
  /** `jsonl` (padrão: um item por linha, no formato de `listarItens`) ou `csv`. */
  formato?: 'jsonl' | 'csv';
}

export interface AguardarJobParams extends RequestOptions {
  /** Espera antes da primeira consulta e base do backoff, em ms. Padrão 2 000. */
  intervaloMs?: number;
  /** Teto da espera entre consultas, em ms. Padrão 30 000. */
  intervaloMaximoMs?: number;
  /** Desiste depois disso, em ms, com `NextApiTimeoutError` (o job continua na API). Padrão 30 minutos. */
  timeoutMs?: number;
  /** Chamada a cada consulta, com o job atualizado (para mostrar progresso). */
  aoAtualizar?: (job: import('./models.js').JobResponse) => void;
}
