/** Draws the display list. The same list and the same path data go into the exported files. */
import { memo } from 'react';
import type { ImageAsset } from '@/core/document/types';
import { dataUrl, pathData } from '@/core/export/svg';
import { type Contour, MITER_LIMIT, type Scene, type SceneNode, type ShapeNode } from '@/core/scene/nodes';
import { LINE_HEIGHT, TEXT_FONT } from '@/core/text';

const written = new WeakMap<readonly Contour[], string>();
const pathOf = (contours: readonly Contour[]): string => {
  let d = written.get(contours);
  if (d === undefined) written.set(contours, (d = pathData(contours)));
  return d;
};

const Shape = memo(function Shape({ node }: { node: ShapeNode }) {
  return (
    <path
      d={pathOf(node.contours)} fill={node.fill ?? 'none'} stroke={node.stroke?.color} strokeWidth={node.stroke?.widthMm}
      strokeLinejoin={node.stroke?.join} strokeMiterlimit={node.stroke ? MITER_LIMIT : undefined} opacity={node.opacity}
    />
  );
});

const Node = memo(function Node({ node, assets, clipId }: { node: SceneNode; assets: Readonly<Record<string, ImageAsset>>; clipId: string }) {
  if (node.kind === 'shape') return <Shape node={node} />;
  if (node.kind === 'text') {
    return (
      <text
        transform={`translate(${node.x} ${node.y}) rotate(${node.rotation})`} fontFamily={TEXT_FONT} fontSize={node.sizeMm}
        fontWeight={node.bold ? 700 : 400} textAnchor={node.align} fill={node.color} xmlSpace="preserve"
      >
        {node.text.split('\n').map((line, i) => <tspan key={i} x={0} y={i * node.sizeMm * LINE_HEIGHT}>{line}</tspan>)}
      </text>
    );
  }
  if (node.kind === 'image') {
    const asset = Object.hasOwn(assets, node.assetId) ? assets[node.assetId] : undefined;
    if (!asset) return null;
    return (
      <image
        href={dataUrl(asset)} x={-node.widthMm / 2} y={-node.heightMm / 2} width={node.widthMm} height={node.heightMm} opacity={node.opacity}
        preserveAspectRatio="none" transform={`translate(${node.x} ${node.y}) rotate(${node.rotation})${node.mirrored ? ' scale(-1 1)' : ''}`}
      />
    );
  }
  return (
    <g>
      <clipPath id={clipId}><path d={pathData([node.outline])} /></clipPath>
      <g clipPath={`url(#${clipId})`}>{node.children.map((child, i) => <Shape key={i} node={child} />)}</g>
    </g>
  );
});

/** `name` keeps the ids of several pictures on one page apart. */
export const SceneView = memo(function SceneView({ scene, assets, name = 'board' }: { scene: Scene; assets: Readonly<Record<string, ImageAsset>>; name?: string }) {
  return <>{scene.nodes.map((node, i) => <Node key={`${node.kind}-${node.id}-${i}`} node={node} assets={assets} clipId={`${name}-clip-${i}`} />)}</>;
});
