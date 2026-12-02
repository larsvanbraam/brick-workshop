/**
 * The engine's core, split by concern under core/: re-exports exactly what this module always
 * exported, so importers need not know the split.
 */
export { COLORS, COLOR_SOURCE } from './color-catalog.ts';
export { FACINGS, TILT_ANGLES } from './core/part-types.ts';
export type {
  Bar,
  Clip,
  ConnectionSite,
  Facing,
  Hinge,
  ModelBody,
  Part,
  PartPoint,
  Rotation,
  SideStud,
  Tilt,
  TrackModelEnd,
} from './core/part-types.ts';
export { PARTS } from './core/catalog.ts';
export { footprint, getPart, isRuntimePart, registerPart } from './core/parts.ts';
export { getBricksBounds, translateBricks, turnBricks } from './core/transform.ts';
export {
  BUILD_AREA,
  MAX_BUILD_AREA,
  MAX_HEIGHT,
  MAX_PIECES,
  PLATE_HEIGHT,
  SWITCH_TRACKS,
  YAW_ANGLES,
  getBuildArea,
  resizeBuildArea,
} from './core/assembly.ts';
export type { Assembly, Brick, Issue, PlacementResult, StrungEnd } from './core/assembly.ts';
export { getLDrawTransform, getTiltTurn, getWorldBounds } from './core/geometry.ts';
export {
  getConnectionSites,
  getHingeTilt,
  getClipGrips,
  getSideReceivers,
  getSideStuds,
  hasClipConnection,
  hasStudConnection,
  isHingePair,
  seatOnClips,
  seatOnSideStuds,
} from './core/connections.ts';
export {
  ARCH_INFILL_PARTS,
  INSERT_FRAME_PARTS,
  isArchInfill,
  isMatchingInsertFrame,
} from './core/inserts.ts';
export {
  getMountHosts,
  getSideMountHosts,
  placeBrick,
  removeBrick,
  validateAddition,
  validateAssembly,
} from './core/validation.ts';
export { exportLDraw, getBillOfMaterials } from './core/ldraw.ts';
export { TRACK_IN_LINE, TRACK_MEET, angleApart, endsMeet, trackEnds } from './core/track-ends.ts';
export type { TrackEnd } from './core/track-ends.ts';
