/**
 * jsdom has none of the app's style sheets, and `getComputedStyle(head).position` reads `static` there. In the app the head of
 * the drawing workspace is `position: sticky` (`rooms.css`) except in a narrow sheet at its half rest on a short screen
 * (`shell.css`), so a test that measures with a head says which of the two it has: a rule in the document for
 * `.workspace-head`, taken away with `remove()`, changed with `set()`.
 */
export function headStyle(position: 'sticky' | 'static' = 'sticky') {
  const style = document.createElement('style');
  document.head.append(style);
  const set = (to: 'sticky' | 'static') => {
    style.textContent = `.workspace-head { position: ${to}; }`;
  };
  set(position);
  return { set, remove: () => style.remove() };
}
