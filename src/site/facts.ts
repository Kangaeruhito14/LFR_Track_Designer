/** What the pages say about the templates. Every number is measured when the site is built. */
import { factsOf } from '@/core/analysis/facts';
import type { TrackDocument } from '@/core/document/types';
import { drive } from '@/core/robot/drive';
import { ROBOT_PRESETS, type RobotProfile } from '@/core/robot/profile';
import { formatDistance, trimNumber } from '@/core/units';
import { TEMPLATES, type Template } from '@/templates';

export interface Run {
  readonly robot: RobotProfile;
  readonly finished: boolean;
  /** "24.9 s", or how far it got. */
  readonly text: string;
}

export interface TemplateFacts {
  readonly template: Template;
  readonly doc: TrackDocument;
  /** "2400 × 2300 mm" */
  readonly size: string;
  readonly length: string;
  readonly lap: boolean;
  readonly tightest: string;
  readonly corners: number;
  readonly junctions: number;
  readonly runs: readonly Run[];
}

function runOf(doc: TrackDocument, robot: RobotProfile): Run {
  const result = drive(doc, { robot });
  const finished = result.status === 'finished';
  return { robot, finished, text: finished ? `${trimNumber(result.seconds, 1)} s` : `lost after ${formatDistance(result.lostS ?? 0)}` };
}

const known = new Map<string, TemplateFacts>();

export function templateFacts(template: Template): TemplateFacts {
  let facts = known.get(template.id);
  if (!facts) {
    const doc = template.build();
    const f = factsOf(doc);
    facts = {
      template, doc, size: `${doc.board.widthMm} × ${doc.board.heightMm} mm`, length: formatDistance(f.routeMm ?? f.inkMm), lap: f.lap,
      tightest: f.tightestMm === null ? 'none' : formatDistance(f.tightestMm), corners: f.corners, junctions: f.junctions,
      runs: ROBOT_PRESETS.map((robot) => runOf(doc, robot)),
    };
    known.set(template.id, facts);
  }
  return facts;
}

export const allTemplates = (): TemplateFacts[] => TEMPLATES.map(templateFacts);
