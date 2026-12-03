import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { buildDebtorStatement } from "@/core/debtor/debtor-statement-calculator";

// 32 bytes aleatórios em base64url: 43 caracteres, impossíveis de adivinhar.
const TOKEN_BYTES = 32;
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export function generateShareToken() {
    return randomBytes(TOKEN_BYTES).toString("base64url");
}

export function isShareToken(token: string) {
    return TOKEN_PATTERN.test(token);
}

// `undefined` quando o devedor não existe ou é de outro usuário;
// `null` quando existe mas está sem link ativo.
export async function getDebtorShareToken(userId: string, debtorId: string) {
    const debtor = await prisma.debtor.findFirst({
        where: { id: debtorId, userId },
        select: { shareToken: true },
    });

    return debtor ? debtor.shareToken : undefined;
}

// Gera um token novo. Se o devedor já tinha link, o anterior para de funcionar.
export async function createDebtorShareToken(userId: string, debtorId: string) {
    const debtor = await prisma.debtor.update({
        where: { id: debtorId, userId },
        data: { shareToken: generateShareToken() },
        select: { shareToken: true },
    });

    return debtor.shareToken;
}

export async function revokeDebtorShareToken(userId: string, debtorId: string) {
    await prisma.debtor.update({
        where: { id: debtorId, userId },
        data: { shareToken: null },
    });
}

// Leitura pública pelo link: o token é a única chave, e só devolve as dívidas
// do devedor dono do token, sem email, telefone ou dados de outros devedores.
export async function getDebtorStatementByToken(token: string, now = new Date()) {
    if (!isShareToken(token)) return null;

    const debtor = await prisma.debtor.findUnique({
        where: { shareToken: token },
        select: {
            name: true,
            user: { select: { name: true } },
            debts: {
                select: {
                    id: true,
                    description: true,
                    installmentQty: true,
                    status: true,
                    installments: {
                        select: {
                            id: true,
                            installmentNumber: true,
                            amount: true,
                            dueDate: true,
                            status: true,
                            payments: { select: { amount: true } },
                        },
                    },
                },
                orderBy: { createdAt: "asc" },
            },
        },
    });

    if (!debtor) return null;

    return {
        debtorName: debtor.name,
        creditorName: debtor.user.name,
        ...buildDebtorStatement(debtor.debts, now),
    };
}

export type DebtorStatementView = NonNullable<Awaited<ReturnType<typeof getDebtorStatementByToken>>>;
