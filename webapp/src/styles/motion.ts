export const springTransition = {
  type: "spring",
  stiffness: 300,
  damping: 24
};

export const fadeSlideVariant = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0, transition: springTransition },
  exit: { opacity: 0, y: -10, transition: { duration: 0.2 } }
};

export const staggerContainer = {
  initial: {},
  animate: {
    transition: {
      staggerChildren: 0.05
    }
  }
};

export const tapScale = { scale: 0.96 };
