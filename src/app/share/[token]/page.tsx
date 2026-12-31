import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { InstallmentStatus } from "@prisma/client";
import {
    getDebtorStatementByToken,
    type DebtorStatementView,
} from "@/core/debtor/debtor-share.service";
import {
    filterDebitsByMonth,
    getStatementMonths,
    getUpcomingMonths,
} from "@/core/debtor/debtor-statement-months";
import { StatementMonthSelect } from "@/components/debtor/statement-month-select";
import {
    cn,
    formatCurrency,
    formatDateShortPt,
    formatMonthPt,
    getTodayDateKey,
} from "@/lib/utils";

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

const ALL_MONTHS = "todos";

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

type StatementDebit = DebtorStatementView["debits"][number];

function InstallmentList({ debit }: { debit: StatementDebit }) {
    return (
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
    );
}

// Com um mês selecionado, `debit` traz só as parcelas dele e `fullDebit`, o
// débito inteiro, para o devedor não perder de vista o que já pagou e o que falta.
function DebitSection({ debit, fullDebit }: { debit: StatementDebit; fullDebit?: StatementDebit }) {
    const { installments, remaining, total } = fullDebit ?? debit;
    const paidCount = installments.filter((item) => item.status === "PAID").length;

    return (
        <section className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <h2 className="font-semibold text-zinc-900 dark:text-zinc-50">{debit.description}</h2>
                <p className="text-sm tabular-nums text-zinc-600 dark:text-zinc-400">
                    {remaining > 0
                        ? `Falta ${formatCurrency(remaining)} de ${formatCurrency(total)}`
                        : `Quitado · ${formatCurrency(total)}`}
                </p>
            </div>
            <InstallmentList debit={debit} />
            {fullDebit ? (
                <details className="border-t border-zinc-200 pt-3 dark:border-zinc-800">
                    <summary className="cursor-pointer text-sm text-zinc-600 dark:text-zinc-400">
                        {paidCount} de {installments.length} parcelas pagas · ver todas
                    </summary>
                    <InstallmentList debit={fullDebit} />
                </details>
            ) : null}
        </section>
    );
}

export default async function SharedDebtsPage({
    params,
    searchParams,
}: {
    params: Promise<{ token: string }>;
    searchParams: Promise<{ mes?: string | string[] }>;
}) {
    const { token } = await params;
    const { mes } = await searchParams;
    const statement = await getDebtorStatementByToken(token);

    if (!statement) notFound();

    const path = `/share/${token}`;
    const { months, previousOverdue } = getUpcomingMonths(
        getStatementMonths(statement.debits),
        getTodayDateKey().slice(0, 7),
    );
    // Sem mês na URL, ou com um que não está na lista, abre no mês atual.
    const selected =
        mes === ALL_MONTHS ? null : (months.find((item) => item.month === mes) ?? months[0]);
    const debits = selected
        ? filterDebitsByMonth(statement.debits, selected.month)
        : statement.debits;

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
                    <section className="flex flex-col gap-4 rounded-xl border border-zinc-200 bg-white p-5 shadow-sm sm:flex-row sm:items-end sm:justify-between dark:border-zinc-800 dark:bg-zinc-900">
                        <div className="sm:w-64">
                            <StatementMonthSelect
                                path={path}
                                value={selected?.month ?? ALL_MONTHS}
                                options={[
                                    { value: ALL_MONTHS, label: "Todos" },
                                    ...months.map(({ month }) => ({
                                        value: month,
                                        label: capitalize(formatMonthPt(month, "long")),
                                    })),
                                ]}
                            />
                        </div>
                        <p className="sm:text-right">
                            <span className="block text-sm text-zinc-600 dark:text-zinc-400">
                                {selected
                                    ? `A pagar em ${formatMonthPt(selected.month, "long")}`
                                    : "A pagar no total"}
                            </span>
                            <span className="text-2xl font-semibold tabular-nums text-zinc-900 dark:text-zinc-50">
                                {formatCurrency((selected ?? statement.summary).remaining)}
                            </span>
                        </p>
                    </section>
                    {selected && previousOverdue > 0 ? (
                        <p className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
                            Você também tem {formatCurrency(previousOverdue)} em atraso de meses anteriores.{" "}
                            <Link
                                href={`${path}?mes=${ALL_MONTHS}`}
                                scroll={false}
                                prefetch={false}
                                className="font-medium underline"
                            >
                                Ver todas as parcelas
                            </Link>
                        </p>
                    ) : null}
                    <div className="flex flex-col gap-4">
                        {debits.length === 0 ? (
                            <p className="rounded-xl border border-zinc-200 bg-zinc-50 p-8 text-center text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900/50 dark:text-zinc-400">
                                Nenhuma parcela neste mês.
                            </p>
                        ) : null}
                        {debits.map((debit) => (
                            <DebitSection
                                key={debit.id}
                                debit={debit}
                                fullDebit={
                                    selected
                                        ? statement.debits.find((item) => item.id === debit.id)
                                        : undefined
                                }
                            />
                        ))}
                    </div>
                </>
            )}
        </main>
    );
}
