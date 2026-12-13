// Register the anime-scenes compositions. Merge these <Composition>s into your project's src/Root.tsx
// (or use this file as src/Root.tsx in a fresh Remotion project).
import React from 'react';
import {Composition} from 'remotion';
import {Hillside, HILLSIDE_SEC} from './anime/hillside/Hillside';
import {Forest, FOREST_SEC} from './anime/forest/Forest';
import {TreeSpecies} from './anime/tree/TreeSpecies';
import {WindClip, WIND_CLIPS} from './anime/WindScene';

export const RemotionRoot: React.FC = () => (
  <>
    {/* the full scene: Windy Hillside Overlook, 24 s with a slow camera glide */}
    <Composition id="Hillside-move" component={Hillside} defaultProps={{}} durationInFrames={HILLSIDE_SEC * 30} fps={30} width={1920} height={1080} />
    <Composition id="Hillside-still" component={Hillside} defaultProps={{at: 7.6, opts: {}}} durationInFrames={1} fps={30} width={1920} height={1080} />
    {/* a smaller meadow with fence and poles (1280 x 720) */}
    {(['still', 'move'] as const).map((m) => (
      <Composition key={m} id={`AnimeForest-${m}`} component={Forest} defaultProps={{mode: m}} durationInFrames={m === 'move' ? FOREST_SEC * 30 : 1} fps={30} width={1280} height={720} />
    ))}
    {/* species sheets: check a new species next to the others */}
    {[0, 1].map((pg) => <Composition key={`sp${pg}`} id={`AnimeTreeSpecies-${pg}`} component={TreeSpecies} defaultProps={{page: pg, seed: 0}} durationInFrames={1} fps={30} width={1920} height={1080} />)}
    {/* single trees and small scenes in the wind */}
    {Object.entries(WIND_CLIPS).map(([k, v]) => <Composition key={k} id={`WindScene-${k}`} component={WindClip} defaultProps={v.p} durationInFrames={Math.round(v.sec * 30)} fps={30} width={1920} height={1080} />)}
  </>
);
