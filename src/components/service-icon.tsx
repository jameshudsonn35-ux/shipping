import { Boxes, Briefcase, FileText, Globe, Package, Plane, Ship, ShoppingCart, Truck } from "lucide-react";

const ICONS = { plane: Plane, globe: Globe, file: FileText, truck: Truck, boxes: Boxes, ship: Ship, package: Package, briefcase: Briefcase, cart: ShoppingCart };

export function ServiceIcon({ name, className = "size-7" }: { name: string; className?: string }) {
  const Icon = ICONS[name as keyof typeof ICONS] ?? Package;
  return <Icon className={className} strokeWidth={1.5} aria-hidden="true" />;
}
