import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';

export const SplashScreen: React.FC<{ onComplete: () => void }> = ({ onComplete }) => {
  const [phase, setPhase] = useState(1);

  useEffect(() => {
    const t1 = setTimeout(() => setPhase(2), 800);
    const t2 = setTimeout(() => setPhase(3), 1100);
    const t3 = setTimeout(() => setPhase(4), 1900);
    const t4 = setTimeout(onComplete, 2200);

    return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); clearTimeout(t4); };
  }, [onComplete]);

  return (
    <motion.div
      className="absolute inset-0 bg-[#0C0E12] z-50 flex flex-col items-center justify-center cursor-pointer"
      onClick={onComplete}
      animate={phase === 4 ? { scale: 1.1, opacity: 0 } : { scale: 1, opacity: 1 }}
      transition={{ duration: 0.3 }}
    >
      <div className="absolute inset-0 opacity-5 bg-[repeating-linear-gradient(45deg,transparent,transparent_10px,#fff_10px,#fff_20px)]" />

      <div className="relative z-10 w-32 h-32 mb-8">
        <motion.svg viewBox="0 0 100 100" className="w-full h-full drop-shadow-2xl">
          <motion.path
            d="M 10 50 L 50 10 L 90 50 M 20 50 L 20 90 L 80 90 L 80 50"
            fill="none"
            stroke="#F4F6F9"
            strokeWidth="4"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.8, ease: "easeInOut" }}
          />
          <motion.circle
            cx="50" cy="50" r="15"
            fill="none"
            stroke="#FF6B00"
            strokeWidth="6"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.8, delay: 0.2 }}
          />
        </motion.svg>

        {phase >= 2 && (
          <motion.div
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 320, damping: 20 }}
            className="absolute inset-0 flex items-center justify-center"
          >
            {/* Sparks */}
            {[...Array(12)].map((_, i) => (
              <motion.div
                key={i}
                className="absolute w-1.5 h-1.5 bg-accent-primary rounded-full"
                initial={{ x: 0, y: 0, opacity: 1 }}
                animate={{
                  x: (Math.random() - 0.5) * 200,
                  y: (Math.random() - 0.5) * 200 + 100,
                  opacity: 0,
                  scale: 0
                }}
                transition={{ duration: 0.6, ease: "easeOut" }}
              />
            ))}
          </motion.div>
        )}
      </div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={phase >= 3 ? { opacity: 1, y: 0 } : { opacity: 0, y: 20 }}
        className="flex flex-col items-center"
      >
        <h1 className="font-display text-4xl font-bold tracking-widest text-text-primary text-center">
          SCHUPPEN<br/>WERKSTATT
        </h1>
        <div className="w-48 h-1 bg-surface-elevated rounded-full mt-6 overflow-hidden relative">
          <motion.div
            className="absolute top-0 left-0 bottom-0 bg-accent-primary shadow-[0_0_10px_#FF6B00]"
            initial={{ width: "0%" }}
            animate={{ width: "100%" }}
            transition={{ duration: 0.8, ease: "linear" }}
          />
        </div>
      </motion.div>
    </motion.div>
  );
};
