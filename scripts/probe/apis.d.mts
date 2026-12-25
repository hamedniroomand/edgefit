export interface SpecEntry {
  api: string;
  kind?: string;
  /** Only look the API up; never call it. */
  lookup?: boolean;
}
export interface Spec {
  apis: SpecEntry[];
  mocked: string[];
  /** The APIs to call in the global scope of a Worker, which must then not start. */
  globalScope: { api: string; form: string }[];
  /** The APIs to call as a Worker loads and in a request, where only the first must work. */
  startup: { api: string }[];
}
export function buildSpec(
  runtime: string,
  options?: { discover?: boolean; mocked?: boolean; drift?: boolean; presence?: boolean },
): Spec;
