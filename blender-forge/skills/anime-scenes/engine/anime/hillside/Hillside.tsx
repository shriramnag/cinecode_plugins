import React, {useLayoutEffect, useRef} from 'react';
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from 'remotion';
import {paintHillside, compositeHill, Hill, SEC, HillOpts, HILL_DEFAULT} from './paintHillside';
import {W, H} from './wind';

let SCENE: Hill | null = null;                          // painted once per render tab
export const HILLSIDE_SEC = SEC;

// still: pass at (seconds) to look at one moment of the 24 s arc
export const Hillside: React.FC<{at?: number; opts?: Partial<HillOpts>}> = ({at, opts}) => {
  const c = useRef<HTMLCanvasElement>(null);
  const frame = useCurrentFrame(), {fps} = useVideoConfig();
  useLayoutEffect(() => {
    if (!c.current) return;
    if (!SCENE) SCENE = paintHillside();
    compositeHill(c.current, SCENE, at ?? frame / fps, {...HILL_DEFAULT, ...opts});
  }, [frame, fps, at, opts]);
  return (
    <AbsoluteFill style={{backgroundColor: opts?.only !== undefined && opts.only >= 0 ? 'transparent' : '#000'}}>
      <canvas ref={c} width={W} height={H} style={{width: W, height: H}} />
    </AbsoluteFill>
  );
};
