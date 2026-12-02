import type { AnySketch } from '@lowrider/cam';
import { useEffect, useRef, useState } from 'react';
import { t } from '../../i18n';
import { MORE_SHAPES, SHAPES, START } from '../../lib/camStart';
import { tableBox } from '../../lib/tableBox';
import { useCam } from '../../store/cam';
import {
  pickFile,
  readDrawingFile,
  readProjectFile,
  registerPicker,
  useCamImport,
} from '../../store/camImport';
import { useCamHint } from '../../store/camHint';
import { useUi } from '../../store/ui';
import { Button } from '../../ui/button';
import { Flyout } from '../../ui/float';
import { SymbolButton } from '../../ui/name-hint';
import { focusNewText } from '../CamText';
import { Icon, type IconName } from '../Icon';

const ICONS = {
  rect: 'rect',
  circle: 'circle',
  slot: 'slot',
  ellipse: 'ellipse',
  star: 'star',
  gear: 'gear',
  spiral: 'spiral',
} as const satisfies Record<string, IconName>;

const SIZE = 22;

/**
 * The column of the tools on the left of the picture (Layout M, DESIGN.md §5): the symbols that put a shape, a text or a
 * file on the table, the flyout of the further shapes, and "Messen". It is the card "Zeichnen" of the old panel, as
 * symbols – "Symbole statt Text" – with the same few rules:
 *
 * - **A tap puts the thing on the table at once, selected, where the eye is** (`addSketch`, no form, no mode, no drag
 *   to draw – the shape is moved and sized there afterwards, by its handles and its numbers). A tap on "Text" also opens
 *   the properties window on its tab "Teil", where the words are typed: the field takes the keyboard as it shows
 *   (`focusNewText`; the window opens in the same commit that mounts the text's block).
 * - **"Datei"** opens the file dialog for a DXF or SVG drawing. The two hidden file inputs of the workspace – the drawing's
 *   and the project's ("Projekt öffnen …" lies in the window of the drawing) – are mounted here, once, while the column
 *   shows; `store/camImport.ts` reads the files and keeps the notes.
 * - **"Weitere Formen"** is the flyout of Ellipse, Stern, Zahnrad and Spirale, beside its button; a choice puts the shape
 *   on the table and closes it, a tap elsewhere closes it, and the quick search opens it (`registerFold`).
 * - **"Messen"** is a mode of the screen: a switch (`aria-pressed`, the rim and a filled ruler – never colour alone);
 *   it ends the hand tool and putting tabs by hand, and they end it (`store/cam.ts`).
 *
 * The accessible name, the tooltip and what a long press shows are the tool's word (`SymbolButton`); with
 * `useUi.labels` ("Beschriftungen zeigen") the word stands beside the symbol and the column widens (`camtools.css`,
 * `data-labels`). There is no tool "Auswählen" – a tap on a part selects it – and the hand is in the view's buttons.
 *
 * The notes of the last file and the last function used – state of the stores `camImport` and `camHint` – end when
 * the column goes.
 */
