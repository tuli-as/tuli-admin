// The address a business's Stripe webhook was set up with before it moved here, so the
// endpoint in its Stripe dashboard keeps working after the move. Same handler as /api/webhook.
export { POST } from "../../webhook/route";
