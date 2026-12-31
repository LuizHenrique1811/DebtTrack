import { InstallmentStatus, Prisma } from "@prisma/client";
import type { DebtorStatement } from "@/core/debtor/debtor-statement-calculator";

type StatementItem = DebtorStatement["debits"][number];
type StatementInstallment = StatementItem["installments"][number];

const getMonthKey = (date: Date) => date.toISOString().slice(0, 7);

function sumInstallments(installments: StatementInstallment[]) {
    const sum = (field: "amount" | "paid" | "remaining") =>
        installments
            .reduce((total, item) => total.plus(item[field]), new Prisma.Decimal(0))
            .toNumber();

    return { total: sum("amount"), paid: sum("paid"), remaining: sum("remaining") };
}

// Quanto vence em cada mês, somando todos os débitos, do mais antigo ao mais novo.
export function getStatementMonths(debits: StatementItem[]) {
    const byMonth = new Map<string, StatementInstallment[]>();

    for (const installment of debits.flatMap((debit) => debit.installments)) {
        const month = getMonthKey(installment.dueDate);
        byMonth.set(month, [...(byMonth.get(month) ?? []), installment]);
    }

    return [...byMonth]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([month, installments]) => ({
            month,
            ...sumInstallments(installments),
            isOverdue: installments.some((item) => item.status === InstallmentStatus.OVERDUE),
        }));
}

export type StatementMonth = ReturnType<typeof getStatementMonths>[number];

// Só as parcelas do mês, com os totais de cada débito refeitos para ele.
export function filterDebitsByMonth(debits: StatementItem[], month: string): StatementItem[] {
    return debits
        .map((debit) => {
            const installments = debit.installments.filter(
                (item) => getMonthKey(item.dueDate) === month,
            );

            return { ...debit, ...sumInstallments(installments), installments };
        })
        .filter((debit) => debit.installments.length > 0);
}
