import React, {useLayoutEffect, useRef} from 'react';
import {AbsoluteFill, useCurrentFrame, useVideoConfig, Easing} from 'remotion';
import {paintForest, composite, Scene, Mood, W, H} from './paintForest';

const CACHE: Partial<Record<Mood, Scene>> = {};          // painted once per render tab, per mood

export const FOREST_SEC = 8;
// twos: the wind (trees, grass, flying leaves) animates in 12 fps steps, anime-style; the camera pan stays smooth
export const Forest: React.FC<{mode: 'still' | 'move'; mood?: Mood; twos?: boolean}> = ({mode, mood = 'meadow', twos = false}) => {
  const c = useRef<HTMLCanvasElement>(null);
  const frame = useCurrentFrame(), {fps, durationInFrames} = useVideoConfig();
  useLayoutEffect(() => {
    if (!c.current) return;
    if (!CACHE[mood]) CACHE[mood] = paintForest(mood);
    const p = mode === 'still' ? 0.5 : Easing.inOut(Easing.cubic)(frame / Math.max(1, durationInFrames - 1));
    let t = mode === 'still' ? 2.2 : frame / fps;
    if (twos) t = Math.floor(t * 12) / 12;
    composite(c.current, CACHE[mood]!, p, t);
  }, [frame, mode, mood, twos, fps, durationInFrames]);
  return (
    <AbsoluteFill style={{backgroundColor: '#000'}}>
      <canvas ref={c} width={W} height={H} style={{width: W, height: H}} />
    </AbsoluteFill>
  );
};
