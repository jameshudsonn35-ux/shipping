import { handleStripeWebhook, stripeConfigured } from "@/lib/services/payments";

export async function POST(request: Request) {
  if (!stripeConfigured()) return Response.json({ error: "Card payments are not configured" }, { status: 503 });
  try {
    const valid = await handleStripeWebhook(await request.text(), request.headers.get("stripe-signature"));
    return valid ? Response.json({ received: true }) : Response.json({ error: "Invalid signature" }, { status: 400 });
  } catch (error) {
    console.error("stripe webhook failed", error);
    return Response.json({ error: "Processing failed" }, { status: 500 });
  }
}
