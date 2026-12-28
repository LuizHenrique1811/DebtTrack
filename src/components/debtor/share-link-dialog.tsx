"use client";

import { useState, useTransition } from "react";
import { Check, Copy, Link2, Loader2, MessageCircle, RefreshCw, Unlink } from "lucide-react";
import {
    createDebtorShareLinkAction,
    getDebtorShareLinkAction,
    revokeDebtorShareLinkAction,
} from "@/actions/debtor/debtor-share.action";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { buildWhatsAppUrl } from "@/lib/whatsapp";

type ShareLinkResult = Awaited<ReturnType<typeof getDebtorShareLinkAction>>;

export function buildShareUrl(origin: string, token: string) {
    return `${origin}/share/${token}`;
}

function SharedLink({
    url,
    debtorName,
    debtorPhone,
}: {
    url: string;
    debtorName: string;
    debtorPhone: string | null;
}) {
    const [isCopied, setIsCopied] = useState(false);
    const [copyError, setCopyError] = useState<string>();
    const whatsAppUrl = buildWhatsAppUrl(
        debtorPhone,
        `Olá, ${debtorName}! Por este link você acompanha as dívidas registradas no seu nome: ${url}`,
    );

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(url);
            setCopyError(undefined);
            setIsCopied(true);
        } catch {
            setCopyError("Não foi possível copiar o link");
        }
    };

    return (
        <>
            <p className="break-all rounded-lg bg-zinc-800 p-3 font-mono text-sm text-zinc-200">{url}</p>
            <div className="flex flex-col gap-2 sm:flex-row">
                {whatsAppUrl ? (
                    <a
                        href={whatsAppUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="flex w-full items-center justify-center gap-2 rounded bg-green-600 p-2 font-medium text-white transition-colors hover:bg-green-700"
                    >
                        <MessageCircle className="h-4 w-4" />
                        Enviar no WhatsApp
                    </a>
                ) : null}
                <Button type="button" variant="gray" onClick={copy}>
                    {isCopied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    {isCopied ? "Copiado!" : "Copiar link"}
                </Button>
            </div>
            {copyError ? (
                <p role="alert" className="text-sm text-red-400">
                    {copyError}
                </p>
            ) : null}
        </>
    );
}

export function ShareLinkDialog({
    debtorId,
    debtorName,
    debtorPhone,
}: {
    debtorId: string;
    debtorName: string;
    debtorPhone: string | null;
}) {
    // `undefined` enquanto carrega; `null` quando o devedor está sem link ativo.
    const [token, setToken] = useState<string | null>();
    const [error, setError] = useState<string>();
    const [isPending, startTransition] = useTransition();

    // Um erro mantém o link que já estava na tela.
    const run = (action: () => Promise<ShareLinkResult>) => {
        setError(undefined);
        startTransition(async () => {
            const result = await action();
            if (result.error) {
                setError(result.error);
                return;
            }
            setToken(result.token ?? null);
        });
    };

    // Busca ao abrir para mostrar o link atual, mesmo que tenha mudado em outra aba.
    const load = (isOpen: boolean) => {
        if (!isOpen) return;

        setToken(undefined);
        run(() => getDebtorShareLinkAction(debtorId));
    };

    const url = token ? buildShareUrl(window.location.origin, token) : null;

    return (
        <Dialog onOpenChange={load}>
            <DialogTrigger asChild>
                <button
                    type="button"
                    aria-label={`Link de acompanhamento de ${debtorName}`}
                    title="Link de acompanhamento"
                    className="rounded-md p-2.5 text-zinc-600 transition-colors hover:text-emerald-600 md:p-1 dark:text-zinc-400 dark:hover:text-emerald-400"
                >
                    <Link2 className="h-4 w-4" />
                </button>
            </DialogTrigger>
            <DialogContent className="max-w-md" aria-describedby={undefined}>
                <DialogTitle className="pr-6 leading-snug">Link de {debtorName}</DialogTitle>
                <p className="text-sm text-zinc-400">
                    Quem abrir este link vê só as dívidas de {debtorName}, sem poder alterar nada.
                </p>
                {error ? (
                    <p role="alert" className="text-sm text-red-400">
                        {error}
                    </p>
                ) : null}
                {token === undefined ? (
                    error ? null : (
                        <p className="flex items-center gap-2 text-sm text-zinc-400">
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Buscando link...
                        </p>
                    )
                ) : url ? (
                    <>
                        <SharedLink key={url} url={url} debtorName={debtorName} debtorPhone={debtorPhone} />
                        <div className="flex flex-col gap-2 border-t border-zinc-800 pt-4 sm:flex-row">
                            <Button
                                type="button"
                                variant="gray"
                                isLoading={isPending}
                                loadingText="Aguarde..."
                                onClick={() => run(() => createDebtorShareLinkAction(debtorId))}
                                className="text-sm"
                            >
                                <RefreshCw className="h-4 w-4" />
                                Gerar novo link
                            </Button>
                            <Button
                                type="button"
                                variant="red"
                                isLoading={isPending}
                                loadingText="Aguarde..."
                                onClick={() => run(() => revokeDebtorShareLinkAction(debtorId))}
                                className="text-sm"
                            >
                                <Unlink className="h-4 w-4" />
                                Desativar link
                            </Button>
                        </div>
                        <p className="text-xs text-zinc-500">
                            Gerar um novo link ou desativar faz o link atual parar de funcionar.
                        </p>
                    </>
                ) : (
                    <Button
                        type="button"
                        isLoading={isPending}
                        loadingText="Gerando..."
                        onClick={() => run(() => createDebtorShareLinkAction(debtorId))}
                    >
                        <Link2 className="h-4 w-4" />
                        Gerar link
                    </Button>
                )}
            </DialogContent>
        </Dialog>
    );
}
