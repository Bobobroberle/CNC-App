import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { t } from '../../i18n';
import { registerFold } from '../../lib/reveal';
import { useUi, type PropsTab } from '../../store/ui';
import { FloatWindow } from '../../ui/float';
import { CamArrange } from '../CamArrange';
import { SubNav } from '../SubNav';
import { DrawingProps } from './DrawingProps';

/**
 * One tab of the properties window. Both are in the page whichever is shown – the other is `hidden` – and each registers how
 * it is shown (`registerFold`), so the quick search finds a field of the drawing while the part's tab is up, switches the tab
 * and only then scrolls to it and outlines it (a layout reveal, as unfolding a fold is: never a click for the operator).
 */
function TabPanel({ tab, children }: { tab: PropsTab; children: ReactNode }) {
  const shown = useUi((s) => s.propsTab === tab);
  const now = useRef(shown);
  now.current = shown;
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    return registerFold(el, () => {
      if (now.current) return false;
      useUi.getState().setPropsTab(tab);
      return true;
    });
  }, [tab]);
  // Both tabs lie in the window's one scroller: what was scrolled on the other tab must not be where this one opens (the part's
  // first fields a screen above the top). A tab that comes up starts at its top; the quick search scrolls on from there.
  const first = useRef(true);
  useLayoutEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (shown) {
      const scroller = root.current?.closest('.panel-body');
      if (scroller) scroller.scrollTop = 0;
    }
  }, [shown]);
  return (
    <div
      ref={root}
      hidden={!shown}
      className="cam-props-panel"
      data-tab={tab}
      data-testid={`cam-props-${tab}`}
    >
      {children}
    </div>
  );
}

/**
 * "Eigenschaften": a window over the picture with two tabs – "Teil", the selection as it was in the card beside the picture
 * (the measures, what a part has beyond kind and depth – `PartOptions`, which `CamArrange` puts between the rows and the grids –,
 * what can be done with the parts, arranging, entry and order, the raster – `CamArrange`), and "Zeichnung", what is the drawing's as a whole (`DrawingProps`).
 * The body is the window's scroller and carries `panel-body`, the class every scroller of the panels is known by
 * (the tabs' panel, a text's fields, the number pad scroll in it as they scrolled in the panel).
 */
export function PropsWindow() {
  const open = useUi((s) => s.camDrawer === 'props');
  const tab = useUi((s) => s.propsTab);
  const setDrawer = useUi((s) => s.setCamDrawer);
  const name = t('camChrome.windows.props');
  return (
    <FloatWindow
      open={open}
      onOpen={() => setDrawer('props')}
      onClose={() => setDrawer(null)}
      title={name}
      closeLabel={t('camChrome.windows.close', { name })}
      testId="cam-props-window"
      find="cam-props"
      className="cam-drawer cam-drawer-props"
      bodyClassName="cam-win-body"
    >
      <SubNav
        label="camChrome.windows.tabs"
        value={tab}
        onChange={(next) => useUi.getState().setPropsTab(next)}
        options={[
          { id: 'part', label: 'camChrome.windows.tabPart' },
          { id: 'drawing', label: 'camChrome.windows.tabDrawing' },
        ]}
      />
      <TabPanel tab="part">
        <CamArrange />
      </TabPanel>
      <TabPanel tab="drawing">
        <DrawingProps />
      </TabPanel>
    </FloatWindow>
  );
}
