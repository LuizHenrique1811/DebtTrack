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
        select: { shareLink: { select: { token: true } } },
    });

    return debtor ? (debtor.shareLink?.token ?? null) : undefined;
}

// Gera um token novo. Se o devedor já tinha link, o anterior para de funcionar.
// `undefined` quando o devedor não existe ou é de outro usuário.
export async function createDebtorShareToken(userId: string, debtorId: string) {
    const debtor = await prisma.debtor.findFirst({
        where: { id: debtorId, userId },
        select: { id: true },
    });
    if (!debtor) return undefined;

    const token = generateShareToken();
    await prisma.debtorShareLink.upsert({
        where: { debtorId },
        create: { debtorId, token },
        update: { token },
    });

    return token;
}

export async function revokeDebtorShareToken(userId: string, debtorId: string) {
    await prisma.debtorShareLink.deleteMany({
        where: { debtorId, debtor: { userId } },
    });
}

// Leitura pública pelo link: o token é a única chave, e só devolve as dívidas
// do devedor dono do token, sem email, telefone ou dados de outros devedores.
export async function getDebtorStatementByToken(token: string, now = new Date()) {
    if (!isShareToken(token)) return null;

    const link = await prisma.debtorShareLink.findUnique({
        where: { token },
        select: {
            debtor: {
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
            },
        },
    });

    if (!link) return null;

    const { debtor } = link;

    return {
        debtorName: debtor.name,
        creditorName: debtor.user.name,
        ...buildDebtorStatement(debtor.debts, now),
    };
}

export type DebtorStatementView = NonNullable<Awaited<ReturnType<typeof getDebtorStatementByToken>>>;
