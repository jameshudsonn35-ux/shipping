"use client";

import { useState } from "react";
import { useTranslation } from "react-i18next";
import Image from "next/image";
import { Bitcoin, Check, Copy, CreditCard, Landmark } from "lucide-react";
import { beginPayment } from "@/app/actions/public";
import { ActionForm, Input, Submit } from "./form";

type Method = "card" | "bank_transfer" | "crypto" | "crypto_manual";
type ManualCrypto = {
  name: string;
  network: string;
  walletAddress: string;
  invoiceCurrency: string;
  rate: string;
  decimals: number;
  cryptoAmount: string;
  qrDataUrl: string;
};
type Props = {
  token: string; amount: string; assets: string[];
  methods: { card: boolean; crypto: boolean; crypto_manual: boolean; bank_transfer: boolean; bankIsPlaceholder: boolean };
  demo: boolean;
  bank: { name: string; accountName: string; accountNumber: string; swift: string; reference: string };
  manualCrypto: ManualCrypto | null;
};

export function Checkout({ token, amount, methods, assets, bank, manualCrypto, demo }: Props) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const list: { key: Method; label: string; body: string; icon: typeof CreditCard }[] = [
    { key: "card", label: t("Debit or credit card"), body: t("Pay on Stripe’s secure page. We never see your card number."), icon: CreditCard },
    { key: "bank_transfer", label: t("Bank transfer"), body: t("Verified by our finance team once the money arrives."), icon: Landmark },
    { key: "crypto_manual", label: t("Manual cryptocurrency transfer"), body: t("Send to our wallet and submit the transaction ID or proof for review."), icon: Bitcoin },
    { key: "crypto", label: t("Automatic cryptocurrency checkout"), body: t("Pay on the processor’s page and wait for network confirmation."), icon: Bitcoin },
  ];
  const [method, setMethod] = useState<Method | null>(list.find((item) => methods[item.key])?.key ?? null);
  return (
    <ActionForm action={beginPayment} encType="multipart/form-data" className="space-y-5">
      <input type="hidden" name="token" value={token} />
      <fieldset className="space-y-2.5">
        <legend className="mb-3 font-display text-lg font-bold">{t("How would you like to pay?")}</legend>
        {list.map(({ key, label, body, icon: Icon }) => (
          <label key={key} className={`flex gap-4 rounded-card border bg-white p-4 transition sm:p-5 ${!methods[key] ? "opacity-60" : "cursor-pointer"} ${method === key ? "border-ink" : "border-sand"}`}>
            <input type="radio" name="method" value={key} checked={method === key} disabled={!methods[key]} onChange={() => setMethod(key)} className="mt-1 size-4 accent-burnt" />
            <span className="flex-1"><span className="block font-semibold">{label}</span><span className="block text-[15px] text-muted-deep">{methods[key] ? body : demo && key !== "bank_transfer" ? t("Card and cryptocurrency payments are switched off for demonstration shipments.") : t("Not available yet. This method has not been connected.")}</span></span>
            <Icon className="size-6 shrink-0" strokeWidth={1.5} aria-hidden="true" />
          </label>
        ))}
      </fieldset>
      {method === "bank_transfer" && (
        <div className="panel space-y-5 p-5 sm:p-6">
          {methods.bankIsPlaceholder && <p className="rounded-control bg-burnt-wash px-3.5 py-3 font-medium text-burnt-deep">{t("Do not send money. These are placeholder bank details until the company adds its own.")}</p>}
          <dl className="grid gap-4 sm:grid-cols-2">
            {([["Bank", bank.name], ["Account name", bank.accountName], ["Account number or IBAN", bank.accountNumber], ["SWIFT / BIC", bank.swift], ["Amount", amount], ["Transfer reference", bank.reference]] as const).filter(([, value]) => value).map(([label, value]) => <div key={label}><dt className="text-sm text-muted">{label}</dt><dd className="font-semibold break-words">{value}</dd></div>)}
          </dl>
          <p className="text-[15px] text-muted-deep">{t("Use the transfer reference exactly as shown, so we can match your payment.")}</p>
          <Input label={t("Name on the sending account")} name="note" hint={t("Helps finance find your transfer.")} />
          <Input label={t("Payment confirmation image")} name="proof" type="file" accept="image/png,image/jpeg" required hint={t("Upload a JPG or PNG up to 5 MB. We verify and re-encode it before saving.")} />
        </div>
      )}
      {method === "crypto_manual" && manualCrypto && (
        <section className="panel space-y-5 overflow-hidden p-5 sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-sm font-semibold uppercase tracking-wide text-burnt-deep">{t("Manual crypto payment")}</p>
              <h2 className="mt-1 font-display text-2xl font-bold">{manualCrypto.name}</h2>
              {manualCrypto.network && <p className="mt-1 text-muted-deep">{t("Network")}: <strong className="text-ink">{manualCrypto.network}</strong></p>}
            </div>
            <span className="rounded-full bg-moss-wash px-3 py-1 text-sm font-semibold text-moss">{t("Manual verification")}</span>
          </div>
          <div className="grid items-center gap-6 rounded-card border border-sand bg-white p-4 sm:grid-cols-[220px_1fr] sm:p-5">
            <div className="mx-auto rounded-control border border-sand bg-white p-2">
              <Image src={manualCrypto.qrDataUrl} alt={t("QR code for the {{name}} payment wallet", { name: manualCrypto.name })} width={200} height={200} unoptimized />
            </div>
            <div>
              <p className="text-sm text-muted">{t("Send exactly")}</p>
              <p className="mt-1 font-display text-3xl font-bold tabular-nums">{manualCrypto.cryptoAmount} <span className="text-xl">{manualCrypto.name}</span></p>
              <p className="mt-1 text-sm text-muted-deep">{t("Based on {{amount}} at {{rate}} {{coin}} per {{currency}}.", { amount, currency: manualCrypto.invoiceCurrency, rate: manualCrypto.rate, coin: manualCrypto.name })}</p>
              <p className="mt-3 text-sm font-semibold text-burnt-deep">{t("Only send on the network shown above. Funds sent on the wrong network may be lost.")}</p>
            </div>
          </div>
          <div className="rounded-card border border-sand bg-cream p-4">
            <p className="text-sm font-semibold">{t("Wallet address")}</p>
            <code className="mt-2 block break-all rounded-control bg-white px-3 py-3 text-sm">{manualCrypto.walletAddress}</code>
            <button
              type="button"
              className="btn btn-line btn-sm mt-3"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(manualCrypto.walletAddress);
                  setCopied(true);
                  setCopyError(false);
                } catch {
                  setCopied(false);
                  setCopyError(true);
                }
              }}
            >
              {copied ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
              {t(copied ? "Address copied" : "Copy wallet address")}
            </button>
            {copyError && <p role="status" className="mt-2 text-sm text-burnt-deep">{t("Could not copy automatically. Select and copy the wallet address above.")}</p>}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label={t("Blockchain transaction ID")} name="transactionId" maxLength={200} autoComplete="off" hint={t("Enter the transaction ID, or upload a payment confirmation image below.")} />
            <Input label={t("Payment confirmation image")} name="proof" type="file" accept="image/png,image/jpeg" hint={t("Optional if you entered a transaction ID. JPG or PNG, up to 5 MB.")} />
          </div>
          <p className="text-sm text-muted-deep">{t("Your payment is not marked paid by this submission. Finance will verify the transaction on the blockchain before approving it.")}</p>
        </section>
      )}
      {method === "crypto" && <p className="panel p-5 text-[15px]">{assets.length ? <>{t("Accepted")}: {assets.slice(0, 12).join(", ")}. </> : t("The processor lists the accepted assets and networks on its page. ")}{t("Send the exact amount on the network shown. An underpayment leaves a balance to pay.")}</p>}
      {method ? (
        <div className="sticky bottom-0 -mx-5 border-t border-sand bg-cream px-5 py-3 sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0">
          <Submit className="btn btn-accent min-h-[52px] w-full text-base">{method === "bank_transfer" ? t("I have sent the transfer") : method === "crypto_manual" ? t("Submit manual crypto payment") : t("Pay {{amount}}", { amount })}</Submit>
        </div>
      ) : <p className="rounded-control bg-burnt-wash px-4 py-3">{t("No payment method is connected yet. Contact support to pay this invoice.")}</p>}
    </ActionForm>
  );
}
