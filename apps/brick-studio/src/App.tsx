import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  MAX_HEIGHT,
  createDemoAssembly,
  footprint,
  getBillOfMaterials,
  getBuildArea,
  getBuildabilityReport,
  getPartColorStatus,
  isRuntimePart,
  resizeBuildArea,
  smoothAssembly,
  turnBricks,
  validateAssembly,
} from '@brick-workshop/engine';
import type { Assembly, AssemblyPatch, Brick, PatchResult } from '@brick-workshop/engine';
import { Scene } from './Scene';
import { buildExample } from './examples-client';
import { AppHeader } from './AppHeader';
import { CinematicBar } from './CinematicBar';
import { Dock } from './Dock';
import { EmptyState } from './EmptyState';
import { PartsTray } from './PartsTray';
import { SelectionCard } from './SelectionCard';
import { ShortcutHint, WalkHint } from './ShortcutHints';
import { ShortcutSheet } from './ShortcutSheet';
import { StatusChip } from './StatusChip';
import { StepBar } from './StepBar';
import { Toast, useMessage } from './Toast';
import { ViewControls } from './ViewControls';
import { useStableActions } from './use-stable-actions';
import { useBuildHistory } from './use-build-history';
import { useCinematic } from './use-cinematic';
import { useEditChecks, usePhysicalAssessment } from './use-physics';
import { addAll, pieces, samePlacement, usePlacementPreview } from './use-placement-preview';
import { useSelection } from './use-selection';
import { useShortcuts } from './use-shortcuts';
import { usePhysicalPolicy } from './use-physical-policy';
import { useBrush } from './use-brush';
import { usePointerSetting } from './use-pointer-setting';
import { usePartCatalog } from './use-part-catalog';
import { useStepThrough } from './use-step-through';
import { useSavedBuilds, useSavedBuildsSection } from './use-saved-builds';
import { refusal } from './app-support';
import { nextNudge, pastePlacement, placementFor } from './placement';
import type { BuildProgress, PointerTarget, SceneMode, SceneStability } from './Scene';
import { Loader } from '@brick-workshop/render/loader';
import { useFullscreen } from '@brick-workshop/render/fullscreen';
import { dismissSplash, setSplashMessage } from '@brick-workshop/render/splash';
import { useLDrawLibrary } from '@brick-workshop/render/ldraw';
import { PartBrowser } from './PartBrowser';
import { GenerationPanel } from './GenerationPanel';
import { GENERATION_ENABLED } from './generation';
import { DetailsPanel } from './DetailsPanel';
import type { PartsListFormat } from './DetailsPanel';
import { readAutosave, SAVED_BUILDS_ENABLED } from './saved-builds';
import { captureScreenshot, exportAssembly, exportDraft, exportParts } from './build-exports';

