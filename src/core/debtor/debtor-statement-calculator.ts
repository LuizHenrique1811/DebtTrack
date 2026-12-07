import { DebitStatus, InstallmentStatus, Prisma } from "@prisma/client";
import { getEffectiveStatus } from "@/core/installment/installment-status";
import { sumPayments } from "@/core/payment/payment-calculator";

const ZERO = new Prisma.Decimal(0);

export interface StatementDebit {
    id: string;
    description: string;
    installmentQty: number;
    status: DebitStatus;
    installments: {
        id: string;
        installmentNumber: number;
        amount: Prisma.Decimal;
        dueDate: Date;
        status: InstallmentStatus;
        payments: { amount: Prisma.Decimal }[];
    }[];
}

// Extrato que o devedor vê pelo link: só valores, vencimentos e situação.
// Débitos e parcelas cancelados ficam de fora, porque não são mais devidos.
export function buildDebtorStatement(debits: StatementDebit[], now = new Date()) {
    let remaining = ZERO;
    let overdue = ZERO;
    let paid = ZERO;
    let overdueCount = 0;

    const items = debits
        .filter((debit) => debit.status !== DebitStatus.CANCELLED)
        .map((debit) => {
            let debitTotal = ZERO;
            let debitPaid = ZERO;

            const installments = debit.installments
                .filter((installment) => installment.status !== InstallmentStatus.CANCELLED)
                .sort((a, b) => a.installmentNumber - b.installmentNumber)
                .map((installment) => {
                    const installmentPaid = sumPayments(installment.payments);
                    const installmentRemaining = Prisma.Decimal.max(
                        installment.amount.minus(installmentPaid),
                        ZERO,
                    );
                    const status = installmentRemaining.greaterThan(0)
                        ? getEffectiveStatus(installment, now)
                        : InstallmentStatus.PAID;

                    if (status === InstallmentStatus.OVERDUE) {
                        overdue = overdue.plus(installmentRemaining);
                        overdueCount += 1;
                    }

                    debitTotal = debitTotal.plus(installment.amount);
                    debitPaid = debitPaid.plus(installmentPaid);

                    return {
                        id: installment.id,
                        installmentNumber: installment.installmentNumber,
                        dueDate: installment.dueDate,
                        amount: installment.amount.toNumber(),
                        paid: installmentPaid.toNumber(),
                        remaining: installmentRemaining.toNumber(),
                        status,
                    };
                });

            const debitRemaining = installments.reduce(
                (total, installment) => total.plus(installment.remaining),
                ZERO,
            );

            remaining = remaining.plus(debitRemaining);
            paid = paid.plus(debitPaid);

            return {
                id: debit.id,
                description: debit.description,
                installmentQty: debit.installmentQty,
                total: debitTotal.toNumber(),
                paid: debitPaid.toNumber(),
                remaining: debitRemaining.toNumber(),
                installments,
            };
        });

    // Quem ainda tem saldo aparece primeiro; a ordem original vale no empate.
    const sorted = [...items].sort(
        (a, b) => Number(b.remaining > 0) - Number(a.remaining > 0),
    );

    return {
        summary: {
            remaining: remaining.toNumber(),
            overdue: overdue.toNumber(),
            paid: paid.toNumber(),
            overdueCount,
        },
        debits: sorted,
    };
}

export type DebtorStatement = ReturnType<typeof buildDebtorStatement>;
