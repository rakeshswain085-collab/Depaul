"use client";

import {
  useCallback,
  useRef,
  type MouseEvent,
  type ReactNode,
} from "react";
import {
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "framer-motion";

const SPRING_CONFIG = { stiffness: 220, damping: 24, mass: 0.6 };

/**
 * Top scroll progress indicator bar with champagne-gold glow.
 */
export function ScrollProgressBar() {
  const reduceMotion = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 28,
    restDelta: 0.001,
  });

  if (reduceMotion) return null;

  return (
    <motion.div
      aria-hidden="true"
      style={{ scaleX }}
      className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-[3px] origin-left bg-gradient-to-r from-gold-500 via-gold-300 to-gold-400 shadow-[0_0_12px_rgba(237,184,98,0.8)]"
    />
  );
}

/**
 * Gentle continuous 3D levitation wrapper for hero focal cards.
 */
export function MagneticFloat3D({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  const reduceMotion = useReducedMotion();

  if (reduceMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      animate={{ y: [0, -7, 0] }}
      transition={{ duration: 5.5, repeat: Infinity, ease: "easeInOut" }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Interactive 3D perspective tilt card with dynamic specular glare.
 * Preserves pointer usability and falls back cleanly on reduced motion.
 */
export function TiltCard3D({
  children,
  className = "",
  maxTilt = 7,
  glare = true,
  glareColor = "rgba(217, 146, 43, 0.16)",
}: {
  children: ReactNode;
  className?: string;
  maxTilt?: number;
  glare?: boolean;
  glareColor?: string;
}) {
  const reduceMotion = useReducedMotion();
  const cardRef = useRef<HTMLDivElement | null>(null);

  const mouseX = useMotionValue(0.5);
  const mouseY = useMotionValue(0.5);

  const smoothX = useSpring(mouseX, SPRING_CONFIG);
  const smoothY = useSpring(mouseY, SPRING_CONFIG);

  const rotateY = useTransform(smoothX, [0, 1], [-maxTilt, maxTilt]);
  const rotateX = useTransform(smoothY, [0, 1], [maxTilt, -maxTilt]);
  const glareX = useTransform(smoothX, [0, 1], ["0%", "100%"]);
  const glareY = useTransform(smoothY, [0, 1], ["0%", "100%"]);
  const glareBg = useMotionTemplate`radial-gradient(420px circle at ${glareX} ${glareY}, ${glareColor}, transparent 72%)`;

  const handleMouseMove = useCallback(
    (event: MouseEvent<HTMLDivElement>) => {
      if (reduceMotion || !cardRef.current) return;
      const rect = cardRef.current.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const nx = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
      const ny = Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height));
      mouseX.set(nx);
      mouseY.set(ny);
    },
    [mouseX, mouseY, reduceMotion],
  );

  const handleMouseLeave = useCallback(() => {
    mouseX.set(0.5);
    mouseY.set(0.5);
  }, [mouseX, mouseY]);

  if (reduceMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <div style={{ perspective: "1200px" }} className="h-full">
      <motion.div
        ref={cardRef}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        style={{
          rotateX,
          rotateY,
          transformStyle: "preserve-3d",
        }}
        whileHover={{ y: -4 }}
        transition={{ duration: 0.25, ease: "easeOut" }}
        className={`relative h-full will-change-transform ${className}`}
      >
        {children}
        {glare && (
          <motion.div
            aria-hidden="true"
            style={{ background: glareBg }}
            className="pointer-events-none absolute inset-0 z-20 rounded-[inherit] opacity-0 transition-opacity duration-300 group-hover/tilt:opacity-100"
          />
        )}
      </motion.div>
    </div>
  );
}

/**
 * Scroll-triggered 3D perspective entrance wrapper.
 */
export function Reveal3D({
  children,
  className = "",
  delay = 0,
  direction = "up",
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  direction?: "up" | "left" | "right";
}) {
  const reduceMotion = useReducedMotion();

  if (reduceMotion) {
    return <div className={className}>{children}</div>;
  }

  const initialOffset =
    direction === "left"
      ? { x: -24, y: 0, rotateY: 8, rotateX: 0 }
      : direction === "right"
        ? { x: 24, y: 0, rotateY: -8, rotateX: 0 }
        : { x: 0, y: 24, rotateY: 0, rotateX: 7 };

  return (
    <div style={{ perspective: "1100px" }} className={className}>
      <motion.div
        initial={{
          opacity: 0,
          scale: 0.97,
          ...initialOffset,
        }}
        whileInView={{
          opacity: 1,
          x: 0,
          y: 0,
          rotateX: 0,
          rotateY: 0,
          scale: 1,
        }}
        viewport={{ once: true, amount: "some" }}
        transition={{
          duration: 0.65,
          delay,
          ease: [0.22, 1, 0.36, 1],
        }}
        style={{ transformStyle: "preserve-3d", WebkitTransformStyle: "preserve-3d" }}
        className="h-full"
      >
        {children}
      </motion.div>
    </div>
  );
}

/**
 * 3D layered backdrop with perspective floor grid, tilted orbital rings,
 * and floating architectural glass prisms for Hero sections.
 */
export function HeroScene3D({
  variant = "hero",
}: {
  variant?: "hero" | "page";
}) {
  const reduceMotion = useReducedMotion();

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      {/* Receding 3D architectural perspective floor grid */}
      <div className="hero-3d-grid opacity-35" />

      {/* 3D tilted orbital ring - top right */}
      <motion.div
        animate={
          reduceMotion
            ? undefined
            : {
                rotateZ: [0, 360],
                rotateX: [68, 72, 68],
                rotateY: [-14, -8, -14],
              }
        }
        transition={{
          rotateZ: { duration: 36, repeat: Infinity, ease: "linear" },
          rotateX: { duration: 10, repeat: Infinity, ease: "easeInOut" },
          rotateY: { duration: 12, repeat: Infinity, ease: "easeInOut" },
        }}
        style={{ transformStyle: "preserve-3d" }}
        className={`absolute rounded-full border border-dashed border-gold-400/30 ${
          variant === "hero"
            ? "-right-24 -top-24 h-[460px] w-[460px]"
            : "-right-16 -top-20 h-72 w-72"
        }`}
      >
        <div className="absolute inset-8 rounded-full border border-gold-300/20" />
        <div className="absolute left-1/2 top-0 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-gold-300/70 shadow-[0_0_16px_rgba(237,184,98,0.9)]" />
      </motion.div>

      {/* Secondary 3D isometric floating glass prism */}
      {variant === "hero" && (
        <>
          <motion.div
            animate={
              reduceMotion
                ? undefined
                : {
                    y: [0, -18, 0],
                    rotateX: [18, 28, 18],
                    rotateY: [-22, -8, -22],
                    rotateZ: [8, 18, 8],
                  }
            }
            transition={{
              duration: 9,
              repeat: Infinity,
              ease: "easeInOut",
            }}
            style={{ perspective: "900px", transformStyle: "preserve-3d" }}
            className="hidden lg:block absolute left-[46%] top-14 h-20 w-20 rounded-2xl border border-gold-300/30 bg-gradient-to-br from-gold-400/15 via-white/5 to-transparent shadow-[0_20px_50px_rgba(0,0,0,0.28)] backdrop-blur-xs"
          >
            <div className="absolute inset-2 rounded-xl border border-white/15" />
          </motion.div>

          <motion.div
            animate={
              reduceMotion
                ? undefined
                : {
                    y: [0, 14, 0],
                    rotateX: [-20, -10, -20],
                    rotateY: [18, 30, 18],
                    rotateZ: [-10, -2, -10],
                  }
            }
            transition={{
              duration: 11,
              repeat: Infinity,
              ease: "easeInOut",
            }}
            style={{ perspective: "900px", transformStyle: "preserve-3d" }}
            className="hidden sm:block absolute bottom-14 left-10 h-14 w-14 rounded-xl border border-white/20 bg-gradient-to-tr from-navy-400/20 to-gold-300/10 shadow-xl backdrop-blur-xs"
          />

          {/* Counter-rotating 3D gyroscope ring bottom-center */}
          <motion.div
            animate={
              reduceMotion
                ? undefined
                : {
                    rotateZ: [360, 0],
                    rotateX: [72, 66, 72],
                    rotateY: [10, 18, 10],
                  }
            }
            transition={{
              rotateZ: { duration: 42, repeat: Infinity, ease: "linear" },
              rotateX: { duration: 13, repeat: Infinity, ease: "easeInOut" },
              rotateY: { duration: 15, repeat: Infinity, ease: "easeInOut" },
            }}
            style={{ transformStyle: "preserve-3d" }}
            className="hidden md:block absolute -bottom-36 left-1/3 h-72 w-72 rounded-full border border-dashed border-white/15"
          >
            <div className="absolute inset-6 rounded-full border border-gold-300/20" />
            <div className="absolute bottom-0 left-1/2 h-2.5 w-2.5 -translate-x-1/2 translate-y-1/2 rounded-full bg-gold-400/80 shadow-[0_0_12px_rgba(217,146,43,0.9)]" />
          </motion.div>

          {/* Floating golden 3D diamond accent */}
          <motion.div
            animate={
              reduceMotion
                ? undefined
                : {
                    y: [0, -14, 0],
                    rotateZ: [45, 55, 45],
                    rotateY: [0, 35, 0],
                    scale: [1, 1.08, 1],
                  }
            }
            transition={{
              duration: 7.5,
              repeat: Infinity,
              ease: "easeInOut",
            }}
            style={{ perspective: "800px", transformStyle: "preserve-3d" }}
            className="hidden lg:block absolute bottom-24 right-[37%] h-9 w-9 rounded-lg border border-gold-300/45 bg-gold-400/15 shadow-[0_0_24px_rgba(217,146,43,0.25)] backdrop-blur-xs"
          />
        </>
      )}
    </div>
  );
}

/**
 * Multi-layer 3D parallax container for featured photo frames (e.g. Campus view).
 * Child badges using `data-depth="high"` pop forward on the Z-axis during hover.
 */
export function ParallaxFrame3D({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <TiltCard3D
      maxTilt={5}
      glare
      glareColor="rgba(255, 255, 255, 0.14)"
      className={`group/tilt ${className}`}
    >
      {children}
    </TiltCard3D>
  );
}
