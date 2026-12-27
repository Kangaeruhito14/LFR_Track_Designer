/**
 * Rules for a mat that is hard on purpose. The limits are what its drawing keeps, so that a later
 * change cannot make it tighter unnoticed. They are nobody's official rules, and say so.
 */
import { GENERAL } from '@/core/rules/profiles/general';
import type { RuleItem, RuleProfile } from '@/core/rules/types';

export function ownRules(name: string, keeps: { radiusMm: number; spacingMm?: number; edgeMm?: number }): RuleProfile {
  const own = (item: RuleItem, min: number, text: string): RuleItem => ({ ...item, limit: { min }, text });
  return {
    ...GENERAL,
    id: 'own',
    name: `${name}: its own limits`,
    edition: 'Not an official rulebook',
    summary: 'This mat is tighter than our general suggestions, on purpose. These limits are what the drawing keeps.',
    items: GENERAL.items.map((item) => {
      if (item.check === 'min-radius') return own(item, keeps.radiusMm, `This mat has bends down to ${keeps.radiusMm} mm.`);
      if (item.check === 'line-spacing' && keeps.spacingMm) return own(item, keeps.spacingMm, `On this mat neighbouring lines come as close as ${keeps.spacingMm} mm.`);
      if (item.check === 'edge-distance' && keeps.edgeMm) return own(item, keeps.edgeMm, `On this mat the line comes as close to the edge as ${keeps.edgeMm} mm.`);
      return item;
    }),
  };
}
