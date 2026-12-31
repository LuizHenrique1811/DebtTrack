"use client";

import { useOptimistic, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FilterSelect } from "@/components/ui/filter-select";

export function StatementMonthSelect({
    path,
    value,
    options,
}: {
    path: string;
    value: string;
    options: { value: string; label: string }[];
}) {
    const router = useRouter();
    const [, startTransition] = useTransition();
    // Mostra a escolha na hora, enquanto a página busca as parcelas do mês.
    const [selected, setSelected] = useOptimistic(value);

    const select = (month: string) => {
        startTransition(() => {
            setSelected(month);
            router.replace(`${path}?mes=${month}`, { scroll: false });
        });
    };

    return (
        <FilterSelect label="Mês" value={selected} onChange={select}>
            {options.map((option) => (
                <option key={option.value} value={option.value}>
                    {option.label}
                </option>
            ))}
        </FilterSelect>
    );
}
