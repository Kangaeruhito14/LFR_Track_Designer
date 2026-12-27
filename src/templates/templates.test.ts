import { describe, expect, it } from 'vitest';
import { factsOf } from '@/core/analysis/facts';
import { parseDocumentText, writeDocument } from '@/core/document/parse';
import { allFindings, checkTrack } from '@/core/rules/report';
import { drive } from '@/core/robot/drive';
import { ROBOT_PRESETS } from '@/core/robot/profile';
import { findRoute } from '@/core/topology/route';
import { TEMPLATES, findTemplate } from './index';

describe.each(TEMPLATES)('$id', (template) => {
  const doc = template.build();

  it('survives being saved and opened', () => {
    const parsed = parseDocumentText(writeDocument(doc));
    expect(parsed).toMatchObject({ ok: true, warnings: [] });
  });

  it('has one clear way from start to finish', () => {
    expect(['reached', 'lap']).toContain(findRoute(doc).status);
    expect(factsOf(doc).routeMm).toBeGreaterThan(1000);
  });

  it('follows the rules it names', () => {
    expect(allFindings(checkTrack(doc)).filter((f) => f.severity !== 'info')).toEqual([]);
  });

  it('can be driven by a slow, careful robot', () => {
    expect(drive(doc, { robot: ROBOT_PRESETS[0] }).status).toBe('finished');
  });
});

it('finds templates by the name in a link', () => {
  expect(findTemplate('valley-run')?.name).toBe('Valley run');
  expect(findTemplate('__proto__')).toBeUndefined();
  expect(new Set(TEMPLATES.map((t) => t.id)).size).toBe(TEMPLATES.length);
});
