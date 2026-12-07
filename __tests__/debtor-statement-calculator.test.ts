import { Prisma } from "@prisma/client";
import {
  buildDebtorStatement,
  type StatementDebit,
} from "@/core/debtor/debtor-statement-calculator";

const NOW = new Date("2026-11-15T15:00:00.000Z");

function installment(
  installmentNumber: number,
  dueDate: string,
  amount: string,
  payments: string[] = [],
  status: StatementDebit["installments"][number]["status"] = "PENDING",
) {
  return {
    id: `installment-${installmentNumber}-${dueDate}`,
    installmentNumber,
    amount: new Prisma.Decimal(amount),
    dueDate: new Date(`${dueDate}T00:00:00.000Z`),
    status,
    payments: payments.map((value) => ({ amount: new Prisma.Decimal(value) })),
  };
}

function debit(
  id: string,
  installments: StatementDebit["installments"],
  status: StatementDebit["status"] = "ACTIVE",
): StatementDebit {
  return {
    id,
    description: `Débito ${id}`,
    installmentQty: installments.length,
    status,
    installments,
  };
}

describe("buildDebtorStatement", () => {
  it("should sum what is open, overdue and already paid", () => {
    const statement = buildDebtorStatement(
      [
        debit("loan", [
          installment(1, "2026-09-10", "100.00", ["100.00"], "PAID"),
          installment(2, "2026-10-10", "100.00", ["40.00"], "PARTIALLY_PAID"),
          installment(3, "2026-11-20", "100.00"),
        ]),
      ],
      NOW,
    );

    expect(statement.summary).toEqual({
      remaining: 160,
      overdue: 60,
      paid: 140,
      overdueCount: 1,
    });
    expect(statement.debits[0]).toMatchObject({ total: 300, paid: 140, remaining: 160 });
    expect(statement.debits[0].installments.map((item) => item.status)).toEqual([
      "PAID",
      "OVERDUE",
      "PENDING",
    ]);
  });

  it("should leave out cancelled debits and installments", () => {
    const statement = buildDebtorStatement(
      [
        debit("cancelled", [installment(1, "2026-10-10", "500.00")], "CANCELLED"),
        debit("active", [
          installment(1, "2026-12-10", "80.00"),
          installment(2, "2027-01-10", "80.00", [], "CANCELLED"),
        ]),
      ],
      NOW,
    );

    expect(statement.debits.map((item) => item.id)).toEqual(["active"]);
    expect(statement.debits[0].installments).toHaveLength(1);
    expect(statement.summary.remaining).toBe(80);
  });

  it("should treat a fully paid installment as paid even if its status was not updated", () => {
    const statement = buildDebtorStatement(
      [debit("loan", [installment(1, "2026-10-10", "50.00", ["50.00"], "PENDING")])],
      NOW,
    );

    expect(statement.debits[0].installments[0]).toMatchObject({ status: "PAID", remaining: 0 });
    expect(statement.summary.overdue).toBe(0);
  });

  it("should list debits with something left to pay first", () => {
    const statement = buildDebtorStatement(
      [
        debit("paid", [installment(1, "2026-08-10", "30.00", ["30.00"], "PAID")]),
        debit("open", [installment(1, "2026-12-10", "30.00")]),
      ],
      NOW,
    );

    expect(statement.debits.map((item) => item.id)).toEqual(["open", "paid"]);
  });

  it("should order installments by number", () => {
    const statement = buildDebtorStatement(
      [
        debit("loan", [
          installment(2, "2026-12-10", "10.00"),
          installment(1, "2026-11-10", "10.00"),
        ]),
      ],
      NOW,
    );

    expect(statement.debits[0].installments.map((item) => item.installmentNumber)).toEqual([1, 2]);
  });
});
