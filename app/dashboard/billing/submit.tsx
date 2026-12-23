"use client";

import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";

/** Stripe takes a second to open; show that the click registered. */
export function BillingSubmit({ children, variant = "primary", size = "lg" }: { children: React.ReactNode; variant?: "primary" | "secondary"; size?: "md" | "lg" }) {
  const { pending } = useFormStatus();
  return (
    <Button variant={variant} size={size} loading={pending}>
      {pending ? "Opening Stripe…" : children}
    </Button>
  );
}
