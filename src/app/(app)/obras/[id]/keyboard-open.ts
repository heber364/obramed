// Floating bar and keyboard. On iPhone, position: fixed does not follow the
// keyboard: the bar would sit over the field or the save button. The visible
// screen area (window.visualViewport) shrinks when the keyboard opens; with a
// text field focused and the area much smaller than the largest ever seen, the keyboard
// is open and the bar goes away.

/** How much the visible area must shrink to count as a keyboard (px). */
export const KEYBOARD_SHRINK = 150;

export function keyboardOpen({
  visibleHeight,
  heightNoKeyboard,
  editing,
}: {
  visibleHeight: number;
  heightNoKeyboard: number;
  editing: boolean;
}): boolean {
  return editing && heightNoKeyboard - visibleHeight > KEYBOARD_SHRINK;
}

const NO_KEYBOARD_INPUTS = new Set([
  'button',
  'checkbox',
  'color',
  'file',
  'hidden',
  'image',
  'radio',
  'range',
  'reset',
  'submit',
]);

/** Does the focused element open the keyboard? (text field, number, typed date, text area). */
export function opensKeyboard(
  element: { tagName: string; type?: string; isContentEditable?: boolean } | null,
): boolean {
  if (!element) return false;
  if (element.isContentEditable) return true;
  const tag = element.tagName.toLowerCase();
  if (tag === 'textarea') return true;
  if (tag !== 'input') return false;
  return !NO_KEYBOARD_INPUTS.has((element.type ?? 'text').toLowerCase());
}

/**
 * How much the keyboard covers at the bottom of the screen (px). On iPhone the window (layout)
 * does not shrink with the keyboard: what is fixed at the bottom of the screen stays behind it.
 */
export function keyboardHeight({
  windowHeight,
  visibleHeight,
  offset,
}: {
  windowHeight: number;
  visibleHeight: number;
  /** How much the visible area scrolled down inside the window (visualViewport.offsetTop). */
  offset: number;
}): number {
  return Math.max(0, Math.round(windowHeight - visibleHeight - offset));
}
