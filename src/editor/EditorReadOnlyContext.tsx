import { createContext, useContext } from 'react';

export const EditorReadOnlyContext = createContext<boolean>(false);

export function useEditorReadOnly(): boolean {
  return useContext(EditorReadOnlyContext);
}
