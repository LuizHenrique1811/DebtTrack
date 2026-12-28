# DebtTrack

[![Testes](https://github.com/LuizHenrique1811/DebtTrack/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/LuizHenrique1811/DebtTrack/actions/workflows/ci.yml)

Controle de valores a receber: quem deve, quanto falta e o que já venceu.

**[Acessar o sistema](https://debittrack.luizhenriquedev.com)** · Next.js 16 · TypeScript · PostgreSQL · Prisma 7 · Auth.js

![Visão geral do DebtTrack, com o total a receber, os atrasos e o que vence nos próximos dias](docs/images/visao-geral.png)

<sub>Todas as imagens usam dados fictícios.</sub>

> **In English:** DebtTrack helps people who lend money keep track of who owes them, how much is left and what is overdue. It splits each debt into installments, records partial payments and prepares the reminder to send over WhatsApp, as an image or as a PDF. The app is live and its interface is in Portuguese.

## O problema

Quem empresta dinheiro costuma perder o controle. As parcelas ficam na memória ou em anotações soltas, e cobrar alguém exige somar tudo à mão.

## O que ele faz

- **Divide o débito em parcelas**, com o vencimento de cada mês já calculado.
- **Registra pagamentos**, totais ou parciais, com histórico e opção de desfazer.
- **Mostra o que pede atenção**: parcelas em atraso, vencimentos da semana e saldo de cada devedor.
- **Monta a cobrança pronta**, para enviar pelo WhatsApp, copiar, compartilhar como imagem ou salvar em PDF.
- **Gera relatórios** por mês e por devedor.
- **Dá um link para cada devedor** acompanhar as próprias dívidas, sem login e só para leitura. Dá para trocar ou desativar o link quando quiser.
- **Funciona bem no celular**, com o menu numa barra no rodapé.

| Cobranças do mês | No celular |
| --- | --- |
| ![Cobranças do mês, com a mensagem de cada devedor](docs/images/cobrancas.png) | ![Visão geral e cobranças na tela do celular](docs/images/celular.png) |

## Como foi feito

```mermaid
flowchart LR
  A["Telas<br/>React"] --> B["Server actions<br/>sessão e validação com Zod"]
  B --> C["Serviços<br/>regras de negócio"]
  C --> D["Cálculos<br/>parcelas, cobranças e relatórios"]
  C --> E[("PostgreSQL<br/>Prisma")]
```

As telas não acessam o banco. Elas chamam server actions, que conferem a sessão e os dados e passam o trabalho para uma camada de serviços. Os cálculos ficam em módulos separados, sem tela nem banco, e por isso são fáceis de testar.

### Decisões técnicas

- **Dois pagamentos ao mesmo tempo não passam do valor da parcela.** O registro roda numa transação que trava a parcela (`SELECT … FOR UPDATE`) antes de somar o que já foi pago. ([payment.service.ts](src/core/payment/payment.service.ts))
- **O atraso é calculado na leitura, não gravado.** Assim o status nunca fica desatualizado e não depende de rotina agendada. ([installment-status.ts](src/core/installment/installment-status.ts))
- **A soma das parcelas sempre bate com o total.** Os centavos que sobram da divisão entram na última parcela, e o dia 31 vira o último dia nos meses mais curtos. ([installment-calculator.ts](src/core/debit/installment-calculator.ts))
- **Cada pessoa só mexe no que é seu.** Antes de registrar ou desfazer um pagamento, o servidor confere de quem é a parcela.
- **Sessão em JWT**, para não consultar o banco a cada requisição. Os motivos e as consequências estão no [ADR 0001](docs/adr/0001-authentication-strategy.md).

### Tecnologias

| Parte | Ferramentas |
| --- | --- |
| Interface | Next.js 16 (App Router), React 19, Tailwind CSS 4, React Hook Form |
| Dados | PostgreSQL, Prisma 7 |
| Autenticação | Auth.js com e-mail e senha |
| Validação | Zod |
| Testes | Jest, com GitHub Actions a cada mudança |
| Hospedagem | Vercel |

## Rodar no seu computador

Você precisa de [Node.js](https://nodejs.org/) 22.12 ou mais novo, [pnpm](https://pnpm.io/) e [Docker](https://www.docker.com/) (ou um PostgreSQL já instalado).

1. Instale as dependências e suba um banco local:

   ```bash
   pnpm install
   docker run --name debttrack-db -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=debttrack -p 5432:5432 -d postgres:17
   ```

2. Copie o arquivo de variáveis com `cp .env.example .env` e preencha:

   | Variável | Valor |
   | --- | --- |
   | `DATABASE_URL` | `postgresql://postgres:postgres@localhost:5432/debttrack` |
   | `AUTH_SECRET` | um texto aleatório, como o que `openssl rand -hex 32` gera |
   | `AUTH_URL` | `http://localhost:3000` |

3. Crie as tabelas e inicie o sistema:

   ```bash
   pnpm exec prisma generate
   pnpm exec prisma migrate deploy
   pnpm dev
   ```

4. Abra [localhost:3000](http://localhost:3000) e crie sua conta.

Para começar com dados de exemplo, rode `node prisma/seed-test-account.mjs`. Ele cria uma conta de teste com devedores, parcelas e pagamentos, e guarda o e-mail e a senha em `.env.test.local`.

### Outros comandos

| Comando | O que faz |
| --- | --- |
| `pnpm test` | Roda os testes |
| `pnpm lint` | Analisa o código com ESLint |
| `pnpm build` | Gera o Prisma Client e a versão de produção |
| `pnpm start` | Inicia a versão de produção |
| `pnpm exec prisma migrate dev` | Cria uma migração depois de mudar o [schema](src/prisma/schema.prisma) |

## Publicar na Vercel

1. Crie um banco PostgreSQL de produção.
2. Em **Settings → Environment Variables**, defina `DATABASE_URL` e `AUTH_SECRET`.
3. Aplique as migrações nesse banco antes de cada publicação que mude o schema:

   ```bash
   DATABASE_URL="<url-de-producao>" pnpm exec prisma migrate deploy
   ```

4. Publique. O `pnpm build` já gera o Prisma Client.

---

Feito por [Luiz Henrique](https://portfolio.luizhenriquedev.com).
