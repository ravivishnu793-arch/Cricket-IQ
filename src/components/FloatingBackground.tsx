import { motion, useReducedMotion } from "framer-motion";

const Ball = ({ size, x, y, dur }: { size: number; x: string; y: string; dur: number }) => {
  const reduce = useReducedMotion();
  return (
    <motion.svg width={size} height={size} viewBox="0 0 40 40" className="absolute text-primary/15" style={{ left: x, top: y }}
      animate={reduce ? undefined : { y: [0, -24, 0], rotate: [0, 20, 0] }} transition={{ duration: dur, repeat: Infinity, ease: "easeInOut" }}>
      <circle cx="20" cy="20" r="18" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M8 8 C16 16 16 24 8 32 M32 8 C24 16 24 24 32 32" fill="none" stroke="currentColor" strokeWidth="1.5" />
    </motion.svg>
  );
};

export default function FloatingBackground() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <Ball size={90} x="8%" y="18%" dur={7} />
      <Ball size={56} x="82%" y="12%" dur={9} />
      <Ball size={72} x="70%" y="62%" dur={8} />
      <Ball size={40} x="15%" y="70%" dur={6} />
    </div>
  );
}
