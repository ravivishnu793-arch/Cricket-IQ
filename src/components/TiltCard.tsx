import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "framer-motion";
import type { HTMLAttributes, ReactNode } from "react";

/** Trading-card tilt: rotateX/Y within ±8° following the pointer, spring-smoothed. */
export default function TiltCard({ children, className, onClick, ...rest }:
  { children: ReactNode; className?: string; onClick?: () => void } & Omit<HTMLAttributes<HTMLDivElement>, "onDrag" | "onAnimationStart" | "onDragStart" | "onDragEnd">) {
  const reduce = useReducedMotion();
  const mx = useMotionValue(0), my = useMotionValue(0);
  const rotateX = useSpring(useTransform(my, [-0.5, 0.5], [8, -8]), { stiffness: 200, damping: 20 });
  const rotateY = useSpring(useTransform(mx, [-0.5, 0.5], [-8, 8]), { stiffness: 200, damping: 20 });

  return (
    <motion.div
      {...rest}
      onClick={onClick}
      className={className}
      style={reduce ? undefined : { rotateX, rotateY, transformPerspective: 800 }}
      onMouseMove={(e) => {
        if (reduce) return;
        const r = e.currentTarget.getBoundingClientRect();
        mx.set((e.clientX - r.left) / r.width - 0.5);
        my.set((e.clientY - r.top) / r.height - 0.5);
      }}
      onMouseLeave={() => { mx.set(0); my.set(0); }}
    >
      {children}
    </motion.div>
  );
}
