/**
 * Erros do SDK. Toda falha da API vira um {@link NextApiError}; a subclasse diz o que fazer.
 * O código numérico da API (`code`) é o que distingue casos com o mesmo status HTTP
 * (405 tanto para "sem créditos" quanto para "plano pago obrigatório").
 */
import type { RateLimitInfo } from './utils.js';

/** Códigos de erro devolvidos pela NextAPI no corpo `{ status, code, message }`. */
export const ErrorCodes = {
  NotFound: 1000,
  TokenNotProvided: 1001,
  TokenInvalid: 1002,
  TooManyRequests: 1003,
  MissingCredits: 1004,
  LiveSearchNotAllowed: 1005,
  LiveSearchMissingCredits: 1006,
  InvalidCep: 1007,
  RequiresPaidPlan: 1012,
  ExternalProviderFailure: 1014,
  SandboxDailyLimit: 1015,
  SandboxDisabled: 1016,
  /** Monitoramento: o saldo não cobre o mês dos CNPJs novos (402). Nada foi incluído. */
  MonitoringInsufficientCredits: 1024,
  /** Monitoramento: o plano gratuito acompanha até 10 CNPJs (402). Nada foi incluído. */
  MonitoringFreePlanLimit: 1025,
  /** Acesso suspenso por pagamento em atraso da assinatura (403). `actionUrl` leva à regularização. */
  PlanBlockedForNonPayment: 1026,
  /** Plano suspenso por outro motivo, como bloqueio pelo suporte (403). */
  PlanSuspended: 1027,
  /** Lote assíncrono: entrada inválida (400). */
  JobInvalidRequest: 1028,
  /** Lote assíncrono: mais CNPJs que o limite do tipo (413). Nada foi criado. */
  JobTooManyItems: 1029,
  /** Lote assíncrono: arquivo acima de 5 MB (413). Nada foi criado. */
  JobFileTooLarge: 1030,
  /** Lote assíncrono: o saldo não cobre a estimativa (402). Envie `permitirParcial: true` ou compre créditos. */
  JobInsufficientCredits: 1031,
  /** Lote assíncrono: jobs demais em andamento no workspace (409). */
  JobTooManyActive: 1032,
  /** Jobs: cursor inválido (400). */
  JobInvalidCursor: 1033,
  /** Jobs: o job já terminou e não pode ser cancelado (409). */
  JobNotCancelable: 1034,
  /** Jobs: o resultado expirou (410); o resumo continua em `jobs.obter`. */
  JobResultExpired: 1035,
  /** Lote assíncrono: a mesma Idempotency-Key foi usada com outro corpo nas últimas 24 horas (409). */
  JobIdempotencyConflict: 1036,
} as const;

export interface NextApiErrorInit {
  status: number;
  code?: number;
  message: string;
  body?: unknown;
  requestId?: string;
  retryAfterMs?: number;
  actionUrl?: string;
  rateLimit?: RateLimitInfo;
}

export class NextApiError extends Error {
  /** Status HTTP (0 quando a requisição nem chegou à API). */
  readonly status: number;
  /** Código de erro da NextAPI (ver {@link ErrorCodes}), quando a API o informou. */
  readonly code?: number;
  /** Corpo da resposta de erro, já interpretado como JSON quando possível. */
  readonly body?: unknown;
  /** Identificador da requisição (cabeçalho `x-request-id`), para o suporte. */
  readonly requestId?: string;
  /** Onde o cliente resolve o problema no portal (comprar créditos, mudar de plano, regularizar o pagamento). */
  readonly actionUrl?: string;
  /** Cabeçalhos `X-RateLimit-*` da resposta de erro, quando a API os enviou. */
  readonly rateLimit?: RateLimitInfo;

  constructor(init: NextApiErrorInit) {
    super(init.message);
    this.name = new.target.name;
    this.status = init.status;
    this.code = init.code;
    this.body = init.body;
    this.requestId = init.requestId;
    this.actionUrl = init.actionUrl;
    this.rateLimit = init.rateLimit;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/** Chave ausente, inválida ou revogada (401/403; 400 com código 1001; 1016). */
export class NextApiAuthenticationError extends NextApiError {}
/**
 * Conta suspensa (403): pagamento da assinatura em atraso (1026) ou plano suspenso (1027). `actionUrl` leva à
 * regularização. Subclasse de {@link NextApiAuthenticationError}, que já tratava o 403.
 */
export class NextApiAccountSuspendedError extends NextApiAuthenticationError {}
/**
 * Sem créditos para a consulta (1004; 1006 no tempo real), para o mês dos CNPJs monitorados (1024) ou para a
 * estimativa do lote assíncrono (1031). `actionUrl` leva à compra de créditos.
 */
export class NextApiInsufficientCreditsError extends NextApiError {}
/** O recurso exige plano pago ou créditos avulsos (1012; 1005 no tempo real), ou passou do limite do plano gratuito (1025). */
export class NextApiPaidPlanRequiredError extends NextApiError {}
/** O CNPJ, CEP, sócio ou job pesquisado não existe (404), ou o resultado do job expirou (410, código 1035). */
export class NextApiNotFoundError extends NextApiError {}
/** Parâmetro rejeitado pela API (400, 413) ou pelo próprio SDK antes de enviar (status 0). */
export class NextApiValidationError extends NextApiError {}
/** Conflito com o estado atual (409): jobs demais em andamento (1032), job já terminado (1034), Idempotency-Key reutilizada (1036). */
export class NextApiConflictError extends NextApiError {}
/** `jobs.aguardar` passou do tempo-limite sem o job terminar (status 0). O job continua rodando na API. */
export class NextApiTimeoutError extends NextApiError {}
/**
 * Limite de requisições (429): por minuto (1003) ou, no sandbox, diário (1015). O SDK só repete sozinho quando o
 * `Retry-After` cabe em 60 s; o limite diário (espera até a meia-noite de Brasília) sobe direto, com `retryAfterMs`.
 */
export class NextApiRateLimitError extends NextApiError {
  /** Quanto esperar antes de tentar de novo, pelo cabeçalho `Retry-After` (sem teto). */
  readonly retryAfterMs?: number;
  constructor(init: NextApiErrorInit) {
    super(init);
    this.retryAfterMs = init.retryAfterMs;
  }
}
/** Falha do lado da API (5xx), inclusive a do provedor em tempo real (1014). */
export class NextApiServerError extends NextApiError {}
/** Não houve resposta: rede, DNS, TLS, tempo esgotado ou redirecionamento recusado. */
export class NextApiConnectionError extends NextApiError {}
