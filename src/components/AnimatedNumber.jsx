import React, { useEffect, useState, useRef } from 'react';

export default function AnimatedNumber({ value = 0, duration = 650, prefix = '', suffix = '' }) {
  const target = Number(value) || 0;
  const [display, setDisplay] = useState(target);
  const prevRef = useRef(target);

  useEffect(() => {
    const startVal = prevRef.current;
    prevRef.current = target;
    if (startVal === target) {
      setDisplay(target);
      return;
    }

    const startTime = performance.now();
    let rafId = null;

    const step = (now) => {
      const t = Math.min(1, (now - startTime) / duration);
      // Ease out cubic
      const eased = 1 - Math.pow(1 - t, 3);
      const curr = Math.round(startVal + (target - startVal) * eased);
      setDisplay(curr);
      if (t < 1) {
        rafId = requestAnimationFrame(step);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [target, duration]);

  return (
    <span className="tabular-nums">
      {prefix}
      {display.toLocaleString()}
      {suffix}
    </span>
  );
}
