/** The workshop's downloads: the build as LDraw or JSON, its parts lists, and screenshots. */
import {
  exportLDraw,
  getBillOfMaterials,
  getPartColorStatus,
  getShoppingList,
  toBrickLinkWantedList,
  toRebrickableCsv,
} from '@brick-workshop/engine';
import type {
  Assembly,
  BuildabilityReport,
  PartColorEvidence,
  PhysicalAssessment,
  PhysicalData,
} from '@brick-workshop/engine';
import { captureScene } from './Scene';
import { download } from './app-support';
import type { PartsListFormat, PhysicalSettings } from './DetailsPanel';

/** What the JSON exports carry next to the build: its checks and the data they ran on. */
export interface BuildReportInput {
  bill: ReturnType<typeof getBillOfMaterials>;
  physical: PhysicalAssessment;
  buildability: BuildabilityReport;
  physicalData: PhysicalData;
  physicalSettings: PhysicalSettings;
  evidence: PartColorEvidence;
}

/** The build's name as a file name: lowercase words joined by dashes. */
export function fileStem(assembly: Assembly) {
  return assembly.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
}

function report(input: BuildReportInput) {
  const { bill, physical, buildability, physicalData, physicalSettings, evidence } = input;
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

/** Downloads the build as an LDraw model or assembly JSON; returns the message to show. */
export function exportAssembly(
  assembly: Assembly,
  format: 'ldr' | 'json',
  input: BuildReportInput,
): string {
  const filename = fileStem(assembly);
  if (format === 'ldr') download(exportLDraw(assembly), `${filename}.ldr`, 'text/plain');
  else
    download(
      JSON.stringify({ version: 1, assembly, ...report(input) }, null, 2),
      `${filename}.json`,
      'application/json',
    );
  return 'Exported as an unverified draft, not approved for construction.';
}

/**
 * Hands over the build's parts: a JSON report, a Rebrickable CSV, or a BrickLink wanted list put
 * on the clipboard (saved as a file when the clipboard refuses). Reports what happened through
 * `say`, which may be called after the clipboard answers.
 */
export function exportParts(
  assembly: Assembly,
  format: PartsListFormat,
  input: BuildReportInput,
  say: (message: string) => void,
) {
  const filename = fileStem(assembly) || 'build';
  if (format === 'json') {
    download(JSON.stringify(report(input), null, 2), 'parts-list.json', 'application/json');
    return;
  }
  const lines = getShoppingList(assembly, input.evidence);
  if (format === 'bricklink') {
    // BrickLink takes its XML pasted, not as a file: its file upload only reads other programs' formats.
    const xml = toBrickLinkWantedList(lines);
    const skipped = lines.filter((line) => line.bricklinkColor === null).length;
    const left = skipped
      ? ` ${skipped} lot${skipped === 1 ? ' was' : 's were'} left out: no BrickLink colour.`
      : '';
    const copied = () =>
      say(`Copied the BrickLink wanted list: paste it under Upload BrickLink XML format.${left}`);
    const saved = () => {
      download(xml, `${filename}-bricklink.xml`, 'application/xml');
      say(
        `Couldn't copy, so saved it instead: paste the file's text under Upload BrickLink XML format.${left}`,
      );
    };
    if (navigator.clipboard) navigator.clipboard.writeText(xml).then(copied, saved);
    else saved();
  } else {
    download(toRebrickableCsv(lines), `${filename}-rebrickable.csv`, 'text/csv');
    say('Saved a Rebrickable parts list: import it into a parts list on Rebrickable.');
  }
}

/** Downloads the viewport as a PNG named after the build. */
export function captureScreenshot(assembly: Assembly) {
  const canvas = document.querySelector<HTMLCanvasElement>('.viewport canvas');
  if (!canvas) return;
  void captureScene(canvas).then((blob) => {
    if (blob) download(blob, `${fileStem(assembly)}.png`, 'image/png');
  });
}

/** Downloads a generation draft as assembly JSON. */
export function exportDraft(assembly: Assembly) {
  download(
    JSON.stringify({ version: 1, assembly, exportPurpose: 'unverified-draft' }, null, 2),
    'ai-draft.json',
    'application/json',
  );
}
