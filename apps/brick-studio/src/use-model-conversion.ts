import { useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import {
  encodeVoxelModel,
  getBuildArea,
  MAX_BUILD_AREA,
  MAX_PIECES,
  MAX_VOXEL_LAYERS,
} from '@brick-workshop/engine';
import type { Assembly, EditPolicy, EncodedVoxelModel } from '@brick-workshop/engine';
import { preparePhoto } from './generation';
import type { DraftResult, GenerationEvent, PhotoReference } from './generation';
import type { GenerationSource, PreviewMode } from './generation-support';
import type { ModelTriangles } from './model-reference';

// The model converter (openskp, three.js loaders) is loaded on first use.
const loadModelReference = () => import('./model-reference');

/** The file types a 3D model upload accepts. */
export const MODEL_ACCEPT = '.skp,.dae,.glb';
/**
 * Pieces a model conversion may use. More pieces allow a wider, more detailed model, but a
 * revision sends the whole draft to Claude, so token use grows with it.
 */
const MODEL_PIECE_BUDGET = 5000;
const MODEL_PROMPT =
  "Make this brick model look like the reference building: use the attached preview and the model's layer maps. Rework the converted draft where that improves the look: put glass in the window frames and doors in the door frames, replace solid balcony walls with railings, add sills, a roof ridge, a chimney cap and timber accents in the reference's colors, and fill the gaps that can be built.";
/** Earlier default briefs, replaced when a model is converted again. */
const MODEL_PROMPTS = [
  MODEL_PROMPT,
  'Finish this brick model converted from the reference 3D model. Keep the walls, roof slopes and window and door frames that are already placed. Close gaps where the roof or walls are missing, add details the layer maps show but the build lacks (railings, chimney tops, ridge caps), and fix colors.',
  'Refine this shell converted from the reference 3D model: add sloped roof pieces where the roof layers were skipped, door and window frames where the model has openings, and fix colors. Keep the existing walls.',
  'Refine this shell converted from the reference 3D model: replace the stepped roof edges with sloped roof pieces, add door and window frames where the model has openings, and fix colors. Keep the existing walls.',
];

/** What model conversion reads from the form. */
export interface ModelConversionInput {
  original: Assembly;
  policy: EditPolicy;
  observedOnly: boolean;
  photos: PhotoReference[];
}

/** What model conversion writes back to the form. */
export interface ModelConversionOutput {
  setError: (error: string) => void;
  setProcessing: (processing: boolean) => void;
  setPhotos: Dispatch<SetStateAction<PhotoReference[]>>;
  setConsent: (consent: boolean) => void;
  setObservedOnly: (observedOnly: boolean) => void;
  setResult: (result: DraftResult) => void;
  setSource: (source: GenerationSource) => void;
  setMaxPieces: Dispatch<SetStateAction<number>>;
  setPrompt: Dispatch<SetStateAction<string>>;
  setEvents: (events: GenerationEvent[]) => void;
  setPreviewMode: (mode: PreviewMode) => void;
  setCameraRevision: Dispatch<SetStateAction<number>>;
}

/**
 * Converting a 3D model into bricks in the browser, without AI. It holds the loaded model, the
 * width and scale settings and the encoded reference sent with refinement requests; the converted
 * draft, its brief and its preview go to the form through the setters.
 */
export function useModelConversion(
  { original, policy, observedOnly, photos }: ModelConversionInput,
  {
    setError,
    setProcessing,
    setPhotos,
    setConsent,
    setObservedOnly,
    setResult,
    setSource,
    setMaxPieces,
    setPrompt,
    setEvents,
    setPreviewMode,
    setCameraRevision,
  }: ModelConversionOutput,
) {
  const [modelTriangles, setModelTriangles] = useState<ModelTriangles | null>(null);
  const [modelWidth, setModelWidth] = useState(MAX_BUILD_AREA);
  // Minifig scale suits doors, windows and railings; off, the model grows to the piece budget.
  const [minifigScale, setMinifigScale] = useState(true);
  // The converted model, sent with refinement requests while the model fill is the draft. The
  // server keeps it behind tools, so it does not cost Claude tokens unless a layer is read.
  const [modelReference, setModelReference] = useState<
    (EncodedVoxelModel & { origin: { x: number; z: number } }) | null
  >(null);

  async function convertModel(
    triangles: ModelTriangles,
    maxWidth: number,
    observedColors = observedOnly,
  ) {
    setError('');
    try {
      const { MINIFIG_STUD_METERS, fitModel, modelColorPolicy } = await loadModelReference();
      const { palette, colorAllowed } = modelColorPolicy(policy.evidence, observedColors);
      const { width, model, fill, limitedBy } = fitModel(triangles, {
        maxWidth,
        pieceBudget: MODEL_PIECE_BUDGET,
        palette,
        colorAllowed,
        buildArea: getBuildArea(original),
        studMeters: minifigScale ? MINIFIG_STUD_METERS : undefined,
      });
      const pieces = fill.assembly.bricks.length;
      const { slopes, windows, doors, railings } = fill.details;
      const { masonry, caps, ridges, inserts, floor } = fill.style;
      setResult({
        assembly: { ...fill.assembly, name: `${triangles.name} (model)` },
        complete: true,
        reason: 'model-fill',
        text: [
          `Converted ${triangles.name} into ${pieces} pieces without AI, ${width} studs wide`,
          limitedBy === 'support'
            ? ' (smaller than the scale asked for: larger, too much of it overhangs with nothing under it).'
            : limitedBy === 'scale'
              ? ' (minifig scale, about 34 cm per stud, so doors and windows fit).'
              : limitedBy === 'height'
                ? ` (the widest that stays within ${MAX_VOXEL_LAYERS} brick layers).`
                : limitedBy === 'pieces'
                  ? ` (the widest that fits ${MODEL_PIECE_BUDGET} pieces).`
                  : '.',
          ` Details: ${slopes} roof slopes, ${windows} window and ${doors} door frames, ${inserts} windows and doors in them, ${railings} railings, ${masonry} masonry bricks, ${caps} wall caps, ${ridges} ridge pieces, ${floor} floor plates.`,
          triangles.omitted?.length &&
            ` Left out as separate from the model: ${triangles.omitted.join(', ')}.`,
          fill.skippedCells > 0 &&
            ` ${fill.skippedCells} of ${fill.filledCells} cells had no support or no part in their color and were left out.`,
          observedColors &&
            ` Observed colors only allows ${palette.length} colors; turn it off for greys, browns and tans.`,
        ]
          .filter(Boolean)
          .join(''),
        usage: { inputTokens: 0, outputTokens: 0 },
      });
      setModelReference({ ...encodeVoxelModel(model), origin: fill.origin });
      setSource('draft');
      setMaxPieces((current) => Math.min(MAX_PIECES, Math.max(current, pieces + 100)));
      setPrompt((current) =>
        !current || MODEL_PROMPTS.includes(current) ? MODEL_PROMPT : current,
      );
      setEvents([]);
      setPreviewMode('draft');
      setCameraRevision((current) => current + 1);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Model conversion failed.');
    }
  }

  async function addModel(file: File | undefined) {
    if (!file) return;
    setError('');
    setProcessing(true);
    try {
      const { loadModelTriangles } = await loadModelReference();
      const triangles = await loadModelTriangles(file);
      setModelTriangles(triangles);
      // A model's own colors matter more than the six observed ones; the box stays editable.
      setObservedOnly(false);
      await convertModel(triangles, modelWidth, false);
      // The file's own preview shows Claude what the building should look like.
      if (triangles.preview && photos.length < 4) {
        const preview = await preparePhoto(triangles.preview).catch(() => null);
        if (preview) {
          setPhotos((current) => [
            ...current.filter((photo) => !photo.name.endsWith(' preview')),
            preview,
          ]);
          setConsent(false);
        }
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Model could not be read.');
    } finally {
      setProcessing(false);
    }
  }

  return {
    modelTriangles,
    modelWidth,
    setModelWidth,
    minifigScale,
    setMinifigScale,
    modelReference,
    convertModel,
    addModel,
  };
}
