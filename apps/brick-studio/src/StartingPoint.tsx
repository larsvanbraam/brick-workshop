import { memo, useRef } from 'react';
import type { Dispatch, ReactNode, SetStateAction } from 'react';
import { Box, ImagePlus, Trash2 } from 'lucide-react';
import type { PhotoReference } from './generation';
import type { GenerationSource, PreviewMode } from './generation-support';
import { MODEL_ACCEPT } from './use-model-conversion';
import type { ModelTriangles } from './model-reference';

/**
 * The form's main fieldset: where the run starts, the build brief, and the reference photos and
 * 3D model. `children` (the advanced options) go at the end. It is disabled while a run or an
 * upload is under way.
 */
export const StartingPoint = memo(function StartingPoint({
  busy,
  processing,
  result,
  source,
  setSource,
  originalPieces,
  setMaxPieces,
  prompt,
  setPrompt,
  photos,
  setPhotos,
  addPhotos,
  addModel,
  modelTriangles,
  setPhotoIndex,
  setPreviewMode,
  setConsent,
  children,
}: {
  busy: boolean;
  processing: boolean;
  /** Whether a draft exists, which adds the Draft starting point. */
  result: boolean;
  source: GenerationSource;
  setSource: (source: GenerationSource) => void;
  /** The piece count of the build the dialog was opened on. */
  originalPieces: number;
  setMaxPieces: (maxPieces: number) => void;
  prompt: string;
  setPrompt: (prompt: string) => void;
  photos: PhotoReference[];
  setPhotos: Dispatch<SetStateAction<PhotoReference[]>>;
  addPhotos: (files: FileList | null) => Promise<void>;
  addModel: (file: File | undefined) => Promise<void>;
  modelTriangles: ModelTriangles | null;
  setPhotoIndex: (index: number) => void;
  setPreviewMode: (mode: PreviewMode) => void;
  setConsent: (consent: boolean) => void;
  children?: ReactNode;
}) {
  const upload = useRef<HTMLInputElement>(null);
  const modelUpload = useRef<HTMLInputElement>(null);
  return (
    <fieldset disabled={busy || processing}>
      <legend>Starting Point</legend>
      <div className="generation-source">
        {(['new', 'current', ...(result ? ['draft'] : [])] as GenerationSource[]).map((value) => (
          <label key={value}>
            <input
              type="radio"
              name="generation-source"
              value={value}
              checked={source === value}
              onChange={() => {
                setSource(value);
                if (value === 'current') setMaxPieces(Math.max(600, originalPieces));
              }}
            />
            <span>{value === 'new' ? 'New' : value === 'current' ? 'Current' : 'Draft'}</span>
          </label>
        ))}
      </div>
      <label className="generation-field">
        Build brief
        <textarea
          value={prompt}
          maxLength={20_000}
          rows={5}
          autoFocus
          placeholder="A small courtyard house with a tower and a red roof"
          onChange={(event) => setPrompt(event.target.value)}
          required
        />
      </label>
      <input
        ref={upload}
        type="file"
        multiple
        hidden
        accept="image/jpeg,image/png,image/webp"
        aria-label="Reference photos"
        onChange={(event) => {
          void addPhotos(event.target.files);
          event.target.value = '';
        }}
      />
      <input
        ref={modelUpload}
        type="file"
        hidden
        accept={MODEL_ACCEPT}
        aria-label="3D model"
        onChange={(event) => {
          void addModel(event.target.files?.[0]);
          event.target.value = '';
        }}
      />
      <div className="generation-attachments">
        <button
          type="button"
          className="secondary"
          disabled={photos.length >= 4}
          title="Up to four reference photos"
          onClick={() => upload.current?.click()}
        >
          <ImagePlus size={16} />
          {processing ? 'Processing' : `Photos${photos.length ? ` ${photos.length}/4` : ''}`}
        </button>
        <button
          type="button"
          className="secondary"
          title={`Convert a ${MODEL_ACCEPT.replaceAll(',', ', ')} model into bricks in your browser, without AI`}
          onClick={() => modelUpload.current?.click()}
        >
          <Box size={16} />
          {processing ? 'Processing' : modelTriangles ? 'Replace model' : '3D model'}
        </button>
      </div>
      {modelTriangles && (
        <p className="generation-hint" title={modelTriangles.name}>
          Model: {modelTriangles.name}
        </p>
      )}
      {photos.length > 0 && (
        <div className="generation-photos">
          {photos.map((photo, index) => (
            <figure key={`${photo.name}-${index}`}>
              <button
                type="button"
                className="generation-photo"
                title={`View ${photo.name}`}
                onClick={() => {
                  setPhotoIndex(index);
                  setPreviewMode('reference');
                }}
              >
                <img src={`data:${photo.mediaType};base64,${photo.data}`} alt={photo.name} />
              </button>
              <figcaption>
                <span title={photo.name}>{photo.name}</span>
                <button
                  type="button"
                  className="icon-button small"
                  aria-label={`Remove ${photo.name}`}
                  title="Remove photo"
                  onClick={() => {
                    setPhotos((current) =>
                      current.filter((_photo, position) => position !== index),
                    );
                    setPhotoIndex(0);
                    setConsent(false);
                    if (photos.length === 1) setPreviewMode('draft');
                  }}
                >
                  <Trash2 size={13} />
                </button>
              </figcaption>
            </figure>
          ))}
        </div>
      )}
      {children}
    </fieldset>
  );
});
