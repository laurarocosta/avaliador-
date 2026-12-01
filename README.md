# Avaliador

App web (PWA) para lojas de seminovos: avaliar carros com checklist e fotos, calcular o **preço máximo de compra**, controlar o **pátio** (avaliado → comprado → à venda → vendido) e gerenciar a **equipe**.

**Stack:** Next.js 15 (App Router) + TypeScript · Supabase (Postgres, Auth, Storage, Realtime) · CSS puro.

## Rodando pela primeira vez

1. **Crie o projeto no Supabase** em https://supabase.com (o plano gratuito basta).
2. **Crie o banco:** no painel, abra *SQL Editor* e rode, nesta ordem, `supabase/migrations/0001_schema.sql` `supabase/migrations/0002_fipe.sql` e `supabase/migrations/0003_placa.sql`.
3. **Configure o login:** em *Authentication > URL Configuration*, coloque `http://localhost:3000` em *Site URL* e adicione `http://localhost:3000/auth/callback` em *Redirect URLs*.
   - Para testar mais rápido, desligue *Confirm email* em *Authentication > Providers > Email*. Assim a conta já entra sem precisar confirmar.
4. **Variáveis de ambiente:**
   ```bash
   cp .env.example .env.local
   # preencha com Project URL e anon key (Project Settings > API)
   # recomendado: SUPABASE_SERVICE_ROLE_KEY (liga o cache da FIPE no banco)
   # opcional: FIPE_TOKEN (grátis em https://fipe.api.br/register)
   ```
5. **Instale e rode:**
   ```bash
   npm install
   npm run dev
   ```
   Abra http://localhost:3000, crie a conta e cadastre a loja. Quem cria a loja vira o gerente.

Comandos úteis: `npm test` (testes do cálculo e da API FIPE), `npm run typecheck`, `npm run build`.

## Testar no celular

Com o `npm run dev` rodando, abra `http://IP-DO-SEU-PC:3000` no celular (mesmo Wi-Fi). Para instalar como app (PWA), o celular exige HTTPS. O caminho mais simples é publicar na Vercel: importe o repositório, coloque as duas variáveis de ambiente e adicione a URL da Vercel em *Redirect URLs* no Supabase.

## Como está organizado

```
app/
  login/                 entrar e criar conta
  onboarding/            criar a loja (ou entrar por convite)
  (app)/                 área logada, com o topo e a navegação
    avaliar/             nova avaliação
    avaliar/[id]/        editar avaliação, com as fotos
    patio/               lista, indicadores e status
    equipe/              convites e papéis (só gerente)
  api/fipe/[...caminho]  API FIPE do Avaliador (ver abaixo)
  auth/callback/         retorno do link de confirmação de e-mail
  sair/                  logout
components/              FormAvaliacao, FipeBusca, PatioCliente, EquipeCliente, Navegacao
lib/
  calculo.ts             regras de negócio (preço máximo, lucro, dias, resumo do pátio)
  calculo.test.ts        testes
  fipe/rotas.ts          rotas da API FIPE, validação e normalização (código puro, testado)
  fipe/cliente.ts        consulta à FIPE com cache no Supabase e fallback
  placa/placa.ts         validação de placa e normalização da resposta (testado)
  placa/cliente.ts       consulta de placa com cache de 180 dias e leitura da cota
  supabase/              clientes para browser, servidor e middleware
supabase/migrations/     esquema, segurança (RLS), storage e funções
```

## Regras de negócio (`lib/calculo.ts`)

- **Preço máximo** = preço de venda − comissão/impostos (% da venda) − margem desejada (% da venda) − reparos do checklist − despesas.
- **Veredito** sobre o valor pedido pelo vendedor:
  - *Dá negócio*: o valor pedido está até o preço máximo.
  - *Apertado*: está acima do máximo, mas ainda dá lucro.
  - *Não compensa*: daria prejuízo.
- **Lucro do carro** = preço de venda (ou o valor real de venda) − comissão − reparos − despesas − valor pago.
- **Mudança de status** preenche as datas sozinha (`comprado_em`, `vendido_em`). Se ainda não houver valor pago, usa o valor pedido.

## API FIPE

O app tem uma API própria em `/api/fipe/...`, ligada à API pública da Tabela FIPE (`fipe.parallelum.com.br/api/v2`). Ela devolve tudo em português, com o valor já convertido em número, e guarda as respostas em cache. Só funciona com usuário logado (sem login, responde 401).

`{tipo}` pode ser `carros`, `motos` ou `caminhoes`. Todas as rotas aceitam `?referencia=340` para consultar um mês específico (os códigos dos meses vêm de `/api/fipe/referencias`).

| Rota | Retorna |
|---|---|
| `GET /api/fipe/referencias` | meses disponíveis: `[{ codigo, mes }]` |
| `GET /api/fipe/{tipo}/marcas` | `[{ codigo, nome }]` |
| `GET /api/fipe/{tipo}/marcas/{marca}/modelos` | `[{ codigo, nome }]` |
| `GET /api/fipe/{tipo}/marcas/{marca}/modelos/{modelo}/anos` | `[{ codigo: "2020-1", nome: "2020 Gasolina" }]` |
| `GET /api/fipe/{tipo}/marcas/{marca}/modelos/{modelo}/anos/{ano}` | preço (abaixo) |
| `GET /api/fipe/{tipo}/marcas/{marca}/anos` | anos da marca |
| `GET /api/fipe/{tipo}/marcas/{marca}/anos/{ano}/modelos` | modelos da marca naquele ano |
| `GET /api/fipe/{tipo}/codigo/{codigoFipe}/anos` | anos de um código FIPE |
| `GET /api/fipe/{tipo}/codigo/{codigoFipe}/anos/{ano}` | preço |
| `GET /api/fipe/{tipo}/codigo/{codigoFipe}/anos/{ano}/historico` | histórico de preços |

