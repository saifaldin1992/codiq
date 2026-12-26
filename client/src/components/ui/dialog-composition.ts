/**
 * Whether an Arabic or other composed word is being typed inside a dialog. Its own file, so a page
 * with a box and no dialog does not load the dialog.
 */
import * as React from "react";

export const DialogCompositionContext = React.createContext<{
  isComposing: () => boolean;
  setComposing: (composing: boolean) => void;
  justEndedComposing: () => boolean;
  markCompositionEnd: () => void;
}>({
  isComposing: () => false,
  setComposing: () => {},
  justEndedComposing: () => false,
  markCompositionEnd: () => {},
});

export const useDialogComposition = () => React.useContext(DialogCompositionContext);
