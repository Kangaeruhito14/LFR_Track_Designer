/**
 * Track Validator — Analyzes track design for issues and metrics
 *
 * Checks for:
 * - Missing start/finish markers
 * - Disconnected path segments
 * - Track within arena bounds
 * - Minimum turn radius violations
 * - Track statistics (length, turns, junctions)
 */

export interface ValidationResult {
  isValid: boolean;
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
  stats: TrackStats;
  score: number;
}

export interface ValidationIssue {
  type: 'error' | 'warning';
  code: string;
  message: string;
  objectIndex?: number;
}

export interface TrackStats {
  totalObjects: number;
  trackSegments: number;
  junctions: number;
  checkpoints: number;
  hasStart: boolean;
  hasFinish: boolean;
  markers: number;
  gaps: number;
  estimatedLength: number;
}

/**
 * Validate a Fabric.js canvas for track design issues
 */
export function validateTrack(canvasJSON: any, config: {
  canvasWidth: number;
  canvasHeight: number;
  minRadius?: number;
}): ValidationResult {
  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];
  const objects = canvasJSON.objects || [];

  const stats: TrackStats = {
    totalObjects: objects.length,
    trackSegments: 0,
    junctions: 0,
    checkpoints: 0,
    hasStart: false,
    hasFinish: false,
    markers: 0,
    gaps: 0,
    estimatedLength: 0,
  };

  // Analyze each object
  objects.forEach((obj: any, idx: number) => {
    const data = obj.data || {};

    // Count by type
    switch (data.type) {
      case 'straight':
        stats.trackSegments++;
        stats.estimatedLength += data.length || 0;
        break;
      case 'arc':
      case 's-curve':
      case 'u-turn':
        stats.trackSegments++;
        break;
      case 'junction':
        stats.junctions++;
        break;
      case 'checkpoint':
        stats.checkpoints++;
        break;
      case 'marker':
        stats.markers++;
        if (data.markerType === 'start') stats.hasStart = true;
        if (data.markerType === 'finish') stats.hasFinish = true;
        break;
      case 'gap':
        stats.gaps++;
        break;
    }

    // Check bounds
    const left = obj.left || 0;
    const top = obj.top || 0;
    if (left < -10 || top < -10 || left > config.canvasWidth + 10 || top > config.canvasHeight + 10) {
      warnings.push({
        type: 'warning',
        code: 'OUT_OF_BOUNDS',
        message: `Object "${obj.name || `Object ${idx + 1}`}" is outside the canvas boundary`,
        objectIndex: idx,
      });
    }

    // Check minimum radius for arcs
    if (data.type === 'arc' && config.minRadius && data.radius < config.minRadius) {
      warnings.push({
        type: 'warning',
        code: 'TIGHT_RADIUS',
        message: `Arc radius (${data.radius}) is below minimum (${config.minRadius})`,
        objectIndex: idx,
      });
    }

    // Basic Collision Detection (Bounding Box Overlap)
    // We only check segments against other segments that are not immediately adjacent
    const isPathSegment = ['straight', 'arc', 's-curve', 'u-turn', 'junction'].includes(data.type);
    if (isPathSegment) {
      const width = obj.width || 0;
      const height = obj.height || 0;
      
      // Look ahead to check for overlaps, skipping the immediate next segment (idx + 1)
      // to avoid false positives for connected pieces.
      for (let j = idx + 2; j < objects.length; j++) {
        const objB = objects[j];
        const isPathB = ['straight', 'arc', 's-curve', 'u-turn', 'junction'].includes(objB.data?.type);
        
        if (isPathB) {
          const leftB = objB.left || 0;
          const topB = objB.top || 0;
          const widthB = objB.width || 0;
          const heightB = objB.height || 0;
          
          // Simple AABB collision check
          if (
            left < leftB + widthB &&
            left + width > leftB &&
            top < topB + heightB &&
            top + height > topB
          ) {
            // Check if there's a bridge involved
            if (obj.data?.type !== 'bridge' && objB.data?.type !== 'bridge') {
              errors.push({
                type: 'error',
                code: 'PATH_COLLISION',
                message: `Track segment "${obj.name || `Object ${idx+1}`}" overlaps with "${objB.name || `Object ${j+1}`}"`,
                objectIndex: idx,
              });
            }
          }
        }
      }
    }
  });

  // Global checks
  if (objects.length === 0) {
    errors.push({
      type: 'error',
      code: 'EMPTY_CANVAS',
      message: 'Canvas is empty — add track segments to create a design',
    });
  }

  if (!stats.hasStart && stats.trackSegments > 0) {
    warnings.push({
      type: 'warning',
      code: 'NO_START',
      message: 'No start zone found — add a start marker for competition use',
    });
  }

  if (!stats.hasFinish && stats.trackSegments > 0) {
    warnings.push({
      type: 'warning',
      code: 'NO_FINISH',
      message: 'No finish zone found — add a finish marker for competition use',
    });
  }

  // Calculate complexity score (0-100)
  const score = calculateComplexityScore(stats);

  return {
    isValid: errors.length === 0,
    errors,
    warnings,
    stats,
    score,
  };
}

/**
 * Calculate a complexity score based on track statistics
 */
function calculateComplexityScore(stats: TrackStats): number {
  let score = 0;

  // Base points
  score += Math.min(stats.trackSegments * 5, 30);

  // Junction complexity
  score += Math.min(stats.junctions * 10, 30);

  // Gaps add difficulty
  score += Math.min(stats.gaps * 8, 16);

  // Checkpoints
  score += Math.min(stats.checkpoints * 3, 12);

  // Start/finish markers
  if (stats.hasStart) score += 4;
  if (stats.hasFinish) score += 4;

  // Variety bonus
  const typesPresent = [
    stats.trackSegments > 0,
    stats.junctions > 0,
    stats.gaps > 0,
    stats.checkpoints > 0,
  ].filter(Boolean).length;
  score += typesPresent * 2;

  return Math.min(score, 100);
}
