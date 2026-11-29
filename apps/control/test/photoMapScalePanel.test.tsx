// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PhotoMapPanel } from '../src/components/PhotoMapPanel';
import { calibratedResult, type ScaleResult } from '../src/lib/scanScale';
import { useMachine } from '../src/store/machine';
import { usePhotoMap } from '../src/store/photomap';
import { DEFAULT_SETTINGS, useWorkshop } from '../src/store/workshop';

// The panel says what the last scan did about the scale of its surface, in one quiet line – never a control – and,
// while the probe runs, that the scale is being checked instead of "picture 0 of N".

// jsdom has no observers; the segmented controls want them
class Quiet {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal('ResizeObserver', Quiet);

afterEach(() => {
  cleanup();
  usePhotoMap.setState({ lastScale: null, scan: null, scale: null });
});

const result = (o: Partial<ScaleResult>): ScaleResult => ({ ...calibratedResult(-50), ...o });

describe('the scale line of the photo map panel', () => {
  it('says nothing before a scan, and nothing for a scan that did not probe', () => {
    render(<PhotoMapPanel />);
    expect(screen.queryByTestId('scan-scale')).toBeNull();
    act(() => usePhotoMap.setState({ lastScale: result({}) }));
    expect(screen.queryByTestId('scan-scale')).toBeNull();
  });

  it.each([
    [
      'applied',
      { source: 'measured', factor: 0.68, x: 0.69, y: 0.67 },
      'Gemessen: 0,68 × kalibriert (32 % kleiner) – der Scan hat damit geplant und gelegt.',
    ],
    [
      'applied',
      { source: 'measured', factor: 1.11, x: 1.11, y: 1.11 },
      'Gemessen: 1,11 × kalibriert (11 % größer) – der Scan hat damit geplant und gelegt.',
    ],
    [
      'checked',
      { source: 'measured', inBand: true, x: 1.0015, y: 0.9985 },
      'Geprüft: 0 % Abweichung, unter 3 % – es gilt die Kalibrierung.',
    ],
    [
      'map',
      { source: 'map', factor: 0.68 },
      'Von der Karte übernommen: 0,68 × kalibriert (derselbe Z-Nullpunkt).',
    ],
    [
      'unclear',
      { reason: 'margin' },
      'Nicht geprüft (zu wenig Struktur, ein sich wiederholendes Muster oder ein Bild, das nicht zur Ruhe kam) – es gilt die Kalibrierung.',
    ],
    [
      'unclear',
      { reason: 'lateral' },
      'Nicht geprüft (das Bild verschob sich anders als erwartet (quer zur Fahrt oder weiter als gesucht), oder die Strecke war zu kurz für eine Aussage) – es gilt die Kalibrierung.',
    ],
    [
      'unclear',
      { reason: 'edge-high' },
      'Nicht geprüft (der Wert lag außerhalb von 0,6–1,5, dem Bereich, den die Probefahrt sicher beantwortet, oder die Maschine fuhr nicht so weit wie gemeldet) – es gilt die Kalibrierung.',
    ],
    [
      'checked',
      { source: 'measured', inBand: true, x: 1.0299, y: 1.0299 },
      'Geprüft: 2 % Abweichung, unter 3 % – es gilt die Kalibrierung.',
    ],
    [
      'unclear',
      { reason: 'video' },
      'Nicht geprüft (das Bild dieser Kamera lässt sich nicht ausmessen (Kamera des Geräts oder Stream ohne Freigabe)) – es gilt die Kalibrierung.',
    ],
  ] as const)('%s', (kind, o, text) => {
    render(<PhotoMapPanel />);
    act(() => usePhotoMap.setState({ lastScale: result(o as Partial<ScaleResult>) }));
    const block = screen.getByTestId('scan-scale');
    expect(block.getAttribute('data-kind')).toBe(kind);
    expect(block.getAttribute('data-source')).toBe(
      (o as { source?: string }).source ?? 'calibrated',
    );
    expect(screen.getByTestId('scan-scale-line').textContent).toBe(text);
  });

  it('says that a map made at another Z zero takes no pictures – and nothing where it was made at this one', () => {
    useWorkshop.setState({
      settings: {
        ...DEFAULT_SETTINGS,
        camera: { ...DEFAULT_SETTINGS.camera, pxPerMm: 10, focusHeight: 50 },
      },
    });
    useMachine.setState({
      connection: 'connected',
      status: { state: 'Idle', mpos: [0, 0, 0], wpos: [0, 0, 0], wco: [0, 0, -50] } as never,
    });
    render(<PhotoMapPanel />);
    act(() => usePhotoMap.setState({ scale: { factor: 0.68, z: 0 } }));
    expect(screen.queryByTestId('scan-scale-mismatch')).toBeNull();
    act(() =>
      useMachine.setState({
        status: { state: 'Idle', mpos: [0, 0, 0], wpos: [0, 0, 0], wco: [0, 0, -80] } as never,
      }),
    );
    expect(screen.getByTestId('scan-scale-mismatch').textContent).toBe(
      'Die Karte entstand bei einem anderen Z-Nullpunkt: Es kommen keine Bilder dazu – Karte leeren oder neu scannen.',
    );
    act(() => usePhotoMap.setState({ scale: null }));
    expect(screen.queryByTestId('scan-scale-mismatch')).toBeNull();
    useMachine.setState({ connection: 'disconnected', status: null });
  });

  it('is not shown while a scan runs; the probe is said instead of "picture 0 of N"', () => {
    render(<PhotoMapPanel />);
    act(() =>
      usePhotoMap.setState({
        lastScale: result({ source: 'map', factor: 0.68 }),
        scan: { done: 0, total: 9, startedAt: Date.now(), unit: 'pictures', probing: true },
      }),
    );
    expect(screen.queryByTestId('scan-scale')).toBeNull();
    const line = screen.getByTestId('scan-progress');
    expect(line.textContent).toBe('Maßstab der Fläche wird geprüft …');
    expect(line.getAttribute('data-probing')).toBe('1');
    // the probe is over: the pictures count again
    act(() =>
      usePhotoMap.setState({
        scan: { done: 0, total: 9, startedAt: Date.now(), unit: 'pictures' },
      }),
    );
    expect(screen.getByTestId('scan-progress').textContent).toContain('Bild 0 von 9');
  });
});
