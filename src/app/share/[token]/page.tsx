import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { InstallmentStatus } from "@prisma/client";
import {
    getDebtorStatementByToken,
    type DebtorStatementView,
} from "@/core/debtor/debtor-share.service";
import { cn, formatCurrency, formatDateShortPt } from "@/lib/utils";

// Página pública: fica fora do proxy de login. O token na URL não deve vazar
// para outros sites (Referer) nem ser indexado por buscadores.
export const metadata: Metadata = {
    title: "Suas dívidas · DebtTrack",
    robots: { index: false, follow: false },
    referrer: "no-referrer",
};

const statusLabels: Record<InstallmentStatus, string> = {
    PENDING: "A vencer",
    PAID: "Paga",
    PARTIALLY_PAID: "Parcial",
    OVERDUE: "Atrasada",
    CANCELLED: "Cancelada",
};

const statusClassName: Record<InstallmentStatus, string> = {
    PENDING: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
    PAID: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300",
    PARTIALLY_PAID: "bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300",
    OVERDUE: "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300",
    CANCELLED: "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
};

function Summary({ summary }: { summary: DebtorStatementView["summary"] }) {
    const tiles = [
        { label: "Em aberto", value: formatCurrency(summary.remaining), isAlert: false },
        { label: "Em atraso", value: formatCurrency(summary.overdue), isAlert: summary.overdue > 0 },
        { label: "Já pago", value: formatCurrency(summary.paid), isAlert: false },
    ];

    return (
        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {tiles.map((tile) => (
                <div
                    key={tile.label}
                    className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
                >
                    <dt className="text-sm text-zinc-600 dark:text-zinc-400">{tile.label}</dt>
                    <dd
                        className={cn(
                            "mt-1 text-xl font-semibold tabular-nums",
                            tile.isAlert ? "text-red-600 dark:text-red-400" : "text-zinc-900 dark:text-zinc-50",
                        )}
                    >
                        {tile.value}
                    </dd>
                </div>
            ))}
        </dl>
    );
}

function DebitSection({ debit }: { debit: DebtorStatementView["debits"][number] }) {
    return (
        <section className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <h2 className="font-semibold text-zinc-900 dark:text-zinc-50">{debit.description}</h2>
                <p className="text-sm tabular-nums text-zinc-600 dark:text-zinc-400">
                    {debit.remaining > 0
                        ? `Falta ${formatCurrency(debit.remaining)} de ${formatCurrency(debit.total)}`
                        : `Quitado · ${formatCurrency(debit.total)}`}
                </p>
            </div>
            <ul className="mt-3">
                {debit.installments.map((installment) => (
                    <li
                        key={installment.id}
                        className="flex items-center gap-3 border-t border-zinc-200 py-2 text-sm dark:border-zinc-800"
                    >
                        <span className="w-12 shrink-0 tabular-nums text-zinc-600 dark:text-zinc-400">
                            {installment.installmentNumber}/{debit.installmentQty}
                        </span>
                        <span className="tabular-nums text-zinc-900 dark:text-zinc-50">
                            {formatDateShortPt(installment.dueDate)}
                        </span>
                        <span
                            className={cn(
                                "rounded-full px-2 py-0.5 text-xs font-medium",
                                statusClassName[installment.status],
                            )}
                        >
                            {statusLabels[installment.status]}
                        </span>
                        <span className="ml-auto text-right tabular-nums text-zinc-900 dark:text-zinc-50">
                            {formatCurrency(installment.remaining > 0 ? installment.remaining : installment.amount)}
                            {installment.paid > 0 && installment.remaining > 0 ? (
                                <span className="block text-xs text-zinc-500">
                                    de {formatCurrency(installment.amount)}
                                </span>
                            ) : null}
                        </span>
                    </li>
                ))}
            </ul>
        </section>
    );
}

export default async function SharedDebtsPage({ params }: { params: Promise<{ token: string }> }) {
    const { token } = await params;
    const statement = await getDebtorStatementByToken(token);

    if (!statement) notFound();

    const updatedAt = new Intl.DateTimeFormat("pt-BR", {
        dateStyle: "short",
        timeStyle: "short",
        timeZone: "America/Sao_Paulo",
    }).format(new Date());

    return (
        <main className="mx-auto flex min-h-dvh max-w-3xl flex-col gap-6 p-4 md:p-6">
            <header>
                <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50">
                    Olá, {statement.debtorName}
                </h1>
                <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                    Dívidas registradas por {statement.creditorName} no seu nome · atualizado em {updatedAt}
                </p>
            </header>

            {statement.debits.length === 0 ? (
                <p className="rounded-xl border border-zinc-200 bg-zinc-50 p-12 text-center text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900/50 dark:text-zinc-400">
                    Nenhuma dívida registrada no seu nome.
                </p>
            ) : (
                <>
                    <Summary summary={statement.summary} />
                    <div className="flex flex-col gap-4">
                        {statement.debits.map((debit) => (
                            <DebitSection key={debit.id} debit={debit} />
                        ))}
                    </div>
                </>
            )}
        </main>
    );
}
