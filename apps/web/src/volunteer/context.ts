import { createContext, useContext } from 'react';
import type { Any, FormSpec } from './common';

// What every dashboard page needs: the loaded workspace, permissions, and one way to run a change (errors shown, data reloaded).
export type Vol = {
  ws: Any; me: Any; manage: boolean; field: boolean; admin: boolean;
  project: Any; setProject: (id: string) => void; page: (p: string) => void;
  reload: () => Promise<void>; act: (fn: () => Promise<Any>, done?: string | ((r: Any) => string)) => Promise<Any>;
  save: Vol['act']; // like act, but throws so an open dialog keeps the input and shows the error
  form: (spec: FormSpec) => void; show: (title: string, body: Any) => void; review: (actionId?: string | null) => Promise<void>; ask: (text: string) => void; toast: (msg: string) => void; newProject: () => void;
};
export const VolContext = createContext<Vol | null>(null);
export const useVol = () => useContext(VolContext)!;
