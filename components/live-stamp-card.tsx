"use client";

import { useState, type ComponentProps } from "react";
import { StampCard } from "@/components/stamp-card";

/** The card on a customer's own page: a stamp that lands while they're looking at it plays its animation. */
export function LiveStampCard({ stamps, fresh = false, ...rest }: Omit<ComponentProps<typeof StampCard>, "justStamped"> & { /** The last stamp only just landed (they came here from earning it). */ fresh?: boolean }) {
  const [prev, setPrev] = useState(stamps);
  const [landed, setLanded] = useState<number | null>(fresh && stamps > 0 ? stamps - 1 : null);
  if (stamps !== prev) {
    setPrev(stamps);
    setLanded(stamps > prev ? stamps - 1 : null);
  }
  return <StampCard {...rest} stamps={stamps} justStamped={landed} />;
}
