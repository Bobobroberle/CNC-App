import { partsOf } from '../../lib/camItems';
import { t } from '../../i18n';
import { downloadText } from '../../lib/download';
import { formatNumber } from '../../lib/format';
import { jobNames, ownsTable, useCam, type CamSettings } from '../../store/cam';
import { useCamCutters } from '../../store/camTools';
import { useFlip } from '../../store/flip';
import { useJob } from '../../store/job';
import { useMachine } from '../../store/machine';
import { useSeries } from '../../store/series';
import { useWorkshop } from '../../store/workshop';
import { Button } from '../../ui/button';
import { Card, CardTitle } from '../../ui/card';
import { Checkbox } from '../../ui/checkbox';
import { Field, FieldLabel } from '../../ui/field';
import { Label } from '../../ui/label';
import { NativeSelect } from '../../ui/native-select';
import { ColorGroups } from '../CamColors';
import { CamSides } from '../CamSides';
import { NumberField } from '../camParts';
import { Feature } from '../Feature';
import { Fold } from '../Fold';
import { ProjectOpenButton } from './CamImport';

/**
 * The drawing as a whole – the second tab of the properties window: the cutter and the depths every part is cut with
 * that has none of its own, the cutting values, the colours, the two sides, the series on blanks, the project file and the
 * program as a file. What was the card "Wie wird gefräst?" below the list and the end of the card "Ansehen und übergeben",
 * moved here as it was: the same fields, the same words, the same anchors.
 */
