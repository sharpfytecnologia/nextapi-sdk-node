/**
 * Verificação da assinatura dos webhooks da NextAPI (monitoramento e lotes assíncronos `job.*`).
 *
 * Cabeçalho `X-Nextapi-Signature: t=<unix>,v1=<hex>[,v1=<hex>]`: HMAC-SHA256 do segredo do endereço sobre
 * `t + "." + corpo`, com os bytes exatos recebidos. Na rotação do segredo vêm duas assinaturas; vale qualquer uma.
 */

/** Nome do cabeçalho com a assinatura. */
export const WEBHOOK_SIGNATURE_HEADER = 'X-Nextapi-Signature';

export interface VerificarAssinaturaOptions {
  /** Diferença máxima, em segundos, entre `t` e agora. Padrão 300 (5 minutos), contra reenvio de aviso antigo. */
  toleranciaSegundos?: number;
  /** "Agora" em segundos Unix ou `Date` (para testes). Padrão: o relógio do sistema. */
  agora?: number | Date;
}

/**
 * Confere a assinatura de um aviso de webhook. Devolve `false` (sem lançar) para assinatura errada, vencida ou
 * cabeçalho malformado. Passe o corpo **cru**, antes de interpretar o JSON: qualquer byte a mais muda a assinatura.
 *
 * @param corpo corpo da requisição, como chegou (texto UTF-8 ou bytes).
 * @param cabecalho valor de `X-Nextapi-Signature`.
 * @param segredo segredo do endereço (ou vários, durante a sua própria troca de segredo).
 * @example
 * ```ts
 * const ok = await verificarAssinaturaWebhook(corpoCru, req.headers['x-nextapi-signature'], process.env.NEXTAPI_WEBHOOK_SECRET!);
 * if (!ok) return res.status(400).end();
 * ```
 */
export async function verificarAssinaturaWebhook(
  corpo: string | Uint8Array,
  cabecalho: string | null | undefined,
  segredo: string | readonly string[],
  options: VerificarAssinaturaOptions = {},
): Promise<boolean> {
  if (!cabecalho) return false;
  let timestamp: number | undefined;
  const signatures: string[] = [];
  for (const part of cabecalho.split(',')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim();
    const value = part.slice(eq + 1).trim();
    if (key === 't' && /^\d+$/.test(value)) timestamp = Number(value);
    else if (key === 'v1' && /^[0-9a-fA-F]{64}$/.test(value)) signatures.push(value.toLowerCase());
  }
  if (timestamp === undefined || signatures.length === 0) return false;

  const now =
    options.agora === undefined
      ? Math.floor(Date.now() / 1000)
      : options.agora instanceof Date
        ? Math.floor(options.agora.getTime() / 1000)
        : options.agora;
  if (Math.abs(now - timestamp) > (options.toleranciaSegundos ?? 300)) return false;

  const encoder = new TextEncoder();
  const body = typeof corpo === 'string' ? encoder.encode(corpo) : corpo;
  const prefix = encoder.encode(`${timestamp}.`);
  const payload = new Uint8Array(prefix.length + body.length);
  payload.set(prefix);
  payload.set(body, prefix.length);

  const secrets = typeof segredo === 'string' ? [segredo] : segredo;
  for (const secret of secrets) {
    if (!secret) continue;
    const key = await globalThis.crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const expected = toHex(new Uint8Array(await globalThis.crypto.subtle.sign('HMAC', key, payload)));
    for (const signature of signatures) if (constantTimeEqual(expected, signature)) return true;
  }
  return false;
}

function toHex(bytes: Uint8Array): string {
  let out = '';
  for (const b of bytes) out += b.toString(16).padStart(2, '0');
  return out;
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
