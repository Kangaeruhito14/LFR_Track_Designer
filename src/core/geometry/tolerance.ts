/**
 * Every geometric tolerance in the product, in one place.
 *
 * The interface quotes these numbers, so a tolerance hidden in some other file would make the
 * interface wrong. If you need a new one, add it here.
 */

/** Largest distance between a curve and the straight pieces that stand in for it, mm. */
export const FLATTEN_MM = 0.02;

/** Two line ends closer than this count as joined, mm. */
export const JOIN_MM = 0.5;

/** Events closer than this belong to the same junction, mm. */
export const CLUSTER_MM = 2;

/** A change of direction smaller than this is not a corner, degrees. */
export const CORNER_DEG = 1;

/** Distances and lengths below this are treated as zero, mm. */
export const EPSILON_MM = 1e-6;

/** How finely the clearance search steps along a line, mm. */
export const CLEARANCE_STEP_MM = 4;
