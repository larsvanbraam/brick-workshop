import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import {
  MAX_HEIGHT,
  PARTS,
  createDemoAssembly,
  exportLDraw,
  footprint,
  getBillOfMaterials,
  getBuildArea,
  getBuildabilityReport,
  getPartColorStatus,
  getShoppingList,
  importAssembly,
  isRuntimePart,
  registerPart,
  resizeBuildArea,
  smoothAssembly,
  BRICKLINK_UPLOAD_LIMIT,
  toBrickLinkWantedList,
  toPartsLDraw,
  toRebrickableCsv,
  turnBricks,
  validateAssembly,
} from '@brick-workshop/engine';
import type {
  Assembly,
  AssemblyPatch,
  Brick,
  PatchResult,
  Part,
  Rotation,
  Facing,
} from '@brick-workshop/engine';
import { Scene, captureScene } from './Scene';
import { buildExample } from './examples-client';
import { AppHeader } from './AppHeader';
import { CinematicBar } from './CinematicBar';
import { Dock } from './Dock';
import { EmptyState } from './EmptyState';
import { PartsTray } from './PartsTray';
import { SelectionCard } from './SelectionCard';
import { ShortcutSheet } from './ShortcutSheet';
import { ViewControls } from './ViewControls';
import { useStableActions } from './use-stable-actions';
import { useBuildHistory } from './use-build-history';
import { useCinematic } from './use-cinematic';
import { useEditChecks, usePhysicalAssessment } from './use-physics';
import { addAll, pieces, samePlacement, usePlacementPreview } from './use-placement-preview';
import { useSelection } from './use-selection';
import { useShortcuts } from './use-shortcuts';
import { usePhysicalPolicy } from './use-physical-policy';
import { download, readSetting, refusal, writeSetting } from './app-support';
import { nextNudge, nextTip, pastePlacement, placementFor } from './placement';
import type { Pose } from './placement';
import type { MenuSection } from './Menu';
import type {
  BuildProgress,
  PointerDevice,
  PointerTarget,
  SceneMode,
  SceneStability,
} from './Scene';
import { Loader } from '@brick-workshop/render/loader';
import { useFullscreen } from '@brick-workshop/render/fullscreen';
import { dismissSplash, setSplashMessage } from '@brick-workshop/render/splash';
import { useLDrawLibrary } from '@brick-workshop/render/ldraw';
import { PartBrowser } from './PartBrowser';
import { GenerationPanel } from './GenerationPanel';
import { GENERATION_ENABLED } from './generation';
import { DetailsPanel } from './DetailsPanel';
import type { PartsListFormat } from './DetailsPanel';
import {
  createBuildDocument,
  listSavedBuilds,
  loadSavedBuild,
  openBuildDocument,
  readAutosave,
  saveBuild,
  SAVED_BUILDS_ENABLED,
  writeAutosave,
} from './saved-builds';
import type { SavedBuildSummary } from './saved-builds';

const NO_IDS: readonly string[] = [];

