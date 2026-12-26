// Rules of the Post sheet with the browser history (issue 117), without DOM,
// so they can be tested. The sheet is a history entry (opening pushes,
// back closes). With a change, it keeps one extra entry with the same
// address: back removes only that entry (the screen does not change) and the sheet asks.

export interface HistoryState {
  /** The sheet pushed the extra entry and it is still there. */
  saved: boolean;
  /** The sheet is already leaving (discard, change of step). */
  leaving: boolean;
  /** Saving: the extra entry leaves first, and saving swaps the sheet for the saved screen. */
  saving: boolean;
}

/** Close by ✕, Esc, backdrop or drag: with a change, ask first. */
export function onAskClose(dirty: boolean): 'perguntar' | 'sair' {
  return dirty ? 'perguntar' : 'sair';
}

/** How many entries to go back to leave the sheet: its own and, if any, the kept one. */
export function inputsToLeave(state: Pick<HistoryState, 'saved'>): number {
  return state.saved ? 2 : 1;
}

/** Keep the extra entry now? Only with a change, once, and outside asking, saving or leaving. */
export function shouldSave(state: HistoryState & { dirty: boolean; asking: boolean }): boolean {
  return state.dirty && !state.saved && !state.asking && !state.saving && !state.leaving;
}

/** Back removed an entry: if it was the kept one, the sheet stays and asks. */
export function onBack(state: HistoryState): 'perguntar' | 'ignorar' {
  if (state.leaving || state.saving || !state.saved) return 'ignorar';
  return 'perguntar';
}