export function DrawingProps() {
  const project = useCam((s) => s.project);
  const settings = useCam((s) => s.settings);
  const ahead = useCam((s) => s.ahead);
  const cutters = useCamCutters();
  const tools = useWorkshop((s) => s.tools);
  const material = useWorkshop((s) => s.setup.materialId);
  // The cutter has cutting values of its own: a suggestion needs no material then
  const ownValues = useWorkshop(
    (s) => Object.keys(s.tools.find((x) => x.id === settings.toolId)?.cutting ?? {}).length > 0,
  );
  const addLog = useMachine((s) => s.addLog);
  const fileName = useJob((s) => s.fileName);
  const cam = useCam.getState();
  if (!project) return null;

  // Cutting values change the toolpath on the table at once.
  const set = (patch: Partial<CamSettings>) => {
    cam.setSettings(patch);
    // (a number of the cutting values is typed digit by digit: the program waits for the last of them)
    cam.remake({ typing: true });
  };
  const names = jobNames(project.name);
  // The drawing's own program lies on the table (not the aligned back, not a file opened since).
  const made = ownsTable(fileName);
  const parts = partsOf(project.items);
  // What is cut: the parts the eye has not hidden
  const shown = parts.filter((i) => !i.hidden);
  // A part with a cutter of its own is cut with it: series and two-sided jobs cut with the drawing's alone
  const ownRows = cutters.cutters
    .filter((c) => c.id !== settings.toolId)
    .flatMap((c) => c.rows)
    .sort((a, b) => a - b);

  return (
    <div className="cam-drawing-props" data-testid="cam-drawing-props">
      {/* The few values every job needs; the rest keeps its defaults under "Erweitert". */}
      <Field data-find="cam-tool">
        <FieldLabel>{t('cam.tool')}</FieldLabel>
        {/* A probe measures, it does not cut: not offered as the cutter; one that is the cutter already (a stored
            setting, a project file) stays in the field, closed and named, so it is seen and can only be left */}
        <NativeSelect value={settings.toolId} onChange={(e) => set({ toolId: e.target.value })}>
          {tools
            .filter((x) => x.probe !== true || x.id === settings.toolId)
            .map((x) => (
              <option key={x.id} value={x.id} disabled={x.probe === true}>
                T{x.number} {x.name} (Ø {formatNumber(x.diameter, 1)})
                {x.probe === true ? ` – ${t('tools.probeShort')}` : ''}
              </option>
            ))}
        </NativeSelect>
      </Field>
      {/* The depth every part is cut to that has none of its own and none from its colour – for a cut, and for an
          engraving beside it (the two are told apart by their words) */}
      <div className="grid grid-cols-2 gap-2">
        <NumberField
          label="cam.depth"
          find="cam-default-depth"
          value={settings.depth}
          min={0.01}
          onChange={(depth) => depth !== undefined && set({ depth })}
        />
        <NumberField
          label="cam.engraveDepth"
          value={settings.engraveDepth}
          min={0.01}
          onChange={(engraveDepth) => engraveDepth !== undefined && set({ engraveDepth })}
        />
        <NumberField
          label="cam.feed"
          value={settings.feed}
          min={1}
          onChange={(feed) => feed !== undefined && set({ feed })}
        />
      </div>
      <Button
        reason="missing"
        variant="outline"
        disabled={!material && !ownValues}
        onClick={() => {
          cam.suggest();
          cam.remake();
        }}
      >
        {material || ownValues ? t('cam.suggest') : t('cam.suggestNeedsMaterial')}
      </Button>
      <Fold title={t('cam.advanced')} testId="cam-advanced" find="cam-advanced">
        <div className="contents">
          <div className="grid grid-cols-2 gap-2">
            <NumberField
              label="cam.allowance"
              value={settings.allowance}
              onChange={(allowance) => allowance !== undefined && set({ allowance })}
            />
            <NumberField
              label="cam.stepdown"
              value={settings.stepdown}
              min={0.01}
              onChange={(stepdown) => stepdown !== undefined && set({ stepdown })}
            />
            <NumberField
              label="cam.plungeFeed"
              value={settings.plungeFeed}
              min={1}
              onChange={(plungeFeed) => plungeFeed !== undefined && set({ plungeFeed })}
            />
            <NumberField
              label="cam.rpm"
              value={settings.rpm}
              onChange={(rpm) => rpm !== undefined && set({ rpm })}
            />
            <NumberField
              label="cam.rampAngle"
              value={settings.rampAngle}
              onChange={(rampAngle) => rampAngle !== undefined && set({ rampAngle })}
            />
            <NumberField
              label="cam.stepover"
              value={Math.round(settings.stepover * 100)}
              min={1}
              onChange={(p) => p !== undefined && set({ stepover: p / 100 })}
            />
            <NumberField
              label="cam.safeZ"
              value={settings.safeZ}
              onChange={(safeZ) => safeZ !== undefined && set({ safeZ })}
            />
            <NumberField
              label="cam.tabWidth"
              value={settings.tabs.width}
              onChange={(width) =>
                width !== undefined && set({ tabs: { ...settings.tabs, width } })
              }
            />
            <NumberField
              label="cam.tabHeight"
              value={settings.tabs.height}
              onChange={(height) =>
                height !== undefined && set({ tabs: { ...settings.tabs, height } })
              }
            />
            <NumberField
              label="cam.tabCount"
              value={settings.tabs.count}
              onChange={(count) =>
                count !== undefined && set({ tabs: { ...settings.tabs, count: Math.round(count) } })
              }
            />
          </div>
          <Label className="min-h-target gap-3 font-normal">
            <Checkbox
              checked={settings.climb}
              onCheckedChange={(checked) => set({ climb: checked })}
            />
            <span>{t('cam.climb')}</span>
          </Label>
          {/* What a part's tabs do when it has no choice of its own: kept off the corners, or evenly spread as ever */}
          <Label className="min-h-target gap-3 font-normal" data-find="cam-avoid-default">
            <Checkbox
              checked={settings.tabs.avoidCorners === true}
              data-testid="cam-avoid-default"
              onCheckedChange={(avoidCorners) => set({ tabs: { ...settings.tabs, avoidCorners } })}
            />
            <span>{t('cam.tabAvoidDefault')}</span>
          </Label>
          <div className="flex flex-col" data-find="cam-route">
            <Label className="min-h-target gap-3 font-normal">
              <Checkbox
                checked={settings.routeShort}
                data-testid="cam-route"
                onCheckedChange={(routeShort) => set({ routeShort })}
              />
              <span>{t('cam.routeShort')}</span>
            </Label>
            <p className="text-muted-foreground text-sm">{t('cam.routeShortNote')}</p>
          </div>
        </div>
      </Fold>
      {/* What the colours set – only the colours some part carries (folded away, below the rest as it was below the list) */}
      {parts.length > 0 ? <ColorGroups /> : null}
      <CamSides />
      <Feature id="series">
        <Card className="gap-3 p-4" data-testid="series-entry" data-find="series">
          <CardTitle render={<h2 />}>{t('series.entry')}</CardTitle>
          <p className="text-muted-foreground text-sm">{t('series.openHint')}</p>
          <Button
            reason="missing"
            variant="outline"
            disabled={
              !shown.some((i) => i.kind !== 'none') ||
              project.twoSided !== null ||
              ownRows.length > 0
            }
            onClick={() => {
              cam.select(null);
              useSeries.getState().begin();
            }}
          >
            {t('series.open')}
          </Button>
          {project.twoSided !== null ? (
            <p className="text-muted-foreground text-sm">{t('series.notTwoSided')}</p>
          ) : ownRows.length > 0 ? (
            <p className="text-muted-foreground text-sm" data-testid="series-own-tools">
              {t('series.ownTools', { rows: ownRows.map((r) => r + 1).join(', ') })}
            </p>
          ) : !shown.some((i) => i.kind !== 'none') ? (
            <p className="text-muted-foreground text-sm">{t('series.needsMotif')}</p>
          ) : null}
        </Card>
      </Feature>
      {/* A saved drawing replaces this one (one step of undo brings it back) */}
      <ProjectOpenButton />
      <Button
        variant="outline"
        data-find="project-save"
        data-testid="cam-project-save"
        disabled={parts.length === 0}
        reason="missing"
        onClick={() => {
          const text = cam.saveProject();
          if (text === null) return;
          downloadText(`${project.name}.lowrider.json`, text);
          addLog('info', t('cam.project.saved', { name: `${project.name}.lowrider.json` }));
        }}
      >
        {t('cam.project.save')}
      </Button>
      <Button
        reason={ahead ? t('cam.aheadReason') : 'missing'}
        variant="outline"
        disabled={!made || ahead}
        onClick={() => {
          // The file is the drawing as it stands: an edit that still waits for its program makes it first
          cam.flushProgram();
          const job = useJob.getState();
          const plan = useFlip.getState().plan;
          const sides = plan !== null && job.fileName === plan.front.fileName ? plan : null;
          if (!sides) downloadText(job.fileName ?? names.single, job.lines.join('\n'));
          else for (const side of [sides.front, sides.back]) downloadText(side.fileName, side.text);
        }}
      >
        {t('cam.download')}
      </Button>
    </div>
  );
}
