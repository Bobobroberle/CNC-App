/**
 * What a row of the drawing's list must not have any more: a select for its kind, and any field for a depth – both live in
 * the bar of the selection. The depth is matched in either case: the field of a part that is not cut is "Tiefe Kontur 1 (mm)",
 * the others "Frästiefe …" – a match on the lower case alone would let a leftover field in a "Nicht fräsen" row through.
 * (The attribute selector's `i` flag is left out: filtered here, it does not depend on what the DOM implementation knows.)
 */
export function rowControls(row: Element) {
  return {
    kind: row.querySelector('select[aria-label^="Bearbeitung"]'),
    depth: [...row.querySelectorAll('input')].filter((input) =>
      /tiefe/i.test(input.getAttribute('aria-label') ?? ''),
    ),
  };
}

/** `rowControls` of a row that has none */
export const NO_ROW_CONTROLS = { kind: null, depth: [] };
