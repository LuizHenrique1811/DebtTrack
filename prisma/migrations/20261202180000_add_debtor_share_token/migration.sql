-- Link público para o devedor acompanhar as próprias dívidas.
-- O token é aleatório e único; nulo quando o link está desativado.
ALTER TABLE "Debtor" ADD COLUMN "shareToken" TEXT;

CREATE UNIQUE INDEX "Debtor_shareToken_key" ON "Debtor"("shareToken");
