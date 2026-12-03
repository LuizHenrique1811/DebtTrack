import { Prisma } from "@prisma/client";
import {
  createDebtorShareLinkAction,
  getDebtorShareLinkAction,
  revokeDebtorShareLinkAction,
} from "@/actions/debtor/debtor-share.action";
import {
  generateShareToken,
  getDebtorStatementByToken,
  isShareToken,
} from "@/core/debtor/debtor-share.service";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";

const MOCK_USER_ID = "mock-user-id";
const MOCK_DEBTOR_ID = "mock-debtor-id";
const VALID_TOKEN = "a".repeat(43);

jest.mock("@/auth", () => ({
  auth: jest.fn(),
  signIn: jest.fn(),
  signOut: jest.fn(),
  handlers: { GET: jest.fn(), POST: jest.fn() },
}));

jest.mock("@/lib/prisma", () => ({
  prisma: {
    debtor: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
  },
}));

describe("share token", () => {
  it("should be random and hard to guess", () => {
    const tokens = new Set(Array.from({ length: 50 }, () => generateShareToken()));

    expect(tokens.size).toBe(50);
    for (const token of tokens) {
      expect(isShareToken(token)).toBe(true);
    }
  });

  it("should reject anything that is not a token", () => {
    expect(isShareToken(MOCK_DEBTOR_ID)).toBe(false);
    expect(isShareToken("")).toBe(false);
    expect(isShareToken(`${VALID_TOKEN}a`)).toBe(false);
    expect(isShareToken(`${"a".repeat(42)}/`)).toBe(false);
  });
});

describe("Debtor share link actions", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (auth as jest.Mock).mockResolvedValue({ user: { id: MOCK_USER_ID } });
  });

  describe("without a session", () => {
    beforeEach(() => {
      (auth as jest.Mock).mockResolvedValue(null);
    });

    it("should not read, create or revoke a link", async () => {
      const results = await Promise.all([
        getDebtorShareLinkAction(MOCK_DEBTOR_ID),
        createDebtorShareLinkAction(MOCK_DEBTOR_ID),
        revokeDebtorShareLinkAction(MOCK_DEBTOR_ID),
      ]);

      for (const result of results) {
        expect(result.error).toBe("Usuário não encontrado");
      }
      expect(prisma.debtor.findFirst).not.toHaveBeenCalled();
      expect(prisma.debtor.update).not.toHaveBeenCalled();
    });
  });

  describe("with a session", () => {
    it("should only read the link of the current user's debtor", async () => {
      (prisma.debtor.findFirst as jest.Mock).mockResolvedValue({ shareToken: VALID_TOKEN });

      const result = await getDebtorShareLinkAction(MOCK_DEBTOR_ID);

      expect(result.token).toBe(VALID_TOKEN);
      expect(prisma.debtor.findFirst).toHaveBeenCalledWith({
        where: { id: MOCK_DEBTOR_ID, userId: MOCK_USER_ID },
        select: { shareToken: true },
      });
    });

    it("should tell a debtor without a link from a missing debtor", async () => {
      (prisma.debtor.findFirst as jest.Mock).mockResolvedValueOnce({ shareToken: null });
      const withoutLink = await getDebtorShareLinkAction(MOCK_DEBTOR_ID);

      (prisma.debtor.findFirst as jest.Mock).mockResolvedValueOnce(null);
      const missing = await getDebtorShareLinkAction(MOCK_DEBTOR_ID);

      expect(withoutLink).toEqual({ success: true, token: null });
      expect(missing.error).toBe("Devedor não encontrado");
    });

    it("should create a new random token for the current user's debtor", async () => {
      (prisma.debtor.update as jest.Mock).mockImplementation(({ data }) =>
        Promise.resolve({ shareToken: data.shareToken }),
      );

      const result = await createDebtorShareLinkAction(MOCK_DEBTOR_ID);

      const call = (prisma.debtor.update as jest.Mock).mock.calls[0][0];
      expect(call.where).toEqual({ id: MOCK_DEBTOR_ID, userId: MOCK_USER_ID });
      expect(isShareToken(call.data.shareToken)).toBe(true);
      expect(result.token).toBe(call.data.shareToken);
    });

    it("should revoke the link of the current user's debtor", async () => {
      const result = await revokeDebtorShareLinkAction(MOCK_DEBTOR_ID);

      expect(result).toEqual({ success: true, token: null });
      expect(prisma.debtor.update).toHaveBeenCalledWith({
        where: { id: MOCK_DEBTOR_ID, userId: MOCK_USER_ID },
        data: { shareToken: null },
      });
    });

    it("should return an error when the debtor belongs to another user", async () => {
      (prisma.debtor.update as jest.Mock).mockRejectedValue(new Error("Record not found"));

      const created = await createDebtorShareLinkAction(MOCK_DEBTOR_ID);
      const revoked = await revokeDebtorShareLinkAction(MOCK_DEBTOR_ID);

      expect(created.error).toBe("Erro ao gerar o link");
      expect(revoked.error).toBe("Erro ao desativar o link");
    });
  });
});

describe("getDebtorStatementByToken", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("should not query the database for a malformed token", async () => {
    expect(await getDebtorStatementByToken(MOCK_DEBTOR_ID)).toBeNull();
    expect(prisma.debtor.findUnique).not.toHaveBeenCalled();
  });

  it("should return nothing for an unknown or revoked token", async () => {
    (prisma.debtor.findUnique as jest.Mock).mockResolvedValue(null);

    expect(await getDebtorStatementByToken(VALID_TOKEN)).toBeNull();
  });

  it("should look the debtor up by the token only, without contact details", async () => {
    (prisma.debtor.findUnique as jest.Mock).mockResolvedValue({
      name: "Maria",
      user: { name: "Luiz" },
      debts: [
        {
          id: "debit-id",
          description: "Empréstimo",
          installmentQty: 1,
          status: "ACTIVE",
          installments: [
            {
              id: "installment-id",
              installmentNumber: 1,
              amount: new Prisma.Decimal("100.00"),
              dueDate: new Date("2026-12-10T00:00:00.000Z"),
              status: "PENDING",
              payments: [],
            },
          ],
        },
      ],
    });

    const statement = await getDebtorStatementByToken(
      VALID_TOKEN,
      new Date("2026-11-15T15:00:00.000Z"),
    );

    const query = (prisma.debtor.findUnique as jest.Mock).mock.calls[0][0];
    expect(query.where).toEqual({ shareToken: VALID_TOKEN });
    expect(query.select).not.toHaveProperty("email");
    expect(query.select).not.toHaveProperty("phone");
    expect(query.select.user).toEqual({ select: { name: true } });
    expect(statement).toMatchObject({
      debtorName: "Maria",
      creditorName: "Luiz",
      summary: { remaining: 100, overdue: 0, paid: 0 },
    });
  });
});