Preço:
```json
{
  "tipo": "carros", "marca": "VW - VolksWagen", "modelo": "AMAROK High.CD 2.0 16V TDI 4x4 Dies. Aut",
  "codigoFipe": "005340-6", "anoModelo": 2014, "zeroKm": false,
  "combustivel": "Diesel", "siglaCombustivel": "D",
  "valor": 86170, "valorTexto": "R$ 86.170,00", "mesReferencia": "dezembro de 2026"
}
```
O histórico traz os mesmos dados do veículo, mais `historico: [{ mes, valor, valorTexto, referencia }]` (do mais recente para o mais antigo) e `variacaoPct`. No plano gratuito da FIPE são 3 meses.

Erros vêm como `{ "erro": "mensagem" }`, com status `400` (rota ou parâmetro inválido), `401` (sem login), `404` (não existe na FIPE), `429` (limite diário da FIPE) ou `502` (FIPE fora do ar). O cabeçalho `X-Fipe-Origem` diz de onde veio a resposta: `cache`, `fipe` ou `cache-vencido`.

**Cache e limites.** A API pública aceita 500 consultas por dia sem token e 1.000 com um token gratuito (`FIPE_TOKEN`). Com `SUPABASE_SERVICE_ROLE_KEY` configurada, as respostas ficam na tabela `fipe_cache`, compartilhada por todos os usuários, e o limite quase não é atingido:
- marcas, modelos e anos ficam 7 dias;
- o preço do mês atual fica 12 horas;
- o preço de um mês fechado (`?referencia=`) fica 1 ano.

Se a FIPE cair ou o limite estourar, a API devolve o último valor guardado, mesmo vencido. Sem a service role, o app usa o cache do próprio Next.js.

**No app.** Na avaliação, "Buscar na Tabela FIPE" permite procurar por modelo ou pelo código FIPE, mostra os últimos meses de preço e salva o código e o mês junto com a avaliação. Depois, o botão "Atualizar valor FIPE" refaz a consulta com um toque.

## Consulta de placa

Na avaliação, digite a placa e toque em **Buscar dados pela placa**. O app preenche marca, modelo, ano e cor, mostra cidade/UF, combustível e o final do chassi, e traz a versão FIPE com o valor do mês. Se a placa tiver mais de uma versão FIPE, aparece a lista para escolher. Os dados ficam salvos junto com a avaliação, no campo `dados_placa`.

Rota: `GET /api/placa/{placa}`. Aceita placa antiga ou Mercosul e exige login e loja. Com `?forcar=1`, ignora o cache.
```json
{
  "dados": { "placa": "ABC1234", "marca": "Volkswagen", "modelo": "SANTANA CG", "ano": 1986, "anoTexto": "1986",
             "cor": "Vermelha", "combustivel": "Álcool", "potencia": "94 cv", "municipio": "LOBATO", "uf": "PR",
             "importado": false, "chassiFinal": "P246344", "segmento": "Auto",
             "versoesFipe": [{ "codigoFipe": "005102-0", "modelo": "Santana CS/CD/CG", "valor": 8848, "valorTexto": "R$ 8.848,00" }],
             "consultadoEm": "2026-12-01T12:00:00.000Z" },
  "origem": "consulta",
  "cota": { "limite": 10, "restante": 9 }
}
```

**Fonte e cota.** A consulta usa o endpoint de placas da API FIPE (`/api/v2/plates/{placa}`), que ainda está em fase de testes (*Alpha*). A cota mensal é pequena:
- 5 consultas sem token;
- 10 com o token gratuito (`FIPE_TOKEN`);
- 500 no plano pago de fipe.api.br.

Por isso cada placa consultada fica guardada por 180 dias na tabela `fipe_cache`, e consultar de novo a mesma placa não gasta cota. Isso exige `SUPABASE_SERVICE_ROLE_KEY`.

**Não inclui** débitos, multas, roubo/furto nem leilão. Esses dados vêm de serviços pagos por consulta (por exemplo, consultadeplaca.net). O código está separado em `lib/placa/`, então trocar ou somar outro fornecedor fica fácil.

## Segurança

- Toda tabela tem RLS. Cada pessoa só vê os dados da própria loja (`minha_loja()`).
- Avaliadores criam e editam avaliações. Só o gerente, ou quem criou a avaliação, pode excluí-la.
- Papéis e convites só mudam por funções no banco (`criar_loja`, `definir_papel`, `remover_membro`), que conferem quem está pedindo.
- A `SUPABASE_SERVICE_ROLE_KEY` só é lida no servidor (`lib/supabase/admin.ts`). Nunca coloque o prefixo `NEXT_PUBLIC_` nela.
- As fotos ficam num bucket privado, em `fotos/<loja_id>/<avaliacao_id>/`, e o app mostra cada uma com uma URL assinada que vale 1 hora.

## Próximos passos sugeridos

- Consulta de placa (débitos, restrições, leilão) com uma API paga.
- Exportar o pátio para planilha e gerar a ficha de avaliação em PDF.
- Despesas padrão configuráveis por loja (hoje são valores fixos no formulário).
- Funcionar offline (service worker) para avaliar onde o sinal é fraco.
- Histórico de alterações de preço e status.
