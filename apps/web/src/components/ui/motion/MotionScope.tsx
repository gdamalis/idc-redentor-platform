"use client";

import { domAnimation, LazyMotion } from "framer-motion";

interface MotionScopeProps {
  children: React.ReactNode;
}

// Provides the `domAnimation` feature set to every `m.*` component below it. `strict` makes a stray
// full `motion.*` component throw instead of silently shipping the larger bundle.
// See docs/architecture/bundle-size.md
export function MotionScope({ children }: MotionScopeProps) {
  return (
    <LazyMotion features={domAnimation} strict>
      {children}
    </LazyMotion>
  );
}
