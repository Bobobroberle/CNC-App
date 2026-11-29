// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { MachineStatus } from '@lowrider/fluidnc-client';
import {
  cameraNow,
  nominalZ,
  scaleMismatch,
  startPhotoMap,
  usePhotoMap,
} from '../src/store/photomap';
import { useMachine } from '../src/store/machine';
import { DEFAULT_SETTINGS, useWorkshop } from '../src/store/workshop';

// What the map's scale is keyed on: the nominal machine Z (camera height + Z zero). A map made at a scale is laid at it only at
// that height; a Z zero that moved, or a calibration that changed, takes the scale away.

const status = (z: number): MachineStatus =>
  ({ state: 'Idle', mpos: [0, 0, 0], wpos: [0, 0, 0], wco: [0, 0, z] }) as unknown as MachineStatus;

beforeEach(() => {
  useWorkshop.setState({
    settings: {
      ...DEFAULT_SETTINGS,
      camera: { ...DEFAULT_SETTINGS.camera, pxPerMm: 10, focusHeight: 50 },
    },
  });
  useMachine.setState({ connection: 'connected', status: status(-50) });
  usePhotoMap.setState({ scale: null, lastScale: null, tiles: 0, scan: null });
});

afterEach(() => {
  useMachine.setState({ connection: 'disconnected', status: null });
  usePhotoMap.setState({ scale: null, lastScale: null });
});

describe('the camera the map is laid with, by height', () => {
  it('the nominal Z is the camera height plus the Z zero – none without a status or a height', () => {
    expect(nominalZ()).toBe(0);
    useMachine.setState({ status: status(-80) });
    expect(nominalZ()).toBe(-30);
    useMachine.setState({ status: null });
    expect(nominalZ()).toBeNull();
    useMachine.setState({ status: status(-50) });
    useWorkshop.setState({
      settings: { ...DEFAULT_SETTINGS, camera: { ...DEFAULT_SETTINGS.camera, focusHeight: null } },
    });
    expect(nominalZ()).toBeNull();
  });

  it('at the map’s own height the camera is the calibration at its factor; at another height, or with no status, the calibration itself', () => {
    usePhotoMap.setState({ scale: { factor: 0.68, z: 0 } });
    expect(cameraNow().pxPerMm).toBeCloseTo(6.8, 9);
    // the Z zero moved by more than the tolerance: the map's factor does not hold there
    useMachine.setState({ status: status(-80) });
    expect(cameraNow().pxPerMm).toBe(10);
    // no status (a link lost): the height is unknown, the calibration is what is left – which is why a scan carries its own camera
    useMachine.setState({ status: null });
    expect(cameraNow().pxPerMm).toBe(10);
  });

  it('a map without a scale is at the calibration, the very same object (nothing else may change at factor 1)', () => {
    expect(cameraNow()).toBe(useWorkshop.getState().settings.camera);
  });

  it('a Z zero that moved under a scaled map is a mismatch (no pictures are laid, the panel says so); the same height, no scale, or no status is none', () => {
    expect(scaleMismatch()).toBe(false);
    usePhotoMap.setState({ scale: { factor: 0.68, z: 0 } });
    expect(scaleMismatch()).toBe(false);
    useMachine.setState({ status: status(-80) });
    expect(scaleMismatch()).toBe(true);
    // back at the height: the map takes pictures again
    useMachine.setState({ status: status(-50.02) });
    expect(scaleMismatch()).toBe(false);
    useMachine.setState({ status: null });
    expect(scaleMismatch()).toBe(false);
  });
});

describe('a changed calibration takes the map’s scale away', () => {
  it('also where no picture lies yet, and with pictures the map goes too', () => {
    const stop = startPhotoMap();
    try {
      usePhotoMap.setState({ scale: { factor: 0.68, z: 0 }, tiles: 0 });
      useWorkshop.setState({
        settings: {
          ...useWorkshop.getState().settings,
          camera: { ...useWorkshop.getState().settings.camera, pxPerMm: 11 },
        },
      });
      expect(usePhotoMap.getState().scale).toBeNull();
      // a scale that is not the calibration's: a changed focus height too
      usePhotoMap.setState({ scale: { factor: 0.68, z: 0 } });
      useWorkshop.setState({
        settings: {
          ...useWorkshop.getState().settings,
          camera: { ...useWorkshop.getState().settings.camera, focusHeight: 60 },
        },
      });
      expect(usePhotoMap.getState().scale).toBeNull();
      // a change of something that has nothing to do with the picture leaves it
      usePhotoMap.setState({ scale: { factor: 0.68, z: 10 } });
      useWorkshop.setState({
        settings: { ...useWorkshop.getState().settings, companionUrl: 'http://pi.test:8080' },
      });
      expect(usePhotoMap.getState().scale).toEqual({ factor: 0.68, z: 10 });
    } finally {
      stop();
    }
  });
});

describe('clearing the map', () => {
  it('takes the scale and the panel’s line about the last scan with it', () => {
    usePhotoMap.setState({
      scale: { factor: 0.68, z: 0 },
      lastScale: {
        factor: 0.68,
        source: 'measured',
        inBand: false,
        reason: null,
        x: 0.68,
        y: 0.68,
        scores: { x: 0.4, y: 0.4 },
        hopsMm: { x: 30, y: 16 },
        probeStops: 3,
        z: 0,
        mapCleared: null,
      },
    });
    usePhotoMap.getState().clear();
    expect(usePhotoMap.getState().scale).toBeNull();
    expect(usePhotoMap.getState().lastScale).toBeNull();
  });
});
