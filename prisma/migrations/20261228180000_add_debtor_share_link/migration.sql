-- Link público para o devedor acompanhar as próprias dívidas.
-- Fica em tabela própria: enquanto esta migration não for aplicada, só o link
-- falha, e as consultas de devedores e débitos continuam funcionando.
CREATE TABLE "DebtorShareLink" (
    "debtorId" TEXT NOT NULL,
    "token" TEXT NOT NULL,

    CONSTRAINT "DebtorShareLink_pkey" PRIMARY KEY ("debtorId")
);

CREATE UNIQUE INDEX "DebtorShareLink_token_key" ON "DebtorShareLink"("token");

ALTER TABLE "DebtorShareLink" ADD CONSTRAINT "DebtorShareLink_debtorId_fkey" FOREIGN KEY ("debtorId") REFERENCES "Debtor"("id") ON DELETE CASCADE ON UPDATE CASCADE;
