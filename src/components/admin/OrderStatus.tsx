import { orderStatus, type Order } from "@/plugins/shop/api/orders";
import { StatusBadge } from "./page-kit";

// An order's status in the admin, in the shared colours (the customers' own pages use OrderStatusBadge)

const TONES = { waiting: "neutral", todo: "warn", done: "ok", cancelled: "danger" } as const;

export default function OrderStatus({ order }: { order: Pick<Order, "status" | "paidAt" | "shippingMethod"> }) {
  const { label, tone } = orderStatus(order, "admin");
  return <StatusBadge tone={TONES[tone]}>{label}</StatusBadge>;
}
