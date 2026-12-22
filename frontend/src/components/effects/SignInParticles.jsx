import React, { lazy, Suspense } from 'react';
import { Floating3DParticles } from '../magicui/floating-3d-particles';
import { useMediaQuery } from '../../hooks/useMediaQuery';

const FlatParticles = import.meta.env.DEV
  ? lazy(() => import('../magicui/particles').then(module => ({ default: module.Particles })))
  : null;

export default function SignInParticles() {
  const compact = useMediaQuery('(width < 860px)');
  const dark = useMediaQuery('(prefers-color-scheme: dark)');
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');

  const previewFlat = FlatParticles && !reducedMotion &&
    new URLSearchParams(window.location.search).get('particles') === 'flat';

  const color = compact && !dark ? "#000000" : "#A3D2FF";

  return (
    <div className="sign-in-particles" aria-hidden="true">
      {previewFlat ? (
        <Suspense fallback={null}>
          <FlatParticles className="absolute inset-0" quantity={compact ? 28 : 84} size={0.75}
            staticity={85} ease={70} vx={0.03} vy={-0.1} color={color} />
        </Suspense>
      ) : (
        <Floating3DParticles quantity={140} size={2.6} opacity={compact ? 0.36 : 0.29}
          drift={0.23} depth={0.31} color={color} />
      )}
    </div>
  );
}
