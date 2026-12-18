import { cn } from "@/lib/utils";
import { orderStatus, type Order } from "@/plugins/shop/api/orders";

const TONES = {
  waiting: "bg-secondary text-foreground/70",
  todo: "bg-[#F6F0E6] text-[#6B5235]",
  done: "bg-[#EFF3EC] text-[#4C5F44]",
  cancelled: "bg-[#F7EEEB] text-[#7A4A42]",
};

export default function OrderStatusBadge({
  order,
  audience = "admin",
  className,
}: {
  order: Pick<Order, "status" | "paidAt" | "shippingMethod">;
  audience?: "admin" | "customer";
  className?: string;
}) {
  const { label, tone } = orderStatus(order, audience);
  return <span className={cn("inline-flex rounded-full px-2.5 py-0.5 text-xs whitespace-nowrap", TONES[tone], className)}>{label}</span>;
}
