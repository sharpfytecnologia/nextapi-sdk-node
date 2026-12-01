# NextAPI para Node.js e TypeScript (`@sharpfy/nextapi`)

SDK oficial da [NextAPI](https://nextapi.com.br) para Node.js 22+: CNPJ (inclusive alfanumérico), Simples Nacional, inscrições estaduais, conformidade, sócios, CEP com busca geográfica, pesquisa de empresas, localidades, mercado, créditos, monitoramento e lotes assíncronos de até 10.000 CNPJs. Sem dependências: usa o `fetch` nativo. Tipos inclusos, ESM e CommonJS.

## Requisitos

- Node.js 22 ou mais recente (testado no 22 e no 26)
- Uma chave de API (veja abaixo)

## Instalação

```bash
npm install @sharpfy/nextapi
```

## Chave de API

Crie a sua em [app.nextapi.com.br](https://app.nextapi.com.br). São dois tipos:

| Prefixo | Ambiente | Custo |
|---|---|---|
| `nxa_test_…` | Sandbox: dados de um subconjunto real, limites próprios e CNPJs de teste que provocam cada erro | Nenhum: nada é debitado |
| `nxa_live_…` | Produção | Créditos do seu plano |

O ambiente sai do prefixo da chave; o endereço da API é o mesmo. Guarde a chave na variável de ambiente
`NEXTAPI_KEY`, que o cliente lê quando você não passa a chave. **Nunca** a coloque no código, no repositório ou num
front-end: quem tem a chave consome os seus créditos.

## Início rápido

```ts
import { NextApiClient } from '@sharpfy/nextapi';

const nextapi = new NextApiClient(); // lê NEXTAPI_KEY

const empresa = await nextapi.cnpj.consultar('11.222.333/0001-81');
console.log(empresa.razaoSocial, empresa.situacaoCadastral);
```

CommonJS: `const { NextApiClient } = require('@sharpfy/nextapi');`

## Configuração

```ts
const nextapi = new NextApiClient({
  apiKey: process.env.NEXTAPI_KEY,          // padrão: NEXTAPI_KEY
  baseUrl: 'https://api.nextapi.com.br',    // só https (http apenas para localhost)
  timeoutMs: 15_000,                        // por tentativa; padrão 30 000
  maxRetries: 3,                            // padrão 2; 0 desliga
  appInfo: 'minha-app/1.4.0',               // identifica a sua aplicação
  // fetch: undiciFetch,                    // fetch próprio (proxy, instrumentação, testes)
});
```

| Opção | Padrão | Efeito |
|---|---|---|
| `apiKey` | `NEXTAPI_KEY` | Chave de API; o prefixo define o ambiente (`nextapi.environment`) |
| `baseUrl` | `https://api.nextapi.com.br` | Endereço da API |
| `timeoutMs` | 30 000 | Tempo limite de cada tentativa, em ms |
| `maxRetries` | 2 | Novas tentativas em falha transitória, só em GET |
| `appInfo` | — | Nome e versão da sua aplicação, nos cabeçalhos |
| `fetch` | `globalThis.fetch` | Implementação de `fetch` |

### Cancelamento

Todo método aceita `signal` (um `AbortSignal`), que interrompe a chamada e as novas tentativas:

```ts
const empresa = await nextapi.cnpj.consultar(cnpj, { signal: AbortSignal.timeout(5_000) });
```

### Express, Fastify, Next.js

Crie o cliente uma vez, no carregamento do módulo, e use em todas as rotas:

<!-- readme-check: ignorar (depende do framework) -->
```ts
// lib/nextapi.ts
export const nextapi = new NextApiClient({ appInfo: 'loja/3.1' });

// app.get('/fornecedores/:cnpj', ...)
res.json(await nextapi.cnpj.consultar(req.params.cnpj));
```

**Não use no navegador:** a chave ficaria visível a qualquer visitante. Chame a NextAPI do seu servidor.

## Exemplos

### CNPJ

```ts
// Cadastro (1 crédito). toleranceDays: idade máxima aceita do dado em cache (0 a 45); 0 força tempo real.
const empresa = await nextapi.cnpj.consultar('11222333000181', { toleranceDays: 30 });
const aoVivo = await nextapi.cnpj.consultarAoVivo('11222333000181'); // tempo real; exige plano que permita

const simples = await nextapi.cnpj.obterSimples('11222333000181');
const ies = await nextapi.cnpj.obterInscricoesEstaduais('11222333000181');
const conformidade = await nextapi.cnpj.obterConformidade('11222333000181'); // sanções e dívida ativa
const alfanumerico = await nextapi.cnpj.consultar('12.ABC.345/01DE-35');
```

### Lotes síncronos (até 100 CNPJs)

```ts
const lote = await nextapi.cnpj.consultarLote(['11222333000181', '45997418000153']); // 1 crédito por CNPJ encontrado
const simplesLote = await nextapi.cnpj.obterSimplesLote(['11222333000181']);

// Mais de 100: divida em blocos. Lote nunca é repetido sozinho; decida você numa falha.
for (let i = 0; i < todos.length; i += 100) {
  resultados.push(...(await nextapi.cnpj.consultarLote(todos.slice(i, i + 100))));
}
```

### Sócios e grupo econômico

```ts
const rel = await nextapi.cnpj.obterRelacionamentos('11222333000181', { page: 1, pageSize: 50 });
for (const socio of rel.socios ?? []) {
  // hashSocio só é estável quando vinculoVerificavel é true: não guarde os provisórios.
  const empresas = await nextapi.socios.listarEmpresas(socio.hashSocio!);
}
```

### CEP

```ts
const cep = await nextapi.ceps.consultar('01001-000');
const porRua = await nextapi.ceps.buscar({ uf: 'SP', nomeMunicipio: 'São Paulo', logradouro: 'Paulista' });
const raio = await nextapi.ceps.buscarProximos({ latitude: -23.5505, longitude: -46.6333, raioMetro: 500 });
const vizinhos = await nextapi.ceps.buscarProximosDoCep('01001000', { raioMetro: 1000, pageSize: 100 });
```

### Pesquisa de empresas, com paginação

```ts
for (let page = 1; ; page++) {
  const pagina = await nextapi.empresas.pesquisar({
    uf: 'SP',
    cnaes: '1091101',               // vários: separados por vírgula
    dataAberturaInicio: '2024-01-01',
    page,
    pageSize: 100,
  });
  for (const e of pagina.items) console.log(e.cnpj, e.razaoSocial);
  if (page * pagina.pageSize >= pagina.total) break;
}
```

### Localidades, mercado e créditos

```ts
const estados = await nextapi.estados.listar();
const municipios = await nextapi.municipios.listar({ uf: 'MG', pageSize: 100 });
const bh = await nextapi.municipios.obterPorId(3106200);
const cnaes = await nextapi.cnaes.listar({ page: 1, pageSize: 50 });

const mercado = await nextapi.mercado.obterCnae('1091101', { uf: 'SP', meses: 12 });
const creditos = await nextapi.creditos.consultar();
console.log(`restam ${creditos.totalRemainingCredits} créditos`);
```

### Monitoramento de empresas

Cada CNPJ na carteira custa 2 créditos por mês, debitados na inclusão e a cada renovação da janela de créditos. Sem saldo para todos, ou acima de 10 CNPJs no plano gratuito, a inclusão é recusada e nada entra. A chave de teste (`nxa_test_`) não debita e informa quanto custaria. A inclusão nunca é repetida sozinha.

```ts
// Inclui na carteira (até 100 por chamada) e recebe o resultado CNPJ a CNPJ.
const inclusao = await nextapi.monitoramentos.incluir(['11222333000181', '45997418000153'], { canais: ['email'] });
console.log(`${inclusao.creditosDebitados} créditos debitados`);
const carteira = await nextapi.monitoramentos.listar({ page: 1, pageSize: 100 });
await nextapi.monitoramentos.remover('45997418000153');

// Polling: guarde o cursor e continue de onde parou. Entrega pelo menos uma vez: deduplique pelo id.
let cursor: string | undefined;
for (;;) {
  const pagina = await nextapi.monitoramentos.listarEventos({ cursor });
  for (const evento of pagina.items ?? []) console.log(evento.tipo, evento.cnpj, evento.dados);
  cursor = pagina.proximoCursor ?? cursor;
  if (!pagina.temMais) break;
}
```

### Lotes assíncronos (até 10.000 CNPJs)

Para listas grandes, o lote assíncrono responde na hora com um job e processa em segundo plano. Na base local
(`criarLote`) são até 10.000 CNPJs, a 1 crédito por CNPJ encontrado; em tempo real (`criarLoteTempoReal`), até 500,
ao preço da consulta em tempo real. Não encontrado, inválido e erro não custam. CNPJ inválido na lista vira item
`invalido`, sem derrubar o job. Planos pagos; no sandbox, até 100 CNPJs e sem custo.

```ts
// Por lista. Com Idempotency-Key, repetir a criação devolve o mesmo job (e o SDK pode repeti-la sozinho numa falha).
const job = await nextapi.cnpj.criarLote(todos, { referencia: 'pedido-42', gerarIdempotencyKey: true });

// Por CSV de uma coluna (até 5 MB), em tempo real, aceitando dado local de até 7 dias.
import { readFile } from 'node:fs/promises';
const csv = await readFile('cnpjs.csv');
const jobRt = await nextapi.cnpj.criarLoteTempoRealCsv(csv, { toleranceDays: 7, permitirParcial: true });

// Espera o fim consultando o job, com intervalo crescente (o recomendado em produção é o webhook job.*).
const fim = await nextapi.jobs.aguardar(job.id!, {
  timeoutMs: 10 * 60_000,
  aoAtualizar: (j) => console.log(j.estado, j.itens?.processados, '/', j.itens?.total),
});
console.log(fim.estado, `${fim.custoRealizado} créditos`); // concluido, concluido_parcial, falhou ou cancelado

// Itens página a página, sem montar tudo em memória.
for await (const item of nextapi.jobs.iterarItens(job.id!, { situacao: 'ok' })) {
  console.log(item.cnpj, item.resultado);
}

// Ou o arquivo inteiro (jsonl ou csv), em streaming direto para o disco.
import { createWriteStream } from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
const arquivo = await nextapi.jobs.baixarResultado(job.id!, { formato: 'csv' });
await pipeline(Readable.fromWeb(arquivo as import('node:stream/web').ReadableStream), createWriteStream('resultado.csv'));

const recentes = await nextapi.jobs.listar({ estado: 'processando' });
await nextapi.jobs.cancelar(job.id!); // o que já rodou continua cobrado e disponível
```

Estados do job: `recebido`, `processando`, `pausado_saldo` (o saldo acabou; retoma sozinho quando houver crédito, por
até 7 dias), `pausado_bloqueio`, e os finais `concluido`, `concluido_parcial`, `falhou` e `cancelado`. O resultado fica
disponível por 7 dias depois do fim; depois disso `iterarItens` e `baixarResultado` dão `NextApiNotFoundError` (410,
código 1035) e `jobs.obter` continua trazendo o resumo.

### Webhooks

Configure um endereço no portal para receber os avisos do monitoramento e dos lotes (`job.concluido`,
`job.concluido_parcial`, `job.pausado`, `job.falhou`, `job.cancelado`). Cada aviso vem assinado no cabeçalho
`X-Nextapi-Signature`; confira antes de confiar no conteúdo, com o corpo **cru**, como chegou:

```ts
import { verificarAssinaturaWebhook } from '@sharpfy/nextapi';

async function receberAviso(corpoCru: string, assinatura: string | undefined) {
  const valido = await verificarAssinaturaWebhook(corpoCru, assinatura, process.env.NEXTAPI_WEBHOOK_SECRET!);
  if (!valido) return 400;
  const aviso = JSON.parse(corpoCru);
  console.log(aviso.tipo); // ex.: job.concluido
  return 200;
}
```

A assinatura vale por 5 minutos (`toleranciaSegundos` muda isso). Na troca de segredo, a NextAPI assina com o novo e o
anterior, e qualquer um serve. Os avisos podem chegar repetidos: deduplique pelo id do evento.

## Limites de requisição

Cada plano tem um limite de chamadas por minuto (janela móvel de 60 s); o sandbox tem também um teto diário. Toda
resposta traz os cabeçalhos `X-RateLimit-*`, e o cliente guarda os da última resposta em `nextapi.rateLimit` (os
erros trazem os seus em `err.rateLimit`):

```ts
await nextapi.creditos.consultar();
const limite = nextapi.rateLimit;
if (limite && limite.remaining === 0) await esperar(limite.reset * 1000); // segundos até abrir a próxima vaga
console.log(limite?.limit, limite?.remaining, limite?.limitDay, limite?.remainingDay); // os dois últimos, só no sandbox
```

Num 429, o SDK espera o `Retry-After` e repete a leitura sozinho, desde que a espera caiba em 60 s. O limite diário do
sandbox (código 1015) só volta à meia-noite de Brasília: esse não é repetido, e o erro sobe com o tempo de espera em
`retryAfterMs`.

## Erros

Toda falha vira uma exceção do SDK; a classe diz o que fazer, e o código detalha.

| Classe | Quando | Status / código | O que fazer |
|---|---|---|---|
| `NextApiAuthenticationError` | Chave ausente, inválida ou revogada; sandbox desligado | 401 / 1002, 400 / 1001, 1016 | Confira a chave e o ambiente |
| `NextApiAccountSuspendedError` | Conta suspensa: assinatura em atraso, ou plano suspenso pelo suporte. Subclasse de `NextApiAuthenticationError` | 403 / 1026, 1027 | Regularize em `actionUrl` |
| `NextApiInsufficientCreditsError` | Créditos acabaram, ou o saldo não cobre o mês dos CNPJs monitorados ou a estimativa do lote | 405 / 1004; 400 / 1006; 402 / 1024, 1031 | Compre créditos em `actionUrl`, ou use `permitirParcial` no lote |
| `NextApiPaidPlanRequiredError` | Recurso exige plano pago, ou passou de 10 CNPJs monitorados no plano gratuito | 405 / 1012; 400 / 1005; 402 / 1025 | Mude de plano |
| `NextApiNotFoundError` | CNPJ, CEP, município ou job não existe; resultado do job expirado | 404 / 1000; 410 / 1035 | Trate como resultado, não como falha |
| `NextApiValidationError` | Entrada recusada pela API ou pelo SDK | 400 / 1007, 1028, 1033; 413 / 1029, 1030; ou status 0 | Corrija a entrada; não repita |
| `NextApiConflictError` | Jobs demais em andamento, job já terminado, Idempotency-Key reutilizada com outro corpo | 409 / 1032, 1034, 1036 | Espere um job terminar ou use outra chave |
| `NextApiRateLimitError` | Limite por minuto, ou o diário do sandbox | 429 / 1003, 1015 | O 1003 já foi repetido; diminua o ritmo. O 1015 volta à meia-noite |
| `NextApiServerError` | Falha da API ou do provedor externo | 5xx / 1014, 9999 | 503 é repetido sozinho; persistindo, fale com o suporte |
| `NextApiConnectionError` | Rede, tempo esgotado ou redirecionamento | status 0 | Verifique a conexão; GETs já foram repetidos |
| `NextApiTimeoutError` | `jobs.aguardar` passou do tempo-limite (o job continua rodando) | status 0 | Aguarde mais ou use o webhook |

Todas trazem o status HTTP, o código da API (constantes em `ErrorCodes`), a mensagem, o corpo da resposta, o
**request id**, os limites da resposta (`rateLimit`) e, quando o problema se resolve no portal (créditos, plano,
pagamento em atraso), o link em `actionUrl`. Ao falar com o suporte, mande o request id: ele localiza a requisição
nos nossos logs.

```ts
import {
  NextApiError, NextApiNotFoundError, NextApiInsufficientCreditsError, NextApiRateLimitError,
  NextApiAccountSuspendedError,
} from '@sharpfy/nextapi';

try {
  const empresa = await nextapi.cnpj.consultar(cnpj);
} catch (err) {
  if (err instanceof NextApiNotFoundError) return null;
  if (err instanceof NextApiAccountSuspendedError) alertar(`conta suspensa: regularize em ${err.actionUrl}`);
  else if (err instanceof NextApiInsufficientCreditsError) alertar(`sem créditos: ${err.actionUrl} (${err.requestId})`);
  else if (err instanceof NextApiRateLimitError) await esperar(err.retryAfterMs ?? 5_000);
  else if (err instanceof NextApiError) console.error(err.status, err.code, err.message, err.requestId);
  else throw err;
}
```

## Comportamento

**Novas tentativas.** Só leituras (`GET`) e a criação de lote assíncrono **com Idempotency-Key** são repetidas, e só
em falha transitória: `429`, `502`, `503`, `504` e erro de rede. O cliente respeita o `Retry-After` da resposta, se
couber em 60 s; acima disso (o limite diário do sandbox) o erro sobe na hora. Sem `Retry-After`, espera de 0,5 s a 8 s,
com crescimento exponencial e variação aleatória. Os lotes síncronos, o monitoramento, o cancelamento de job e a
criação de lote sem Idempotency-Key **nunca** são repetidos sozinhos, porque cobram ou mudam estado: numa falha,
decida você se repete. O padrão é 2 novas tentativas; `maxRetries: 0` desliga.

**Tempo limite.** `timeoutMs` por tentativa (padrão 30 s). Com novas tentativas, o tempo total pode passar disso. No
`jobs.baixarResultado`, vale até a resposta começar: o arquivo pode levar mais tempo para chegar.

**Validação local.** Entrada que a API recusaria com certeza nem sai do processo: vira
`NextApiValidationError` (status 0) antes da requisição. É o caso de CNPJ com tamanho ou dígitos verificadores errados,
lote vazio ou acima de 100 (10.000 no assíncrono), id de job que não é UUID, CEP sem 8 dígitos, raio menor ou igual a zero e latitude ou longitude fora da faixa.
CNPJ e CEP aceitam pontuação (`11.222.333/0001-81`, `01001-000`).

**CNPJ alfanumérico.** O formato novo da Receita (IN RFB 2.229/2024, a partir de julho de 2026) é aceito em todos os
métodos de CNPJ: `12.ABC.345/01DE-35` vira `12ABC34501DE35`, com letras em maiúsculas.

**Segurança.** A chave não aparece em logs, mensagens de erro nem na representação do cliente. O cliente não segue
redirecionamento, para a chave nunca ir para outro host, e só aceita `https` no `baseUrl` (`http` apenas para
`localhost`).

**Cabeçalhos enviados.** Além da autorização, cada requisição leva `User-Agent`, `X-NextApi-Client`
(`typescript/<versão>`) e `X-NextApi-Client-Info` (runtime, sistema e o seu `appInfo`). Servem para o suporte e para
medirmos o uso de cada versão; não carregam dado do seu negócio. O `appInfo` passa por um filtro: só
`A-Za-z0-9._/@+-`, até 64 caracteres.

**Reuso.** Crie um cliente e reutilize: ele pode ser usado em paralelo (`Promise.all`). O único estado guardado é o
`rateLimit` da última resposta.

## Sandbox

Com a chave `nxa_test_`, estes CNPJs provocam cada resposta da API, para você testar o tratamento de erro sem
gastar nada:

| CNPJ | Resposta |
|---|---|
| `99999991000125` | 404, não encontrado |
| `99999992000170` | 405 / 1004, sem créditos |
| `99999993000114` | 429 / 1003, limite por minuto |
| `99999994000169` | 503 / 1014, falha do provedor |
| `99999995000103` | sucesso depois de 8 s (consulta lenta) |
| `99999996000158` | 405 / 1012, exige plano pago |
| `99999997000100` | 401 / 1002, chave inválida |

O sandbox tem limite próprio de requisições por minuto e por dia (429 / 1015 quando o diário acaba, até a meia-noite de
Brasília), e os dados vêm de um subconjunto real: um CNPJ ou
CEP pode existir em produção e não no sandbox.

## Testes

Os testes não usam rede: conferem cada método contra o contrato da API, em `contract/cases.json` (rota, parâmetros, corpo, respostas e erros).

```bash
docker run --rm -v "$PWD":/src -w /src node:22 sh -c "npm ci && npm test"
```

Com `NEXTAPI_SMOKE_KEY` definida (e `NEXTAPI_SMOKE_ENV=sandbox` ou `production`), roda também a fumaça contra a API
publicada, com os passos de `contract/smoke.json`.

## Suporte e licença

Dúvidas e problemas: abra uma issue neste repositório ou escreva pelo [app.nextapi.com.br](https://app.nextapi.com.br),
com o request id do erro. Licença MIT.
