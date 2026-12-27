/** Tracks to start from. Every one is a normal document: open it, change it, print it. */
import type { TrackDocument } from '@/core/document/types';
import { gauntlet } from './gauntlet';
import { rescue } from './rescue';
import { robotrace } from './robotrace';
import { desk, eight, oval, sprint } from './starters';
import { valley } from './valley';

export interface Template {
  readonly id: string;
  readonly name: string;
  readonly level: 'Starter' | 'Intermediate' | 'Competition';
  readonly about: string;
  /** What a robot has to deal with. */
  readonly features: readonly string[];
  readonly build: () => TrackDocument;
}

export const TEMPLATES: readonly Template[] = [
  {
    id: 'festival-gauntlet', name: 'Festival gauntlet', level: 'Competition', build: gauntlet,
    about: 'A dense lap for a single 4 × 8 ft sheet, in the style of university festivals.',
    features: ['Two zigzags', 'Broken arcs', 'Line over line', 'Split diamond', 'Stadium', 'Double humps'],
  },
  {
    id: 'valley-run', name: 'Valley run', level: 'Competition', build: valley,
    about: 'An open run from box to box, with a dark block in the way and three crossings before the end.',
    features: ['Light line on dark', 'Broken diagonal', 'S-bends', 'Sharp peak', 'Three crossings'],
  },
  {
    id: 'robotrace-practice', name: 'Robotrace practice', level: 'Competition', build: robotrace,
    about: 'White line on black for fast robots, with every marker in place and the goal one metre behind the start.',
    features: ['Corner markers', 'Chicane', 'Right-angle crossing', 'Start and goal'],
  },
  {
    id: 'rescue-line', name: 'Rescue line drill', level: 'Intermediate', build: rescue,
    about: 'Tiles of 300 mm with a green turn marker, a gap, a speed bump and an obstacle to drive around.',
    features: ['Green marker', 'Gap', 'Obstacle', 'Speed bump', 'Square corners'],
  },
  {
    id: 'first-sprint', name: 'First sprint', level: 'Starter', build: sprint,
    about: 'One open run with six wide bends. A good first event for new teams.',
    features: ['Start and finish', 'Wide bends'],
  },
  {
    id: 'figure-eight', name: 'Figure eight', level: 'Starter', build: eight,
    about: 'Left and right bends in one lap, and a single crossing to drive straight over.',
    features: ['One crossing', 'Both directions'],
  },
  {
    id: 'training-oval', name: 'Training oval', level: 'Starter', build: oval,
    about: 'Two straights and two half circles. The place to tune a controller.',
    features: ['Constant radius', 'Long straights'],
  },
  {
    id: 'desk-track', name: 'Desk track', level: 'Starter', build: desk,
    about: 'A1 size with a narrower line. Print it at home on A4 pages and tape them together.',
    features: ['Prints on A4', 'Eight bends'],
  },
];

export const findTemplate = (id: string): Template | undefined => TEMPLATES.find((t) => t.id === id);
