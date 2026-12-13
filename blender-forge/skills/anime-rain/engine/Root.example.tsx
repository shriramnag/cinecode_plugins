// Register the anime-rain compositions. Merge these <Composition>s into your project's src/Root.tsx
// (or use this file as src/Root.tsx in a fresh Remotion project).
// Render with --timeout=300000: each browser tab paints the scene once (about 20-40 s) before the first frame.
import React from 'react';
import {Composition} from 'remotion';
import {RainPond, POND_SEC} from './anime/rain/PondScene';
import {RainCozy, COZY_SEC} from './anime/rain/RainScene';

export const RemotionRoot: React.FC = () => (
  <>
    {/* Rainy Forest Pond: 20 s, slow push-in, a gust at 6-13 s, koi, lantern, mirror water */}
    <Composition id="RainPond-move" component={RainPond} defaultProps={{}} durationInFrames={POND_SEC * 30} fps={30} width={1920} height={1080} />
    <Composition id="RainPond-still" component={RainPond} defaultProps={{at: 9, opts: {}}} durationInFrames={1} fps={30} width={1920} height={1080} />
    {/* the same pond as a drizzle and as a downpour (one number: amount) */}
    <Composition id="RainPond-drizzle" component={RainPond} defaultProps={{at: 9, opts: {amount: 0.3}}} durationInFrames={1} fps={30} width={1920} height={1080} />
    <Composition id="RainPond-downpour" component={RainPond} defaultProps={{at: 9, opts: {amount: 1.6}}} durationInFrames={1} fps={30} width={1920} height={1080} />
    {/* Rainy Engawa: a house veranda with eave drips, puddles and a stone lantern */}
    <Composition id="RainCozy-move" component={RainCozy} defaultProps={{}} durationInFrames={COZY_SEC * 30} fps={30} width={1920} height={1080} />
    <Composition id="RainCozy-still" component={RainCozy} defaultProps={{at: 6, opts: {}}} durationInFrames={1} fps={30} width={1920} height={1080} />
  </>
);