const NO_IDS: readonly string[] = [];
const noSelect = () => {};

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
  const catalog = usePartCatalog(autosave?.parts ?? []);
  const { runtimeParts, setRuntimeParts } = catalog;
  const [sceneReady, setSceneReady] = useState(false);
  const onSceneReady = useCallback(() => setSceneReady(true), []);
  const assemblyFile = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useMessage();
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
  const brush = useBrush();
  const { partId, setPartId, color, setColor, rotation, setRotation, facing, setFacing } = brush;
  const { pose, nudge, lift } = brush;
  const [tool, setTool] = useState<SceneMode>('select');
  const [target, setTarget] = useState<PointerTarget | null>(null);
  const [shiftHeld, setShiftHeld] = useState(false);
  /** Copied pieces in hand: while set, the place tool pastes them instead of one part. */
  const [pasting, setPasting] = useState<readonly Brick[] | null>(null);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [moreColors, setMoreColors] = useState(false);
  const [selectionColorsOpen, setSelectionColorsOpen] = useState(false);
  const [explode, setExplode] = useState(false);
  const [showBalance, setShowBalance] = useState(false);
  const [layer, setLayer] = useState(MAX_HEIGHT);
  const [layersOpen, setLayersOpen] = useState(false);
  const { scrollSetting, trackpad, chooseScrollSetting, detectDevice } =
    usePointerSetting(setMessage);
  const [view, setView] = useState<'perspective' | 'top' | 'front'>('perspective');
  const [cameraRevision, setCameraRevision] = useState(0);
  const [preparing, setPreparing] = useState(false);
  const [buildProgress, setBuildProgress] = useState<BuildProgress | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [trayOpen, setTrayOpen] = useState(false);
  const [browserOpen, setBrowserOpen] = useState(false);
  const [generation, setGeneration] = useState<{ prompt: string } | null>(null);
  const [brief, setBrief] = useState('');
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
  const files = useSavedBuilds({
    assembly,
    assemblyRef,
    runtimeParts,
    setRuntimeParts,
    valid: issues.length === 0,
    initialSavedId: autosave?.savedId ?? null,
    checkAssembly: (next) => checkAssembly(next),
    onApplied: (next) => {
      resetAssembly(next);
      setTool('select');
      resetView();
    },
    setMessage,
  });
  const steps = useStepThrough(assembly, setMessage);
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
  const choosePart = useCallback(
    (id: string) => {
      setPartId(id);
      setPasting(null);
      setTool('place');
      setExplode(false);
      clearSelection();
      setTrayOpen(false);
    },
    [clearSelection, setPartId],
  );
  const selectColor = useCallback((id: number) => setColor(id), [setColor]);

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
    brush.setLift(0);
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
    brush.pickUp(brick);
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

  const reportInput = {
    bill,
    physical,
    buildability,
    physicalData,
    physicalSettings,
    evidence,
  };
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
  /** Shows the build a building step at a time; editing waits until it is closed. */
  function startSteps() {
    setTool('select');
    setPasting(null);
    setExplode(false);
    clearSelection();
    setLayersOpen(false);
    steps.start();
  }
  function enterCinematic() {
    steps.close();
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
  function loadExample(id: string) {
    // A big example takes a moment to build and check; the worker does it while the loader
    // keeps moving.
    setPreparing(true);
    buildExample(id)
      .then((next) => {
        resetAssembly(next);
        files.detach();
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

  function openGeneration(prompt = '') {
    setGeneration({ prompt });
  }

  useShortcuts(
    {
      modal: generation !== null || browserOpen,
      steps: steps.open,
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
      moveStep: steps.move,
      goToStep: (where) => steps.go(where === 'first' ? -1 : steps.count - 1),
      closeSteps: steps.close,
      toggleWalk,
      exitCinematic,
      switchWalkView: () => setWalk(walk === 'first' ? 'third' : 'first'),
      toggleWalkSound,
      undo,
      redo,
      save: () => void files.saveCurrent(),
      copy: copySelection,
      paste: () => paste(),
      duplicate: duplicateSelection,
      selectAll,
      chooseTool,
      turnPaste: (direction) => setPasting((current) => current && turnBricks(current, direction)),
      rotateSelection: rotateSelected,
      rotateBrush: brush.rotate,
      tipSelection: tipSelected,
      tipBrush: brush.tip,
      liftSelection: liftSelected,
      liftBrush: (plates) => {
        // Held above the board, so a press below it is not counted and stepping back shows.
        const base = target && placementsFor(target);
        const lowest = base ? Math.min(...base.map((brick) => brick.y)) - lift : Infinity;
        brush.setLift(Math.max(lift + plates, -lowest));
      },
      nudgeBrush: (step) => {
        // Held to the board, so a press past its edge is not counted and stepping back shows.
        const steps = target
          ? nextNudge(target, partId, pose, buildArea, nudge, step)
          : nudge + step;
        brush.setNudge(steps);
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
    files.detach();
    setTool('select');
    resetView();
  }
  // Handlers for the memoized panels: stable identities that always run the latest version, so a
  // pointer move, which re-renders this component, leaves the panels alone.
  const actions = useStableActions({
    activate,
    captureScreenshot: () => captureScreenshot(assembly),
    chooseScrollSetting,
    chooseTool,
    detectDevice,
    enterCinematic,
    startSteps,
    exitCinematic,
    exportAssembly: (format: 'ldr' | 'json') =>
      setMessage(exportAssembly(assembly, format, reportInput)),
    exportParts: (format: PartsListFormat = 'json') =>
      exportParts(assembly, format, reportInput, setMessage),
    importAssemblyFile: files.importAssemblyFile,
    liftSelected,
    loadExample,
    newBuild,
    openGeneration,
    openSaved: files.openSaved,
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
    saveCurrent: files.saveCurrent,
    selectPiece,
    openShortcuts: () => setShortcutsOpen(true),
    openDetails: () => setDetailsOpen(true),
    copySelection: () => copySelection(),
    duplicateSelection,
    smoothBuild,
    tipSelected,
    toggleFullscreen: () => fullscreen.toggle(),
    toggleWalk,
    toggleWalkSound,
    undo,
  });
  const savedBuildsSection = useSavedBuildsSection(
    files.savedBuilds,
    files.savedId,
    actions.openSaved,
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
          search={catalog.search}
          setSearch={catalog.setSearch}
          category={catalog.category}
          setCategory={catalog.setCategory}
          parts={catalog.parts}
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
              selectedIds={cinematic || steps.open ? NO_IDS : selectedIds}
              onSelect={steps.open ? noSelect : actions.selectPiece}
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
              shownIds={cinematic ? null : steps.shownIds}
              stepIds={cinematic ? NO_IDS : steps.stepIds}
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

          {cinematic && walk && <WalkHint walk={walk} flying={flying} gamepad={gamepad} />}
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

          <StatusChip
            pieces={assembly.bricks.length}
            issues={issues.length}
            buildability={buildability}
            onOpen={actions.openDetails}
          />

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
            steps={steps.open}
            startSteps={actions.startSteps}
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
              savedBuilds={files.savedBuilds}
              loadExample={actions.loadExample}
            />
          )}

          <div className="bottom-stack">
            {steps.open ? (
              <StepBar
                loading={steps.loading}
                step={steps.step}
                index={steps.index}
                count={steps.count}
                playing={steps.playing}
                size={steps.size}
                go={steps.go}
                move={steps.move}
                togglePlaying={steps.togglePlaying}
                setSize={steps.setSize}
                close={steps.close}
              />
            ) : (
              <>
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
                <ShortcutHint
                  tool={tool}
                  pasting={pasting !== null}
                  selected={selection.length}
                  empty={empty}
                  trackpad={trackpad}
                />
              </>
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
            onExportParts={actions.exportParts}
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
          onApply={(next, original) => files.applyImportedAssembly(next, original, 'AI draft')}
          onExport={exportDraft}
        />
      )}
      {shortcutsOpen && (
        <ShortcutSheet trackpad={trackpad} onClose={() => setShortcutsOpen(false)} />
      )}
      {browserOpen && (
        <PartBrowser
          onClose={() => setBrowserOpen(false)}
          onUse={(part) => {
            catalog.adopt(part);
            choosePart(part.id);
            setBrowserOpen(false);
          }}
        />
      )}
      <Toast message={message} onDismiss={() => setMessage('')} />
    </div>
  );
}