export default function App() {
  const fullscreen = useFullscreen();
  const {
    cinematic,
    setCinematic,
    mood,
    setMood,
    turntable,
    setTurntable,
    walk,
    setWalk,
    flying,
    setFlying,
    gamepad,
    walkSound,
    toggleWalkSound,
    toggleWalk,
    cinematicStage,
  } = useCinematic();
  // Restored once: the last session's build, with the library parts it needs registered.
  const [autosave] = useState(readAutosave);
  const [runtimeParts, setRuntimeParts] = useState<Part[]>(() => autosave?.parts ?? []);
  const [sceneReady, setSceneReady] = useState(false);
  const onSceneReady = useCallback(() => setSceneReady(true), []);
  const assemblyFile = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState('');
  const {
    physicalData,
    evidence,
    physicalOptions,
    editPolicy,
    settings: physicalSettings,
    applySettings,
    importPhysics,
    clearPhysics,
    importEvidence,
  } = usePhysicalPolicy(setMessage);
  const partSearch = useRef<HTMLInputElement>(null);
  /** The file in the builds folder this build saves to; null until it is first saved. */
  const [savedId, setSavedId] = useState<string | null>(() => autosave?.savedId ?? null);
  const editChecks = useEditChecks(editPolicy);
  const { checkAssembly, checkPatch } = editChecks;
  const { history, assembly, assemblyRef, commit, editing, exclusively, undo, redo } =
    useBuildHistory(
      () => autosave?.assembly ?? createDemoAssembly(),
      (next) => checkAssembly(next),
      setMessage,
      () => {
        clearSelection();
        setMessage('');
      },
    );
  const [savedBuilds, setSavedBuilds] = useState<SavedBuildSummary[]>([]);
  const [partId, setPartId] = useState('3001');
  const [color, setColor] = useState<number>(4);
  const [rotation, setRotation] = useState<Rotation>(0);
  /** How many studs [ and ] have moved the piece along its long side, away from the pointer. */
  const [nudged, setNudged] = useState({ partId, steps: 0 });
  const nudge = nudged.partId === partId ? nudged.steps : 0;
  /** Whether the piece is tipped onto its side, and which way its top then points. */
  const [facing, setFacing] = useState<Facing | undefined>(undefined);
  const pose = useMemo<Pose>(
    () => (facing ? { rotation, facing } : { rotation }),
    [rotation, facing],
  );
  /** How many plates ↑ and ↓ have raised (or lowered) the piece from where the pointer puts it. */
  const [lifted, setLifted] = useState({ partId, plates: 0 });
  const lift = lifted.partId === partId ? lifted.plates : 0;
  const [tool, setTool] = useState<SceneMode>('select');
  const [target, setTarget] = useState<PointerTarget | null>(null);
  const [shiftHeld, setShiftHeld] = useState(false);
  /** Copied pieces in hand: while set, the place tool pastes them instead of one part. */
  const [pasting, setPasting] = useState<readonly Brick[] | null>(null);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [moreColors, setMoreColors] = useState(false);
  const [selectionColorsOpen, setSelectionColorsOpen] = useState(false);
  const [explode, setExplode] = useState(false);
  const [showBalance, setShowBalance] = useState(false);
  const [layer, setLayer] = useState(MAX_HEIGHT);
  const [layersOpen, setLayersOpen] = useState(false);
  const [scrollSetting, setScrollSetting] = useState<'auto' | PointerDevice>(() =>
    readSetting('brick-workshop-scroll-v1', ['auto', 'mouse', 'trackpad'] as const, 'auto'),
  );
  const [detectedDevice, setDetectedDevice] = useState<PointerDevice>(() =>
    readSetting('brick-workshop-device-v1', ['mouse', 'trackpad'] as const, 'mouse'),
  );
  const trackpad =
    scrollSetting === 'trackpad' || (scrollSetting === 'auto' && detectedDevice === 'trackpad');
  const [view, setView] = useState<'perspective' | 'top' | 'front'>('perspective');
  const [cameraRevision, setCameraRevision] = useState(0);
  const [preparing, setPreparing] = useState(false);
  const [buildProgress, setBuildProgress] = useState<BuildProgress | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [trayOpen, setTrayOpen] = useState(false);
  const [browserOpen, setBrowserOpen] = useState(false);
  const [generation, setGeneration] = useState<{ prompt: string } | null>(null);
  const [brief, setBrief] = useState('');
  useEffect(() => {
    writeAutosave(createBuildDocument(assembly, runtimeParts), savedId);
  }, [assembly, runtimeParts, savedId]);
  useEffect(() => {
    // Without the dev or preview server there is no builds folder; the list stays empty.
    listSavedBuilds().then(setSavedBuilds, () => {});
  }, []);
  const requiredParts = useMemo(
    () => [...assembly.bricks.map((brick) => brick.partId), partId],
    [assembly, partId],
  );
  const library = useLDrawLibrary(requiredParts);
  const loading = library.status === 'loading' || !sceneReady;
  const hasNativeModels = Object.keys(library.models).length > 0;
  useEffect(() => {
    if (!loading) dismissSplash();
    else setSplashMessage(library.status === 'loading' ? 'Loading parts...' : 'Preparing scene...');
  }, [loading, library.status]);
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(''), 5000);
    return () => clearTimeout(timer);
  }, [message]);
  const buildArea = getBuildArea(assembly);
  const { physical, physicsCurrent, fullReport, fullCheckState, runFullCheck, cancelFullCheck } =
    usePhysicalAssessment(assembly, physicalOptions, editChecks, setMessage);
  function edit(patch: AssemblyPatch, done: (result: PatchResult) => void) {
    return exclusively(async (base) => {
      const result = await checkPatch(base, patch);
      if (assemblyRef.current === base) done(result);
    });
  }
  const {
    selectedIds,
    selection,
    clipboard,
    setClipboard,
    clearSelection,
    selectPiece,
    selectAll: selectAllPieces,
    removeBrick,
    removeSelected,
    rotateSelected,
    tipSelected,
    liftSelected,
    recolorSelected,
    copySelection,
  } = useSelection(assembly, edit, commit, setMessage);
  useEffect(() => setSelectionColorsOpen(false), [selectedIds, tool]);
  const buildability = useMemo(() => getBuildabilityReport(physical), [physical]);
  const issues = useMemo(() => validateAssembly(assembly), [assembly]);
  const hasEnvelopeOnlyParts = useMemo(
    () => assembly.bricks.some((brick) => isRuntimePart(brick.partId)),
    [assembly],
  );
  const bill = useMemo(() => getBillOfMaterials(assembly), [assembly]);
  const height = useMemo(
    () => Math.max(1, ...assembly.bricks.map((brick) => brick.y + footprint(brick).height)),
    [assembly],
  );
  const visibleLayer = Math.min(layer, height);
  const removing = tool === 'erase' || (tool === 'place' && shiftHeld);
  /** What a click on that spot would place: the part in hand, or the copied pieces. */
  function placementsFor(hit: PointerTarget): Brick[] | null {
    if (pasting) return pastePlacement(hit, pasting, buildArea, lift);
    const brick = placementFor(hit, partId, color, pose, buildArea, nudge, lift);
    return brick && [brick];
  }
  const placements = useMemo(
    () => (tool === 'place' && !shiftHeld && target ? placementsFor(target) : null),
    // placementsFor reads only the values listed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tool, shiftHeld, target, partId, color, pose, buildArea, nudge, lift, pasting],
  );
  const { ghost, ghostValid, candidate, rejectedPhysical, blocking, ghostLabel } =
    usePlacementPreview(assembly, placements, editPolicy, checkPatch);
  const removalTarget = removing && !cinematic ? target?.brick?.id : undefined;
  const highlightIds = useMemo(
    () => (removalTarget ? [removalTarget] : blocking),
    [removalTarget, blocking],
  );
  const balanceShown = rejectedPhysical ?? (showBalance ? physical : null);
  const stability = useMemo<SceneStability | null>(
    () =>
      balanceShown && {
        groups: balanceShown.groundedGroups,
        overloaded: balanceShown.overloadedConnections,
      },
    [balanceShown],
  );
  // With a piece selected, the color controls recolor that piece instead of the brush.
  const editingSelection = tool === 'select' && selection.length > 0;
  const activeColor = editingSelection ? selection[0].color : color;
  const activePartId = editingSelection ? selection[0].partId : partId;
  const colorStatus = useMemo(
    () => getPartColorStatus(activePartId, activeColor, evidence),
    [activePartId, activeColor, evidence],
  );
  const parts = useMemo(
    () =>
      [...PARTS, ...runtimeParts].filter(
        (part) =>
          (category === 'all' || category === part.kind || category === part.family) &&
          `${part.name} ${part.id}`.toLowerCase().includes(search.toLowerCase()),
      ),
    [category, search, runtimeParts],
  );
  const choosePart = useCallback(
    (id: string) => {
      setPartId(id);
      setPasting(null);
      setTool('place');
      setExplode(false);
      clearSelection();
      setTrayOpen(false);
    },
    [clearSelection],
  );
  const selectColor = useCallback((id: number) => setColor(id), []);

  function chooseTool(next: SceneMode) {
    setTool(next);
    setPasting(null);
    if (next !== 'select') {
      setExplode(false);
      clearSelection();
    }
  }
  function addBricks(bricks: readonly Brick[]) {
    void edit(addAll(bricks.map((brick) => ({ ...brick, id: crypto.randomUUID() }))), (result) => {
      if (result.ok) {
        commit(result.assembly);
        setLayer(MAX_HEIGHT);
      } else setMessage(refusal(result));
    });
  }
  /** Takes the copied pieces in hand: the place tool then sets them down together. */
  function paste(bricks: readonly Brick[] | null = clipboard) {
    if (!bricks?.length) return;
    setTool('place');
    setExplode(false);
    clearSelection();
    setPasting(bricks);
    setLifted({ partId, plates: 0 });
  }
  function selectAll() {
    setTool('select');
    setPasting(null);
    selectAllPieces();
  }
  function duplicateSelection() {
    if (!selection.length) return;
    setClipboard(selection);
    paste(selection);
  }
  const pickColor = editingSelection ? recolorSelected : selectColor;
  function pickUp(brick: Brick) {
    setPasting(null);
    setPartId(brick.partId);
    setColor(brick.color);
    setRotation(brick.rotation);
    setFacing(brick.facing);
    chooseTool('place');
  }
  function activate(hit: PointerTarget, modifiers: { alt: boolean; shift: boolean }) {
    if (tool === 'erase' || (tool === 'place' && modifiers.shift)) {
      if (hit.brick) removeBrick(hit.brick.id);
      return;
    }
    if (modifiers.alt) {
      if (hit.brick) pickUp(hit.brick);
      return;
    }
    const bricks = placementsFor(hit);
    const previewed = ghost !== null && bricks !== null && samePlacement(ghost, bricks);
    // On the previewed spot the preview already holds the checked build, or the refusal that the
    // hint above the dock explains.
    if (previewed && candidate) {
      if (candidate.ok && !editing.current) {
        commit(candidate.assembly);
        setLayer(MAX_HEIGHT);
      }
      return;
    }
    // Clicked before the preview settled: no hint explains a refusal yet.
    if (bricks) addBricks(bricks);
  }

  function report() {
    return {
      billOfMaterials: bill,
      physicalAssessment: physical,
      buildability,
      exportPurpose: 'unverified-draft',
      physicalData,
      physicalPolicy: physicalSettings,
      partColorEvidence: evidence,
      partColorStatuses: bill.map((entry) => ({
        partId: entry.partId,
        color: entry.color,
        ...getPartColorStatus(entry.partId, entry.color, evidence),
      })),
    };
  }
  function exportAssembly(format: 'ldr' | 'json') {
    const filename = assembly.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    if (format === 'ldr') download(exportLDraw(assembly), `${filename}.ldr`, 'text/plain');
    else
      download(
        JSON.stringify({ version: 1, assembly, ...report() }, null, 2),
        `${filename}.json`,
        'application/json',
      );
    setMessage('Exported as an unverified draft, not approved for construction.');
  }
  function exportParts(format: PartsListFormat = 'json') {
    const filename = assembly.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'build';
    if (format === 'json') {
      download(JSON.stringify(report(), null, 2), 'parts-list.json', 'application/json');
      return;
    }
    const lines = getShoppingList(assembly, evidence);
    if (format === 'bricklink-ldr') {
      const ldr = toPartsLDraw(lines, assembly.name);
      if (ldr.length > BRICKLINK_UPLOAD_LIMIT) {
        setMessage(
          `Too many pieces for BrickLink's file upload (${Math.ceil(ldr.length / 1024)} of 200 KB): copy the XML instead.`,
        );
        return;
      }
      download(ldr, `${filename}-bricklink.ldr`, 'text/plain');
      setMessage('Saved for BrickLink: upload it under Upload a file from your computer.');
      return;
    }
    if (format === 'bricklink') {
      // BrickLink takes its XML pasted, not as a file: its file upload only reads other programs' formats.
      const xml = toBrickLinkWantedList(lines);
      const skipped = lines.filter((line) => line.bricklinkColor === null).length;
      const left = skipped
        ? ` ${skipped} lot${skipped === 1 ? ' was' : 's were'} left out: no BrickLink colour.`
        : '';
      const copied = () =>
        setMessage(
          `Copied the BrickLink wanted list: paste it under Upload BrickLink XML format.${left}`,
        );
      const saved = () => {
        download(xml, `${filename}-bricklink.xml`, 'application/xml');
        setMessage(
          `Couldn't copy, so saved it instead: paste the file's text under Upload BrickLink XML format.${left}`,
        );
      };
      if (navigator.clipboard) navigator.clipboard.writeText(xml).then(copied, saved);
      else saved();
    } else {
      download(toRebrickableCsv(lines), `${filename}-rebrickable.csv`, 'text/csv');
      setMessage('Saved a Rebrickable parts list: import it with LDraw as the numbering.');
    }
  }
  /** Rounds corners, slopes steps and tiles edges of the whole build, as one undoable edit. */
  function smoothBuild(accents: boolean) {
    const { assembly: next, added, swapped } = smoothAssembly(assembly, { accents });
    if (!added.length && !swapped.length) {
      setMessage('Nothing to smooth: no open studs or corners on plain bricks and plates.');
      return;
    }
    commit(next);
    setMessage(
      `Smoothed: ${added.length} piece${added.length === 1 ? '' : 's'} added, ${swapped.length} rounded.`,
    );
  }
  function resetAssembly(next: Assembly) {
    commit(next);
    clearSelection();
    setLayer(MAX_HEIGHT);
  }
  function resetView() {
    setExplode(false);
    setView('perspective');
    setCameraRevision((revision) => revision + 1);
  }
  function enterCinematic() {
    setTool('select');
    setPasting(null);
    clearSelection();
    setLayersOpen(false);
    setCinematic(true);
  }
  function exitCinematic() {
    setCinematic(false);
    setTurntable(false);
    setWalk(null);
    setFlying(false);
    resetView();
  }
  function captureScreenshot() {
    const canvas = document.querySelector<HTMLCanvasElement>('.viewport canvas');
    const filename = assembly.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    if (!canvas) return;
    void captureScene(canvas).then((blob) => {
      if (blob) download(blob, `${filename}.png`, 'image/png');
    });
  }
  function loadExample(id: string) {
    // A big example takes a moment to build and check; the worker does it while the loader
    // keeps moving.
    setPreparing(true);
    buildExample(id)
      .then((next) => {
        resetAssembly(next);
        setSavedId(null);
        setTool('select');
        resetView();
      })
      .catch((error: unknown) =>
        setMessage(
          `The example could not be loaded. ${error instanceof Error ? error.message : ''}`.trim(),
        ),
      )
      .finally(() => setPreparing(false));
  }
  function resizeBoard(size: number) {
    if (size === buildArea) return;
    const next = resizeBuildArea(assembly, size);
    if (next) commit(next);
    else setMessage(`The build doesn't fit on a ${size} × ${size} board.`);
  }
  function rename(name: string) {
    const trimmed = name.trim();
    if (trimmed && trimmed !== assembly.name) commit({ ...assembly, name: trimmed });
  }

  async function applyImportedAssembly(next: Assembly, original: Assembly, label: string) {
    if (assemblyRef.current !== original) {
      setMessage('Current build changed. Try again with the latest build.');
      return false;
    }
    const assessment = await checkAssembly(next);
    if (assemblyRef.current !== original) {
      setMessage('Current build changed. Try again with the latest build.');
      return false;
    }
    if (!assessment.allowed) {
      setMessage(`${label} rejected. ${assessment.issues[0].message}`);
      return false;
    }
    resetAssembly(next);
    setTool('select');
    resetView();
    setMessage(`${label} applied. Not approved for construction.`);
    return true;
  }

  async function importAssemblyFile(file?: File) {
    if (!file) return;
    try {
      if (file.size > 2_000_000) throw new Error('Assembly JSON must be smaller than 2 MB.');
      const next = importAssembly(JSON.parse(await file.text()));
      if (await applyImportedAssembly(next, assembly, 'Imported assembly')) setSavedId(null);
    } catch (error) {
      setMessage(
        `Import failed. ${error instanceof Error ? error.message : 'Invalid assembly JSON.'}`,
      );
    }
  }

  async function saveCurrent() {
    if (assembly.bricks.length === 0 || issues.length > 0) return;
    try {
      const saved = await saveBuild(createBuildDocument(assembly, runtimeParts), savedId);
      setSavedId(saved.id);
      setMessage(`Saved to ${saved.path}`);
      listSavedBuilds().then(setSavedBuilds, () => {});
    } catch (error) {
      setMessage(`Save failed. ${error instanceof Error ? error.message : ''}`.trim());
    }
  }

  async function openSaved(id: string) {
    const original = assembly;
    try {
      const { assembly: next, parts } = openBuildDocument(await loadSavedBuild(id));
      setRuntimeParts((current) => [
        ...current,
        ...parts.filter((part) => !current.some((entry) => entry.id === part.id)),
      ]);
      if (await applyImportedAssembly(next, original, `Saved build “${next.name}”`)) setSavedId(id);
    } catch (error) {
      setMessage(`Open failed. ${error instanceof Error ? error.message : 'Invalid saved build.'}`);
    }
  }

  function chooseScrollSetting(value: 'auto' | PointerDevice) {
    setScrollSetting(value);
    writeSetting('brick-workshop-scroll-v1', value);
  }
  function detectDevice(device: PointerDevice) {
    if (scrollSetting !== 'auto' || device === detectedDevice) return;
    setDetectedDevice(device);
    writeSetting('brick-workshop-device-v1', device);
    if (device === 'trackpad')
      setMessage('Trackpad detected: scroll to orbit, ⇧ scroll to pan, pinch to zoom.');
  }

  function openGeneration(prompt = '') {
    setGeneration({ prompt });
  }

  useShortcuts(
    {
      modal: generation !== null || browserOpen,
      sheetOpen: shortcutsOpen,
      cinematic,
      walk,
      tool,
      selected: selection.length,
      pasting: pasting !== null,
      canPaste: clipboard !== null,
      selectionColorsOpen,
      savingEnabled: SAVED_BUILDS_ENABLED,
    },
    {
      setSheetOpen: setShortcutsOpen,
      toggleWalk,
      exitCinematic,
      switchWalkView: () => setWalk(walk === 'first' ? 'third' : 'first'),
      toggleWalkSound,
      undo,
      redo,
      save: () => void saveCurrent(),
      copy: copySelection,
      paste: () => paste(),
      duplicate: duplicateSelection,
      selectAll,
      chooseTool,
      turnPaste: (direction) => setPasting((current) => current && turnBricks(current, direction)),
      rotateSelection: rotateSelected,
      rotateBrush: (direction) =>
        setRotation(((rotation + 360 + direction * 90) % 360) as Rotation),
      tipSelection: tipSelected,
      tipBrush: (direction) => setFacing(nextTip(facing, direction)),
      liftSelection: liftSelected,
      liftBrush: (plates) => {
        // Held above the board, so a press below it is not counted and stepping back shows.
        const base = target && placementsFor(target);
        const lowest = base ? Math.min(...base.map((brick) => brick.y)) - lift : Infinity;
        setLifted({ partId, plates: Math.max(lift + plates, -lowest) });
      },
      nudgeBrush: (step) => {
        // Held to the board, so a press past its edge is not counted and stepping back shows.
        const steps = target
          ? nextNudge(target, partId, pose, buildArea, nudge, step)
          : nudge + step;
        setNudged({ partId, steps });
      },
      removeSelection: removeSelected,
      closeSelectionColors: () => setSelectionColorsOpen(false),
      clearSelection,
      openPartSearch: () => {
        setTrayOpen(true);
        partSearch.current?.focus();
      },
    },
    setShiftHeld,
  );

  const healthy = !issues.length && buildability.status !== 'failed';
  // A refused placement says why over the ghost itself, in the scene.
  const hint = ghost
    ? null
    : tool === 'place'
      ? shiftHeld
        ? 'Click a piece to remove it'
        : pasting
          ? `Point where the ${pieces(pasting.length)} go`
          : 'Point at the board or a piece'
      : tool === 'erase'
        ? 'Click a piece to remove it'
        : null;
  const empty = assembly.bricks.length === 0;
  function newBuild() {
    resetAssembly({ name: 'Untitled build', bricks: [] });
    setSavedId(null);
    setTool('select');
    resetView();
  }
  // Handlers for the memoized panels: stable identities that always run the latest version, so a
  // pointer move, which re-renders this component, leaves the panels alone.
  const actions = useStableActions({
    activate,
    captureScreenshot,
    chooseScrollSetting,
    chooseTool,
    detectDevice,
    enterCinematic,
    exitCinematic,
    exportAssembly,
    exportParts,
    importAssemblyFile,
    liftSelected,
    loadExample,
    newBuild,
    openGeneration,
    openSaved,
    pickColor,
    pickUp,
    recolorSelected,
    redo,
    removeBrick,
    removeSelected,
    rename,
    resetView,
    resizeBoard,
    rotateSelected,
    saveCurrent,
    selectPiece,
    openShortcuts: () => setShortcutsOpen(true),
    copySelection: () => copySelection(),
    duplicateSelection,
    smoothBuild,
    tipSelected,
    toggleFullscreen: () => fullscreen.toggle(),
    toggleWalk,
    toggleWalkSound,
    undo,
  });
  const savedBuildsSection = useMemo<MenuSection[]>(
    () =>
      savedBuilds.length
        ? [
            {
              title: 'Saved builds',
              items: savedBuilds.map((build) => ({
                key: build.id,
                label: build.name,
                hint: build.id === savedId ? 'current' : `${build.pieces} pcs`,
                onSelect: () => void actions.openSaved(build.id),
              })),
            },
          ]
        : [],
    [savedBuilds, savedId, actions],
  );

  return (
    <div className="app-shell" inert={loading} aria-busy={loading}>
      <AppHeader
        name={assembly.name}
        rename={actions.rename}
        newBuild={actions.newBuild}
        empty={empty}
        hasIssues={issues.length > 0}
        saveCurrent={actions.saveCurrent}
        smoothBuild={actions.smoothBuild}
        assemblyFile={assemblyFile}
        savedBuildsSection={savedBuildsSection}
        loadExample={actions.loadExample}
        importAssemblyFile={actions.importAssemblyFile}
        canUndo={history.past.length > 0}
        canRedo={history.future.length > 0}
        undo={actions.undo}
        redo={actions.redo}
        fullscreenSupported={fullscreen.supported}
        fullscreenActive={fullscreen.active}
        toggleFullscreen={actions.toggleFullscreen}
        detailsOpen={detailsOpen}
        setDetailsOpen={setDetailsOpen}
        exportAssembly={actions.exportAssembly}
        exportParts={actions.exportParts}
        openGeneration={actions.openGeneration}
        openShortcuts={actions.openShortcuts}
      />
      <main
        className={`workspace ${detailsOpen ? 'with-details' : ''} ${cinematic ? 'cinematic' : ''}`}
      >
        <PartsTray
          trayOpen={trayOpen}
          partSearch={partSearch}
          search={search}
          setSearch={setSearch}
          category={category}
          setCategory={setCategory}
          parts={parts}
          partId={partId}
          choosePart={choosePart}
          setBrowserOpen={setBrowserOpen}
          editingSelection={editingSelection}
          colorStatus={colorStatus}
          activeColor={activeColor}
          pickColor={actions.pickColor}
          moreColors={moreColors}
          setMoreColors={setMoreColors}
        />
        <section className="viewport" aria-label="3D brick assembly">
          {library.status !== 'loading' && (
            <Scene
              assembly={assembly}
              selectedIds={cinematic ? NO_IDS : selectedIds}
              onSelect={actions.selectPiece}
              mode={tool}
              highlightIds={cinematic ? NO_IDS : highlightIds}
              onHover={setTarget}
              trackpad={trackpad}
              shortcuts={generation === null && !browserOpen && !shortcutsOpen && !walk}
              onPointerDevice={actions.detectDevice}
              onActivate={actions.activate}
              ghost={cinematic ? null : ghost}
              ghostValid={ghostValid}
              ghostLabel={cinematic ? null : ghostLabel}
              layer={visibleLayer}
              explode={explode}
              view={view}
              cameraRevision={cameraRevision}
              models={library.models}
              onReady={onSceneReady}
              cinematic={cinematicStage}
              pendingParts={library.pending}
              onBuildProgress={setBuildProgress}
              stability={cinematic ? null : stability}
            />
          )}
          <Loader
            label={
              preparing
                ? 'Preparing build…'
                : library.pending.length
                  ? 'Loading parts…'
                  : buildProgress
                    ? 'Placing bricks…'
                    : null
            }
            progress={preparing || library.pending.length ? null : buildProgress}
          />

          {cinematic && walk && (
            <>
              <div className="walk-hint" aria-live="polite">
                {gamepad
                  ? flying
                    ? 'Flying · A or RT to rise · B or LT to sink · click the left stick to sprint · sink to the ground or press Y to land · Menu to stop'
                    : 'Left stick to walk · right stick to look · A to jump · LB to run · double-tap A to fly · View to switch view · Menu to stop'
                  : flying
                    ? 'Flying · Space to rise · Shift to sink · double-tap W to sprint · sink to the ground to land · Esc to stop'
                    : 'Click or drag to look around · WASD to walk · Space to jump · Shift to run · double-tap Space to fly · V to switch view · M to mute · Esc to stop'}
              </div>
              {walk === 'first' && <div className="walk-crosshair" aria-hidden="true" />}
            </>
          )}
          {cinematic && (
            <CinematicBar
              mood={mood}
              setMood={setMood}
              turntable={turntable}
              setTurntable={setTurntable}
              walk={walk}
              setWalk={setWalk}
              toggleWalk={actions.toggleWalk}
              flying={flying}
              setFlying={setFlying}
              walkSound={walkSound}
              toggleWalkSound={actions.toggleWalkSound}
              captureScreenshot={actions.captureScreenshot}
              exitCinematic={actions.exitCinematic}
            />
          )}

          <button
            className={`status-chip ${healthy ? 'ok' : issues.length ? 'failed' : 'warning'}`}
            title={buildability.label}
            onClick={() => setDetailsOpen(true)}
          >
            <span className="status-dot" />
            {assembly.bricks.length} {assembly.bricks.length === 1 ? 'piece' : 'pieces'}
            <span className="status-chip-detail">
              {issues.length
                ? `${issues.length} ${issues.length === 1 ? 'issue' : 'issues'}`
                : buildability.status === 'failed'
                  ? 'Unstable'
                  : 'Valid'}
            </span>
          </button>

          <ViewControls
            view={view}
            setView={setView}
            setCameraRevision={setCameraRevision}
            layersOpen={layersOpen}
            setLayersOpen={setLayersOpen}
            visibleLayer={visibleLayer}
            height={height}
            setLayer={setLayer}
            explode={explode}
            setExplode={setExplode}
            setTool={setTool}
            showBalance={showBalance}
            setShowBalance={setShowBalance}
            scrollSetting={scrollSetting}
            chooseScrollSetting={actions.chooseScrollSetting}
            trackpad={trackpad}
            resetView={actions.resetView}
            empty={empty}
            enterCinematic={actions.enterCinematic}
          />

          {empty && tool === 'select' && (
            <EmptyState
              brief={brief}
              setBrief={setBrief}
              openGeneration={actions.openGeneration}
              buildArea={buildArea}
              resizeBoard={actions.resizeBoard}
              chooseTool={actions.chooseTool}
              savedBuildsSection={savedBuildsSection}
              savedBuilds={savedBuilds}
              loadExample={actions.loadExample}
            />
          )}

          <div className="bottom-stack">
            {tool === 'select' && selection.length > 0 && (
              <SelectionCard
                selection={selection}
                selectionColorsOpen={selectionColorsOpen}
                setSelectionColorsOpen={setSelectionColorsOpen}
                recolorSelected={actions.recolorSelected}
                rotateSelected={actions.rotateSelected}
                tipSelected={actions.tipSelected}
                liftSelected={actions.liftSelected}
                pickUp={actions.pickUp}
                duplicateSelection={actions.duplicateSelection}
                removeSelected={actions.removeSelected}
              />
            )}
            {hint && (
              <div className={`hint ${ghost ? 'invalid' : ''}`} role="status">
                {hint}
              </div>
            )}
            <Dock
              trayOpen={trayOpen}
              setTrayOpen={setTrayOpen}
              tool={tool}
              chooseTool={actions.chooseTool}
              partSearch={partSearch}
              color={color}
              partId={partId}
              rotation={rotation}
              setRotation={setRotation}
              facing={facing}
              setFacing={setFacing}
            />
            {tool === 'place' && (
              <p className="shortcut-hint">
                {pasting ? (
                  <>
                    <kbd>Click</kbd> place copy · <kbd>R</kbd> turn · <kbd>↑</kbd> <kbd>↓</kbd> lift
                    · <kbd>Esc</kbd> done · <kbd>?</kbd> all shortcuts
                  </>
                ) : (
                  <>
                    <kbd>Click</kbd> place · <kbd>R</kbd> rotate · <kbd>T</kbd> tip · <kbd>[</kbd>{' '}
                    <kbd>]</kbd> slide · <kbd>↑</kbd> <kbd>↓</kbd> lift · <kbd>⇧</kbd> remove ·{' '}
                    <kbd>⌥</kbd> pick · <kbd>Esc</kbd> done · <kbd>?</kbd> all
                  </>
                )}
              </p>
            )}
            {tool === 'select' && selection.length > 0 && (
              <p className="shortcut-hint">
                <kbd>⇧ Click</kbd> select more · <kbd>⌘C</kbd> copy · <kbd>⌘D</kbd> duplicate ·{' '}
                <kbd>Delete</kbd> remove · <kbd>?</kbd> all shortcuts
              </p>
            )}
            {tool === 'select' && !selection.length && !empty && (
              <p className="shortcut-hint">
                {trackpad ? (
                  <>
                    <kbd>Scroll</kbd> orbit · <kbd>⇧ Scroll</kbd> pan · <kbd>Pinch</kbd> zoom ·{' '}
                    <kbd>Double-tap</kbd> focus · <kbd>F</kbd> fit · <kbd>?</kbd> all shortcuts
                  </>
                ) : (
                  <>
                    <kbd>Drag</kbd> orbit · <kbd>Right-drag</kbd> or <kbd>Space</kbd> pan ·{' '}
                    <kbd>Scroll</kbd> zoom · <kbd>Double-click</kbd> focus · <kbd>F</kbd> fit ·{' '}
                    <kbd>?</kbd> all shortcuts
                  </>
                )}
              </p>
            )}
          </div>

          <div className="viewport-credit" title={library.message}>
            {library.status === 'fallback' && !hasNativeModels
              ? 'Prototype geometry, LDraw unavailable'
              : hasNativeModels && (
                  <a href="/ldraw/CAreadme.txt" target="_blank" rel="noreferrer">
                    LDraw parts
                  </a>
                )}
          </div>
        </section>
        {detailsOpen && (
          <DetailsPanel
            assembly={assembly}
            bill={bill}
            issues={issues}
            physical={physical}
            buildability={buildability}
            checking={!physicsCurrent && !fullReport}
            fullCheck={fullCheckState}
            onFullCheck={runFullCheck}
            onCancelFullCheck={cancelFullCheck}
            hasEnvelopeOnlyParts={hasEnvelopeOnlyParts}
            height={height}
            buildArea={buildArea}
            evidence={evidence}
            physicalData={physicalData}
            settings={physicalSettings}
            onSettings={applySettings}
            onImportPhysics={(file) => void importPhysics(file)}
            onClearPhysics={clearPhysics}
            onImportEvidence={(file) => void importEvidence(file)}
            onExportParts={exportParts}
            onResize={resizeBoard}
            onClose={() => setDetailsOpen(false)}
          />
        )}
      </main>
      {GENERATION_ENABLED && generation && (
        <GenerationPanel
          assembly={assembly}
          policy={editPolicy}
          checkAssembly={(next) => checkAssembly(next)}
          initialPrompt={generation.prompt}
          onClose={() => setGeneration(null)}
          onApply={(next, original) => applyImportedAssembly(next, original, 'AI draft')}
          onExport={(next) =>
            download(
              JSON.stringify(
                {
                  version: 1,
                  assembly: next,
                  exportPurpose: 'unverified-draft',
                },
                null,
                2,
              ),
              'ai-draft.json',
              'application/json',
            )
          }
        />
      )}
      {shortcutsOpen && (
        <ShortcutSheet trackpad={trackpad} onClose={() => setShortcutsOpen(false)} />
      )}
      {browserOpen && (
        <PartBrowser
          onClose={() => setBrowserOpen(false)}
          onUse={(part) => {
            if (!PARTS.some((entry) => entry.id === part.id)) {
              registerPart(part);
              setRuntimeParts((current) =>
                current.some((entry) => entry.id === part.id) ? current : [...current, part],
              );
            }
            setCategory('all');
            setSearch('');
            choosePart(part.id);
            setBrowserOpen(false);
          }}
        />
      )}
      {message && (
        <div className="toast" role="status">
          <span>{message}</span>
          <button
            className="icon-button small"
            title="Dismiss notification"
            aria-label="Dismiss notification"
            onClick={() => setMessage('')}
          >
            <X size={15} />
          </button>
        </div>
      )}
    </div>
  );
}
