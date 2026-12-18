import { redirect } from "next/navigation";

// Checkout starts from the cart and continues on Stripe's payment page
export default function CheckoutPage() {
  redirect("/handlekurv");
}
