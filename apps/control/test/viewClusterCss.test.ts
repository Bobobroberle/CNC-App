import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (file: string) => readFileSync(join(__dirname, '../src/styles', file), 'utf8');
const px = (value: string, unit: string) => parseFloat(value) * (unit === 'rem' ? 16 : 1);

/**
 * The cluster of the view buttons lies in a column until the picture is too short for it, then in a row
 * (`stage.css`). A condition of a container query cannot read a custom property, so its threshold is a number in the
 * style sheet – and a larger `--target` (or a bigger gap) would make it too low without anything failing in a browser
 * that is not looked at. This holds the number to what it stands for.
 */
describe('where the view buttons lie', () => {
  const stage = read('stage.css');
  const theme = read('theme.css');

  // every value `--target` takes in theme.css, in px
  const targets = [...theme.matchAll(/--target:\s*([\d.]+)(rem|px)\s*;/g)].map((m) =>
    px(m[1]!, m[2]!),
  );
  const margin = px('0.5', 'rem');
  const gap = px('0.5', 'rem');

  it('reads the tokens it is held against', () => {
    expect(targets.length).toBeGreaterThanOrEqual(2);
    expect(Math.max(...targets)).toBeGreaterThanOrEqual(48);
  });

  it('keeps the margin and the gap that the threshold counts', () => {
    expect(stage).toMatch(/\.view-cluster \{[^}]*top: 0\.5rem;[^}]*right: 0\.5rem;/);
    expect(stage).toMatch(/\.view-cluster \{[^}]*gap: 0\.5rem;/);
    expect(stage).toMatch(/@container view-cluster \([^)]*\) \{[^}]*bottom: 0\.5rem;/);
  });

  it('turns into a row only below the height a column of four needs at the largest token', () => {
    const query = /@container view-cluster \(max-height: (\d+)px\)/.exec(stage);
    expect(query, 'the container query of the cluster').not.toBeNull();
    const threshold = Number(query![1]);
    const column = 4 * Math.max(...targets) + 3 * gap + 2 * margin;
    expect(threshold).toBeGreaterThanOrEqual(column);
    // and not wastefully above it: a taller picture than the column needs two targets more is never a row
    expect(threshold).toBeLessThan(column + 2 * Math.min(...targets));
  });

  it('is its own size container and takes no touch for the picture below it', () => {
    expect(stage).toMatch(/\.view-cluster-host \{[^}]*pointer-events: none;/);
    expect(stage).toMatch(/\.view-cluster-host \{[^}]*container: view-cluster \/ size;/);
    expect(stage).toMatch(/\.view-cluster \{[^}]*pointer-events: auto;/);
    // the picture's own containment is left as it was: only the width is a container there
    expect(stage).toMatch(/\.stage-main \{[^}]*container-type: inline-size;/);
    expect(stage).not.toMatch(/\.stage-canvas \{[^}]*container/);
  });

  it('shows the hand that is on by more than colour', () => {
    expect(stage).toMatch(
      /\.view-cluster \[data-slot='button'\]\[data-pressed\] \{[^}]*border-width: 2px;/,
    );
  });
});
