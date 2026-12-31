import type { DebtorStatement } from "@/core/debtor/debtor-statement-calculator";
import {
  filterDebitsByMonth,
  getStatementMonths,
  getUpcomingMonths,
} from "@/core/debtor/debtor-statement-months";

type Debit = DebtorStatement["debits"][number];
type Installment = Debit["installments"][number];

function installment(
  installmentNumber: number,
  dueDate: string,
  amount: number,
  paid = 0,
  status: Installment["status"] = "PENDING",
): Installment {
  return {
    id: `${dueDate}-${installmentNumber}`,
    installmentNumber,
    dueDate: new Date(`${dueDate}T00:00:00.000Z`),
    amount,
    paid,
    remaining: Number((amount - paid).toFixed(2)),
    status,
  };
}

function debit(id: string, installments: Installment[]): Debit {
  return {
    id,
    description: `Débito ${id}`,
    installmentQty: installments.length,
    total: 999,
    paid: 999,
    remaining: 999,
    installments,
  };
}

const DEBITS = [
  debit("loan", [
    installment(1, "2026-11-10", 100, 100, "PAID"),
    installment(2, "2026-12-10", 100, 30, "OVERDUE"),
    installment(3, "2027-01-01", 100.1),
  ]),
  debit("phone", [installment(1, "2027-01-31", 50.2)]),
];

describe("getStatementMonths", () => {
  it("should add up every debit month by month, in order", () => {
    expect(getStatementMonths([...DEBITS].reverse())).toEqual([
      { month: "2026-11", total: 100, paid: 100, remaining: 0, isOverdue: false },
      { month: "2026-12", total: 100, paid: 30, remaining: 70, isOverdue: true },
      { month: "2027-01", total: 150.3, paid: 0, remaining: 150.3, isOverdue: false },
    ]);
  });

  it("should return nothing without debits", () => {
    expect(getStatementMonths([])).toEqual([]);
  });
});

describe("getUpcomingMonths", () => {
  const months = getStatementMonths(DEBITS);

  it("should list the current month onwards and sum what is late from before", () => {
    const upcoming = getUpcomingMonths(months, "2027-01");

    expect(upcoming.months.map((item) => item.month)).toEqual(["2027-01"]);
    expect(upcoming.previousOverdue).toBe(70);
  });

  it("should not count the current month as previous", () => {
    const upcoming = getUpcomingMonths(months, "2026-12");

    expect(upcoming.months.map((item) => item.month)).toEqual(["2026-12", "2027-01"]);
    expect(upcoming.previousOverdue).toBe(0);
  });

  it("should keep the current month even without installments", () => {
    expect(getUpcomingMonths(months, "2027-03").months).toEqual([
      { month: "2027-03", total: 0, paid: 0, remaining: 0, isOverdue: false },
    ]);
  });
});

describe("filterDebitsByMonth", () => {
  it("should keep the installments of the month and recompute the totals", () => {
    const [loan, ...others] = filterDebitsByMonth(DEBITS, "2026-12");

    expect(others).toEqual([]);
    expect(loan).toMatchObject({ id: "loan", installmentQty: 3, total: 100, paid: 30, remaining: 70 });
    expect(loan.installments.map((item) => item.installmentNumber)).toEqual([2]);
  });

  it("should include the first and the last day of the month", () => {
    expect(filterDebitsByMonth(DEBITS, "2027-01").map((item) => item.id)).toEqual(["loan", "phone"]);
  });
});
