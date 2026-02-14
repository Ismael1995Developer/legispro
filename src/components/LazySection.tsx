"use client";

import { useState, useRef, useEffect, ReactNode } from "react";
import { motion } from "framer-motion";

interface LazySectionProps {
  children: ReactNode;
  className?: string;
  threshold?: number;
  rootMargin?: string;
  animation?: "fadeIn" | "slideUp" | "slideLeft" | "slideRight" | "scale";
  delay?: number;
}

export default function LazySection({
  children,
  className = "",
  threshold = 0.1,
  rootMargin = "0px",
  animation = "fadeIn",
  delay = 0,
}: LazySectionProps) {
  const [isVisible, setIsVisible] = useState(false);
  const sectionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsVisible(true);
          observer.disconnect();
        }
      },
      {
        threshold,
        rootMargin,
      },
    );

    if (sectionRef.current) {
      observer.observe(sectionRef.current);
    }

    return () => observer.disconnect();
  }, [threshold, rootMargin]);

  const getAnimationProps = () => {
    const baseProps = {
      initial: { opacity: 0 },
      animate: isVisible ? { opacity: 1 } : { opacity: 0 },
      transition: { duration: 0.6, delay },
    };

    switch (animation) {
      case "slideUp":
        return {
          ...baseProps,
          initial: { opacity: 0, y: 50 },
          animate: isVisible ? { opacity: 1, y: 0 } : { opacity: 0, y: 50 },
        };
      case "slideLeft":
        return {
          ...baseProps,
          initial: { opacity: 0, x: -50 },
          animate: isVisible ? { opacity: 1, x: 0 } : { opacity: 0, x: -50 },
        };
      case "slideRight":
        return {
          ...baseProps,
          initial: { opacity: 0, x: 50 },
          animate: isVisible ? { opacity: 1, x: 0 } : { opacity: 0, x: 50 },
        };
      case "scale":
        return {
          ...baseProps,
          initial: { opacity: 0, scale: 0.9 },
          animate: isVisible
            ? { opacity: 1, scale: 1 }
            : { opacity: 0, scale: 0.9 },
        };
      default:
        return baseProps;
    }
  };

  return (
    <div ref={sectionRef} className={className}>
      <motion.div
        {...getAnimationProps()}
        style={{ willChange: "transform, opacity" }}
      >
        {children}
      </motion.div>
    </div>
  );
}
