// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ImportNotes, ProjectOpenButton } from '../src/components/cam/CamImport';
import { CamTools } from '../src/components/cam/CamTools';
import { t } from '../src/i18n';
import { useCam } from '../src/store/cam';
import {
  importDrawing,
  openProjectText,
  pickFile,
  readDrawingFile,
  readProjectFile,
  registerPicker,
  useCamImport,
} from '../src/store/camImport';
import { useMachine } from '../src/store/machine';
import { cleanupCam, resetCam } from './camHarness';

const cam = () => useCam.getState();
const logKeys = () => useMachine.getState().log.map((l) => l.key);

beforeEach(() => {
  resetCam();
  useCamImport.getState().reset();
  useMachine.setState({ log: [] });
});
afterEach(cleanupCam);

const SVG = `<?xml version="1.0"?>
  <svg xmlns="http://www.w3.org/2000/svg" width="120mm" height="60mm" viewBox="0 0 240 120">
    <rect x="60" y="40" width="80" height="40"/>
    <text x="10" y="20">Halter</text>
  </svg>`;

describe('the notes of an import, for the Problems window', () => {
  it('says nothing while the last file left nothing to say', () => {
    const { container } = render(<ImportNotes />);
    expect(container.textContent).toBe('');
  });

  it('says a file held nothing that can be cut', () => {
    act(() => useCamImport.setState({ empty: true }));
    render(<ImportNotes />);
    expect(screen.getByText(t('cam.fileEmpty'))).not.toBeNull();
  });

  it('lists what an SVG could not give, under the id it always had', () => {
    importDrawing('halter.svg', SVG);
    render(<ImportNotes />);
    const notes = screen.getByTestId('cam-notes');
    expect(notes.textContent).toContain('1× Text nicht übernommen');
  });

  it('lists what a DXF skipped, with the count', () => {
    act(() => {
      cam().importFile('x.svg', SVG);
      // (the DXF reader's account of what it left out is part of the project: put there as the reader does)
      useCam.setState((s) => ({
        project: s.project && { ...s.project, skipped: { SPLINE: 2, HATCH: 1 } },
      }));
    });
    render(<ImportNotes />);
    expect(screen.getByText(t('cam.skipped', { list: '2× SPLINE, 1× HATCH' }))).not.toBeNull();
  });
});

describe('the project button', () => {
  it('asks the input the column mounted, and nothing where the column is not there', () => {
    render(<ProjectOpenButton />);
    const button = screen.getByRole('button', { name: t('cam.project.open') });
    expect(button.getAttribute('data-find')).toBe('project-open');
    expect(button.getAttribute('data-testid')).toBe('cam-project-open');
    expect(pickFile('project')).toBe(false);
    fireEvent.click(button);
    cleanup();
    render(
      <>
        <CamTools />
        <ProjectOpenButton />
      </>,
    );
    const input = screen.getByTestId('cam-project-file') as HTMLInputElement;
    const click = vi.spyOn(input, 'click');
    fireEvent.click(screen.getByRole('button', { name: t('cam.project.open') }));
    expect(click).toHaveBeenCalledTimes(1);
  });

  it('forgets the inputs when the column goes', () => {
    const view = render(<CamTools />);
    expect(pickFile('drawing')).toBe(true);
    view.unmount();
    expect(pickFile('drawing')).toBe(false);
    expect(pickFile('project')).toBe(false);
  });
});

