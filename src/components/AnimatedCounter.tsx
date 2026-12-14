import { useEffect, useRef } from "react";
import { useInView, useMotionValue, useReducedMotion, useSpring } from "framer-motion";

export default function AnimatedCounter({ value, decimals = 0, className }: { value: number; decimals?: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const reduce = useReducedMotion();
  const mv = useMotionValue(0);
  const spring = useSpring(mv, { stiffness: 60, damping: 20 });

  useEffect(() => { if (inView) mv.set(value); }, [inView, value, mv]);
  useEffect(
    () => spring.on("change", (v) => { if (ref.current) ref.current.textContent = v.toFixed(decimals); }),
    [spring, decimals]
  );
  return <span ref={ref} className={className}>{(reduce ? value : 0).toFixed(decimals)}</span>;
}
