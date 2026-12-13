// Study sheet: the species side by side on a pale ground, 8 per page (seed picks the variant of each).
import React, {useLayoutEffect, useRef} from 'react';
import {AbsoluteFill} from 'remotion';
import {buildTree} from './paintTree2';
import {SPECIES, SPECIES_IDS} from './species';

export const TreeSpecies: React.FC<{page: number; seed?: number; ids?: string[]}> = ({page, seed = 0, ids}) => {
  const c = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    if (!c.current) return;
    const g = c.current.getContext('2d')!;
    g.fillStyle = '#f4f2ea'; g.fillRect(0, 0, 1920, 1080);
    const list = (ids ?? SPECIES_IDS).slice(page * 8, page * 8 + 8);
    list.forEach((id, i) => {
      const cx = (i % 4) * 480, cy = Math.floor(i / 4) * 540, k = 0.5;
      // soft ground shadow
      g.fillStyle = 'rgba(90,110,90,0.18)'; g.beginPath(); g.ellipse(cx + 240, cy + 512, 120, 10, 0, 0, Math.PI * 2); g.fill();
      const t = buildTree(seed, SPECIES[id]);
      g.imageSmoothingQuality = 'high';
      // tree canvas is 1440 x 2560 (2 px per unit); show units x 0..720 (centred on the trunk), y 40..1086
      g.drawImage(t, 0, 80, 1440, 2092, cx + 240 - 337 * k, cy + 512 - 1026 * k, 720 * k, 1046 * k);
      g.fillStyle = '#556'; g.font = '20px sans-serif'; g.fillText(id + (seed ? ` #${seed}` : ''), cx + 14, cy + 30);
    });
  }, [page, seed, ids]);
  return (
    <AbsoluteFill>
      <canvas ref={c} width={1920} height={1080} style={{width: 1920, height: 1080}} />
    </AbsoluteFill>
  );
};