export function CamTools() {
  const hasDrawing = useCam((s) => s.project !== null);
  const measure = useCam((s) => s.measure);
  const labels = useUi((s) => s.labels);
  const [more, setMore] = useState(false);
  // the button of the flyout, to give the focus back to it after a choice (a hidden button cannot keep it)
  const moreButton = useRef<HTMLButtonElement | null>(null);
  // What the last file said and the function used last belong to this drawing's workspace: gone with it
  useEffect(
    () => () => {
      useCamImport.getState().reset();
      useCamHint.getState().clear();
    },
    [],
  );
  if (!hasDrawing) return null;

  const add = (sketch: AnySketch, name: string, text = false) => {
    // a thing put on the table is the last thing done: what the last file said is no longer news
    useCamImport.getState().reset();
    useCam.getState().addSketch(sketch, tableBox());
    useCamHint
      .getState()
      .note(text ? 'camChrome.hint.addedText' : 'camChrome.hint.added', { name });
  };
  const word = (name: string) => (labels ? <span className="cam-tool-word">{name}</span> : null);
  const size = labels ? 'default' : 'icon';

  return (
    <div
      className="cam-toolcol"
      role="toolbar"
      aria-orientation="vertical"
      aria-label={t('camChrome.tools.group')}
      data-testid="cam-add"
      data-find="cam-draw"
      data-labels={labels ? '' : undefined}
      // a long press on Android raises the context menu: it must not take the touch from a symbol
      onContextMenu={(e) => e.preventDefault()}
    >
      {SHAPES.map((shape) => (
        <SymbolButton
          key={shape}
          variant="outline"
          size={size}
          name={t(`cam.shapes.${shape}`)}
          data-find={`shape-${shape}`}
          onClick={() => add(START[shape], t(`cam.shapes.${shape}`))}
        >
          <Icon name={ICONS[shape]} size={SIZE} />
          {word(t(`cam.shapes.${shape}`))}
        </SymbolButton>
      ))}
      <SymbolButton
        variant="outline"
        size={size}
        name={t('cam.shapes.text')}
        data-find="shape-text"
        onClick={() => {
          add(
            {
              type: 'text',
              text: t('cam.text.sample'),
              height: 20,
              spacing: 0,
              lineSpacing: 1.6,
              align: 'center',
            },
            t('cam.shapes.text'),
            true,
          );
          // The words are typed next: the window of the properties opens on the part's tab, and the field takes the
          // keyboard as soon as it shows – all in this one tap, so the field is on the screen when it mounts
          focusNewText();
          const ui = useUi.getState();
          ui.setPropsTab('part');
          ui.setCamDrawer('props');
        }}
      >
        <Icon name="text" size={SIZE} />
        {word(t('cam.shapes.text'))}
      </SymbolButton>
      <SymbolButton
        variant="outline"
        size={size}
        name={t('cam.importFile')}
        data-find="shape-file"
        onClick={() => pickFile('drawing')}
      >
        <Icon name="file" size={SIZE} />
        {word(t('camChrome.tools.fileShort'))}
      </SymbolButton>
      <Flyout
        open={more}
        onOpenChange={setMore}
        side="right"
        testId="cam-shapes-more"
        label={t('camChrome.tools.more')}
        trigger={({ open, toggle, ref }) => (
          <SymbolButton
            ref={(el) => {
              ref.current = el;
              moreButton.current = el;
            }}
            variant="outline"
            size={size}
            name={t('camChrome.tools.more')}
            aria-expanded={open}
            aria-haspopup="true"
            data-find="cam-more"
            data-testid="cam-more"
            onClick={toggle}
          >
            <Icon name="shapes" size={SIZE} />
            {word(t('camChrome.tools.more'))}
          </SymbolButton>
        )}
      >
        {(close) =>
          MORE_SHAPES.map((shape) => (
            <Button
              key={shape}
              variant="outline"
              className="cam-flyout-tool"
              data-find={`shape-${shape}`}
              onClick={() => {
                add(START[shape], t(`cam.shapes.${shape}`));
                close();
                moreButton.current?.focus({ preventScroll: true });
              }}
            >
              <Icon name={ICONS[shape]} size={SIZE} />
              <span>{t(`cam.shapes.${shape}`)}</span>
            </Button>
          ))
        }
      </Flyout>
      <hr className="cam-tool-sep" aria-hidden="true" />
      <SymbolButton
        variant="outline"
        size={size}
        pressed={measure}
        name={t('cam.arrange.measure')}
        data-find="cam-measure"
        data-testid="cam-measure"
        onClick={() => useCam.getState().setMeasure(!measure)}
      >
        <Icon name="measure" size={SIZE} filled={measure} />
        {word(t('cam.arrange.measure'))}
      </SymbolButton>
      <input
        ref={(el) => registerPicker('drawing', el)}
        type="file"
        accept=".dxf,.svg,image/svg+xml"
        hidden
        data-testid="cam-file"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) readDrawingFile(file);
        }}
      />
      <input
        ref={(el) => registerPicker('project', el)}
        type="file"
        accept=".json,application/json"
        hidden
        data-testid="cam-project-file"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) readProjectFile(file);
        }}
      />
    </div>
  );
}
