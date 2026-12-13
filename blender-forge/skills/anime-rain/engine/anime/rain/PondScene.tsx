import React, {useLayoutEffect, useRef} from 'react';
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from 'remotion';
import {W, H} from './cam';
import {paintPond, compositePond, Pond, PondOpts, POND_DEFAULT, POND_SEC} from './pond/pond';

let SCENE: Pond | null = null;                       // painted once per render tab
export {POND_SEC};
// "Rainy Forest Pond". Pass at (seconds) for a still.
export const RainPond: React.FC<{at?: number; t0?: number; rate?: number; transparent?: boolean; opts?: Partial<PondOpts>}> = ({at, t0 = 0, rate = 1, transparent, opts}) => {
  const c = useRef<HTMLCanvasElement>(null);
  const frame = useCurrentFrame(), {fps} = useVideoConfig();
  useLayoutEffect(() => {
    if (!c.current) return;
    if (!SCENE) SCENE = paintPond();
    compositePond(c.current, SCENE, at ?? t0 + (rate * frame) / fps, {...POND_DEFAULT, ...opts});
  }, [frame, fps, at, t0, rate, opts]);
  return (
    <AbsoluteFill style={{backgroundColor: transparent ? undefined : '#000'}}>
      <canvas ref={c} width={W} height={H} style={{width: W, height: H}} />
    </AbsoluteFill>
  );
};
