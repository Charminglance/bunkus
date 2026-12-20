import React from 'react';
import { NumberTicker } from '../magicui/number-ticker';
import { useMediaQuery } from '../../hooks/useMediaQuery';

export default function AnimatedMetric({ value }) {
  const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  if (reduceMotion || !Number.isSafeInteger(value) || value <= 0) return value;

  return (
    <span className="animated-metric">
      <span className="sr-only">{value}</span>
      <NumberTicker value={value} aria-hidden="true" className="animated-metric-value" />
    </span>
  );
}
