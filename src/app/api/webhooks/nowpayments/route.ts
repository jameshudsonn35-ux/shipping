import { cryptoConfigured, handleCryptoWebhook } from "@/lib/services/payments";

export async function POST(request: Request) {
  if (!cryptoConfigured()) return Response.json({ error: "Crypto payments are not configured" }, { status: 503 });
  try {
    const valid = await handleCryptoWebhook(await request.text(), request.headers.get("x-nowpayments-sig"));
    return valid ? Response.json({ received: true }) : Response.json({ error: "Invalid signature" }, { status: 400 });
  } catch (error) {
    if (error instanceof SyntaxError) return Response.json({ error: "Invalid body" }, { status: 400 });
    console.error("crypto webhook failed", error);
    return Response.json({ error: "Processing failed" }, { status: 500 });
  }
}
