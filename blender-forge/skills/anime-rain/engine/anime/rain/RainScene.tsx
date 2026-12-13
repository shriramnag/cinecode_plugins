import React, {useLayoutEffect, useRef} from 'react';
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from 'remotion';
import {W, H} from './cam';
import {paintCozy, Cozy} from './cozy/paintCozy';
import {compositeCozy, CozyOpts, COZY_DEFAULT, SEC} from './cozy/compositeCozy';

let SCENE: Cozy | null = null;                       // painted once per render tab
export const COZY_SEC = SEC;
// "Rainy Engawa" (rain engine shot). Pass at (seconds) for a still.
export const RainCozy: React.FC<{at?: number; opts?: Partial<CozyOpts>}> = ({at, opts}) => {
  const c = useRef<HTMLCanvasElement>(null);
  const frame = useCurrentFrame(), {fps} = useVideoConfig();
  useLayoutEffect(() => {
    if (!c.current) return;
    if (!SCENE) SCENE = paintCozy();
    compositeCozy(c.current, SCENE, at ?? frame / fps, {...COZY_DEFAULT, ...opts});
  }, [frame, fps, at, opts]);
  return (
    <AbsoluteFill style={{backgroundColor: '#000'}}>
      <canvas ref={c} width={W} height={H} style={{width: W, height: H}} />
    </AbsoluteFill>
  );
};
