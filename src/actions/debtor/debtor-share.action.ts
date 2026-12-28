"use server";

import { getCurrentUser } from "@/core/auth/current-user.service";
import {
  createDebtorShareToken,
  getDebtorShareToken,
  revokeDebtorShareToken,
} from "@/core/debtor/debtor-share.service";

// As actions devolvem só o token: o endereço completo é montado no navegador,
// com a origem que o usuário está usando.

export async function getDebtorShareLinkAction(debtorId: string) {
  const user = await getCurrentUser();
  if (!user) {
    return {
      error: "Usuário não encontrado",
    };
  }

  try {
    const token = await getDebtorShareToken(user.id, debtorId);
    if (token === undefined) {
      return {
        error: "Devedor não encontrado",
      };
    }

    return {
      success: true,
      token,
    };
  } catch {
    return {
      error: "Erro ao buscar o link",
    };
  }
}

export async function createDebtorShareLinkAction(debtorId: string) {
  const user = await getCurrentUser();
  if (!user) {
    return {
      error: "Usuário não encontrado",
    };
  }

  try {
    const token = await createDebtorShareToken(user.id, debtorId);
    if (token === undefined) {
      return {
        error: "Devedor não encontrado",
      };
    }

    return {
      success: true,
      token,
    };
  } catch {
    return {
      error: "Erro ao gerar o link",
    };
  }
}

export async function revokeDebtorShareLinkAction(debtorId: string) {
  const user = await getCurrentUser();
  if (!user) {
    return {
      error: "Usuário não encontrado",
    };
  }

  try {
    await revokeDebtorShareToken(user.id, debtorId);
    return {
      success: true,
      token: null,
    };
  } catch {
    return {
      error: "Erro ao desativar o link",
    };
  }
}
