"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { rejectTransfer, verifyManualCrypto, verifyTransfer } from "@/app/actions/staff";

type ReviewPayment = {
  id: string;
  provider: "bank" | "manual_crypto";
  amount: string;
  currency: string;
  payerNote: string;
  transactionId: string | null;
  proofFileId: string | null;
  cryptoName: string | null;
  cryptoNetwork: string | null;
  cryptoQuoteAmount: string | null;
  cryptoQuoteCurrency: string | null;
  cryptoQuoteRate: string | null;
};

export function PaymentReview({ payment }: { payment: ReviewPayment }) {
  const { t } = useTranslation();
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const proofDialog = useRef<HTMLDialogElement>(null);
  const [approveState, approveAction, approvePending] = useActionState(
    payment.provider === "bank" ? verifyTransfer : verifyManualCrypto,
    null,
  );
  const [declineState, declineAction, declinePending] = useActionState(rejectTransfer, null);

  useEffect(() => {
    if (approveState?.ok || declineState?.ok) {
      dialog.current?.close();
      router.refresh();
    }
  }, [approveState, declineState, router]);

  return (
    <div className="space-y-4">
      {payment.provider === "bank" && payment.payerNote && (
        <p className="text-sm text-muted-deep">{t("Sending account")}: {payment.payerNote}</p>
      )}
      {payment.provider === "manual_crypto" && (
        <div className="rounded-control bg-cream p-3 text-sm">
          <p className="font-semibold">{payment.cryptoQuoteAmount} {payment.cryptoName}</p>
          <p className="text-muted-deep">{payment.cryptoNetwork || t("Network not specified")} · {payment.cryptoQuoteCurrency} {t("quote rate")} {payment.cryptoQuoteRate}</p>
          <p className="mt-2 break-all"><span className="font-medium">{t("Transaction ID")}:</span> {payment.transactionId || t("Not provided")}</p>
        </div>
      )}
      {payment.proofFileId ? (
        <>
          <button type="button" className="group flex items-center gap-3 text-left" onClick={() => proofDialog.current?.showModal()}>
            <Image src={`/api/files/${payment.proofFileId}`} alt={t("Payment proof thumbnail")} width={72} height={72} unoptimized className="size-[72px] rounded-control border border-sand object-cover" />
            <span className="link text-sm">{t("View payment proof")}</span>
          </button>
          <dialog ref={proofDialog} aria-label={t("Payment proof")} onClick={(event) => event.target === event.currentTarget && proofDialog.current?.close()} className="fixed inset-0 m-auto max-h-[90dvh] w-[min(94vw,760px)] max-w-none rounded-card bg-cream p-5 text-ink shadow-2xl backdrop:bg-ink/70">
            <div className="mb-4 flex items-center justify-between gap-4">
              <h2 className="font-display text-xl font-bold">{t("Payment proof")}</h2>
              <button type="button" className="btn btn-line btn-sm" onClick={() => proofDialog.current?.close()}>{t("Close")}</button>
            </div>
            <Image src={`/api/files/${payment.proofFileId}`} alt={t("Uploaded payment proof")} width={1400} height={1200} unoptimized className="mx-auto max-h-[75dvh] w-auto max-w-full rounded-control object-contain" />
          </dialog>
        </>
      ) : <p className="text-sm text-muted-deep">{t("No proof image was submitted.")}</p>}

      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-accent btn-sm" onClick={() => dialog.current?.showModal()}>{t("Review payment")}</button>
      </div>
      <dialog ref={dialog} aria-labelledby={`review-title-${payment.id}`} onClick={(event) => event.target === event.currentTarget && dialog.current?.close()} className="fixed inset-0 m-auto max-h-[90dvh] w-[min(94vw,560px)] max-w-none overflow-y-auto rounded-card bg-cream p-5 text-ink shadow-2xl backdrop:bg-ink/70 sm:p-7">
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-burnt-deep">{t(payment.provider === "bank" ? "Bank transfer" : "Manual cryptocurrency")}</p>
            <h2 id={`review-title-${payment.id}`} className="mt-1 font-display text-2xl font-bold">{t("Review payment")}</h2>
          </div>
          <button type="button" className="btn btn-line btn-sm" onClick={() => dialog.current?.close()}>{t("Close")}</button>
        </div>

        <form action={approveAction} className="space-y-4 border-b border-sand pb-5">
          <input type="hidden" name="paymentId" value={payment.id} />
          <label className="block text-sm font-medium" htmlFor={`received-${payment.id}`}>{t(payment.provider === "bank" ? "Amount received ({{currency}})" : "Verified fiat-equivalent received ({{currency}})", { currency: payment.currency })}</label>
          <input id={`received-${payment.id}`} name="received" inputMode="decimal" required defaultValue={payment.amount} aria-invalid={approveState?.errors?.received ? true : undefined} className="control" />
          {payment.provider === "bank" && (
            <div>
              <label className="mb-1.5 block text-sm font-medium" htmlFor={`statement-${payment.id}`}>{t("Bank statement reference")}</label>
              <input id={`statement-${payment.id}`} name="statementReference" required minLength={4} maxLength={120} className="control" />
            </div>
          )}
          <label className="flex items-start gap-2.5 text-sm">
            <input type="checkbox" name="confirmed" required className="mt-0.5 size-[18px] accent-burnt" />
            <span>{t(payment.provider === "bank" ? "I have seen this money in the company account." : "I verified the payment transaction on the specified network.")}</span>
          </label>
          {approveState?.message && <p role="alert" className="rounded-control border border-burnt/40 bg-burnt-wash px-3 py-2 text-sm text-burnt-deep">{t(approveState.message)}</p>}
          <button type="submit" disabled={approvePending} className="btn btn-accent w-full">{approvePending ? t("Verifying…") : t("Approve and record payment")}</button>
        </form>

        <form action={declineAction} className="mt-5 space-y-4">
          <input type="hidden" name="paymentId" value={payment.id} />
          <label className="block text-sm font-medium" htmlFor={`decline-reason-${payment.id}`}>{t("Reason sent to the payer")}</label>
          <input id={`decline-reason-${payment.id}`} name="reason" required maxLength={200} defaultValue={t("We could not verify this payment. Please contact support.")} className="control" />
          {declineState?.message && <p role="alert" className="rounded-control border border-burnt/40 bg-burnt-wash px-3 py-2 text-sm text-burnt-deep">{t(declineState.message)}</p>}
          <button type="submit" disabled={declinePending} className="btn btn-line w-full">{declinePending ? t("Declining…") : t("Decline payment and notify payer")}</button>
        </form>
      </dialog>
    </div>
  );
}
