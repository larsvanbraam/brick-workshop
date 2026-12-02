/**
 * The engine's public API. Every name is listed, so adding one to the surface is a deliberate
 * choice: export it from its module, then add it here.
 */

// Parts, bricks and assemblies: the catalogue, connections, validation and LDraw export.
export {
  angleApart,
  ARCH_INFILL_PARTS,
  BUILD_AREA,
  COLOR_SOURCE,
  COLORS,
  endsMeet,
  exportLDraw,
  FACINGS,
  footprint,
  getBillOfMaterials,
  getBricksBounds,
  getBuildArea,
  getConnectionSites,
  getHingeTilt,
  getLDrawTransform,
  getMountHosts,
  getPart,
  getSideMountHosts,
  getSideStuds,
  getTiltTurn,
  getWorldBounds,
  hasClipConnection,
  hasStudConnection,
  INSERT_FRAME_PARTS,
  isArchInfill,
  isHingePair,
  isMatchingInsertFrame,
  isRuntimePart,
  MAX_BUILD_AREA,
  MAX_HEIGHT,
  MAX_PIECES,
  PARTS,
  placeBrick,
  PLATE_HEIGHT,
  registerPart,
  removeBrick,
  resizeBuildArea,
  seatOnClips,
  seatOnSideStuds,
  SWITCH_TRACKS,
  TILT_ANGLES,
  TRACK_IN_LINE,
  TRACK_MEET,
  trackEnds,
  translateBricks,
  turnBricks,
  validateAddition,
  validateAssembly,
  YAW_ANGLES,
} from './core.ts';
export type {
  Assembly,
  Bar,
  Brick,
  Clip,
  ConnectionSite,
  Facing,
  Hinge,
  Issue,
  ModelBody,
  Part,
  PartPoint,
  PlacementResult,
  Rotation,
  SideStud,
  StrungEnd,
  Tilt,
  TrackEnd,
  TrackModelEnd,
} from './core.ts';

// LDraw colours.
export { parseLDrawColors } from './colors.ts';
export type { ColorFinish, LDrawColor } from './colors.ts';

// Which colours each part comes in.
export { getPartColorStatus, importPartColorEvidence } from './part-colors.ts';
export type { PartColorEvidence } from './part-colors.ts';

// Evidence for part and colour pairs, for edit policies.
export { DEFAULT_PART_COLOR_EVIDENCE } from './part-color-evidence.ts';

// The build as a shopping list, and the files BrickLink and Rebrickable import.
export { BRICKLINK_COLORS } from './bricklink-colors.ts';
export {
  BRICKLINK_PART_IDS,
  BRICKLINK_UPLOAD_LIMIT,
  getShoppingList,
  toBrickLinkWantedList,
  toPartsLDraw,
  toRebrickableCsv,
} from './shopping.ts';
export type { ShoppingLine } from './shopping.ts';

// The static gravity and stud-tension check, and its solvers.
export {
  assessPhysicalFeasibility,
  createHighsSolver,
  DEFAULT_CLIP_CONNECTION,
  DEFAULT_STUD_CONNECTION,
  getBuildabilityReport,
  getPhysicsLimits,
  importPhysicalData,
  MAX_HIGHS_PHYSICS_CONTACT_VARIABLES,
  MAX_HIGHS_PHYSICS_PIECES,
  MAX_PHYSICS_CONTACT_VARIABLES,
  MAX_PHYSICS_PIECES,
  MARGINAL_STUD_UTILIZATION,
  MARGINAL_TILT_DEGREES,
  primePhysicalAssessment,
  setLinearSolver,
  sharedPhysicalAssessment,
} from './physics.ts';
export type {
  BuildabilityReport,
  HighsModule,
  LinearProgram,
  LinearSolution,
  LinearSolver,
  PartMass,
  PhysicalAssessment,
  PhysicalData,
  PhysicalOptions,
} from './physics.ts';

// Catalogue part weights.
export { CATALOG_PART_MASSES, PART_MASS_SOURCE } from './part-masses.ts';

// What the engine supports, and placement search.
export {
  explainConnection,
  findPlacementCandidates,
  getEngineCapabilities,
  getPartCapabilities,
} from './planning.ts';
export type { PlacementQuery } from './planning.ts';

// Patches and edit policies.
export {
  applyPatch,
  evaluateAssemblyPolicy,
  importAssembly,
  MAX_PATCH_OPERATIONS,
  previewPatch,
} from './edits.ts';
export type {
  AssemblyPatch,
  EditIssue,
  EditPolicy,
  InventoryEntry,
  PatchOperation,
  PatchResult,
  PolicyAssessment,
} from './edits.ts';

// The building technique library.
export {
  BUILDING_TECHNIQUE_IDS,
  createBuildingTechniqueExample,
  getBuildingTechniques,
  TECHNIQUE_LIBRARY_VERSION,
} from './techniques.ts';
export type {
  BuildingTechnique,
  BuildingTechniqueId,
  BuildingTechniqueTopic,
  TechniqueExampleOptions,
} from './techniques.ts';

// Voxel models and filling them with bricks.
export {
  decodeVoxelModel,
  describeVoxelLayer,
  describeVoxelModel,
  encodeVoxelModel,
  fillVoxelModel,
  findVoxelGaps,
  MAX_VOXEL_DESCRIPTION_CHARS,
  MAX_VOXEL_LAYERS,
  styleVoxelFill,
  validateVoxelModel,
  VOXEL_FILL_PART_IDS,
  VOXEL_PLATE_PART_IDS,
} from './voxels.ts';
export type {
  EncodedVoxelModel,
  VoxelDirection,
  VoxelFill,
  VoxelFillOptions,
  VoxelGap,
  VoxelModel,
  VoxelOpening,
  VoxelStyle,
} from './voxels.ts';

// Shape grids.
export { PLATE_STUDS, voxelizeShapes } from './shapes.ts';
export type { SculptShape, ShapeGrid, Vec3 } from './shapes.ts';

// Baseplates and plate floors.
export {
  FLOOR_MODULE,
  FLOOR_PART_IDS,
  getBaseplateJoins,
  isFloorPlate,
  layPlateFloor,
} from './board.ts';
export type { BaseplateJoins, BaseplateSeam } from './board.ts';

// Surface smoothing.
export { smoothAssembly } from './smoothing.ts';
export type { SmoothCounts, SmoothOptions, SmoothRegion, SmoothResult } from './smoothing.ts';

// Building instruction steps.
export {
  assessInstructionSteps,
  DEFAULT_INSTRUCTION_OPTIONS,
  planInstructionSteps,
} from './instructions.ts';
export type {
  InstructionOptions,
  InstructionPart,
  InstructionStep,
  StepStability,
} from './instructions.ts';
export {
  EXAMPLES,
  createDemoAssembly,
  createExampleAssembly,
  createExampleRegistry,
} from './examples/registry.ts';
export type {
  ExampleDefinition,
  ExampleMetadata,
  ExampleBrickAdder,
  PieceOptions,
} from './examples/types.ts';

// Finding parts by use.
export { getPartUses, PART_USE_IDS, searchParts } from './part-uses.ts';
export type { PartMatch } from './part-uses.ts';

// Train track layout.
export {
  CURVED_TRACK,
  findTrackLinks,
  STRAIGHT_TRACK,
  traceTrack,
  TRACK_LENGTH,
  trackWarnings,
} from './track.ts';
export type { TrackLinks, TrackPath, TrackPoint, TrackSegment, TrackWarning } from './track.ts';