describe('reading the files', () => {
  it('says an SVG that cannot be read in the log and changes nothing', () => {
    importDrawing('kaputt.dxf', 'garbage that is no drawing');
    expect(cam().project!.items).toHaveLength(0);
    // either it holds nothing (empty) or the reader refused it (a message): never a half drawing
    expect(useCamImport.getState().empty || logKeys().includes('cam.fileError')).toBe(true);
  });

  it('reads the file of a drawing and the file of a project through `text()`', async () => {
    readDrawingFile({ name: 'halter.svg', text: () => Promise.resolve(SVG) } as unknown as File);
    await vi.waitFor(() => expect(cam().project!.items.length).toBeGreaterThan(0));
    const saved = cam().saveProject()!;
    cam().close();
    resetCam();
    readProjectFile({
      size: saved.length,
      text: () => Promise.resolve(saved),
    } as unknown as File);
    await vi.waitFor(() => expect(cam().project!.items.length).toBeGreaterThan(0));
    // (the one line it says has no key – an information: the log's plain text)
    expect(logKeys().filter(Boolean)).toEqual([]);
    expect(useMachine.getState().log.map((l) => l.text)).toContain(
      t('cam.project.opened', { name: cam().project!.name }),
    );
  });

  it('takes a project in through the hidden input of the column, and lets the same file be chosen again', async () => {
    cam().addSketch({ type: 'circle', d: 20 });
    const saved = cam().saveProject()!;
    cam().close();
    resetCam();
    render(<CamTools />);
    const input = screen.getByTestId('cam-project-file') as HTMLInputElement;
    fireEvent.change(input, {
      target: { files: [{ size: saved.length, text: () => Promise.resolve(saved) }] },
    });
    await vi.waitFor(() => expect(cam().project!.items).toHaveLength(1));
    expect(cam().project!.items[0]!.sketch).toEqual({ type: 'circle', d: 20 });
    // the input is emptied at once, so that choosing the very same file again is a change
    expect(input.value).toBe('');
  });

  it('refuses a project too large to be one before it is read, and a damaged one with its reason', () => {
    const text = vi.fn(() => Promise.resolve(''));
    readProjectFile({ size: 21 * 1024 * 1024, text } as unknown as File);
    expect(text).not.toHaveBeenCalled();
    expect(useMachine.getState().log.map((l) => l.text)).toContain(
      t('cam.project.errors.too-large'),
    );
    useMachine.setState({ log: [] });
    openProjectText('this is no project');
    expect(useMachine.getState().log.map((l) => l.text)).toContain(
      t('cam.project.errors.invalid-json'),
    );
    expect(logKeys()).toEqual(['cam.project.error']);
  });

  it('lets go of "the last file held nothing" when a project is opened', () => {
    cam().addSketch({ type: 'rect', w: 10, h: 10, r: 0 });
    const saved = cam().saveProject()!;
    act(() => useCamImport.setState({ empty: true, noticeAt: 5 }));
    openProjectText(saved);
    expect(useCamImport.getState()).toMatchObject({ empty: false, noticeAt: 0 });
  });

  it('says once, as information, that an older file named its direction the other way round – and only then', () => {
    const texts = () => useMachine.getState().log.map((l) => l.text);
    cam().addSketch({ type: 'rect', w: 10, h: 10, r: 0 });
    cam().setSettings({ climb: true });
    const file = JSON.parse(cam().saveProject()!);
    // version 3 and 4 (the newest, which is what is saved now): the words are the true ones, nothing to say
    for (const version of [3, 4]) {
      openProjectText(JSON.stringify({ ...file, version }));
      expect(texts(), `version ${version}`).not.toContain(t('cam.project.directionRenamed'));
    }
    // the same drawing as an older build wrote it: its `climb` in the old words
    useMachine.setState({ log: [] });
    file.version = 2;
    file.settings.climb = false;
    openProjectText(JSON.stringify(file));
    const said = useMachine
      .getState()
      .log.filter((l) => l.text === t('cam.project.directionRenamed'));
    expect(said).toHaveLength(1);
    expect(said[0]!.kind).toBe('info');
    // an older file with no direction in it
    useMachine.setState({ log: [] });
    delete file.settings.climb;
    openProjectText(JSON.stringify(file));
    expect(texts()).not.toContain(t('cam.project.directionRenamed'));
  });

  it('keeps register and pick apart per kind', () => {
    const a = document.createElement('input');
    const b = document.createElement('input');
    const ca = vi.spyOn(a, 'click');
    const cb = vi.spyOn(b, 'click');
    registerPicker('drawing', a);
    registerPicker('project', b);
    expect(pickFile('project')).toBe(true);
    expect(cb).toHaveBeenCalledTimes(1);
    expect(ca).not.toHaveBeenCalled();
    registerPicker('drawing', null);
    registerPicker('project', null);
  });
});
