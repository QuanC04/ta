/** The HTTP client the dictionary clients use; tests provide `vi.fn()` instead. */
export const FETCH = Symbol('FETCH');

export type FetchFn = (input: string, init?: RequestInit) => Promise<Response>;

export const fetchProvider = {
  provide: FETCH,
  useValue: ((input, init) => fetch(input, init)) satisfies FetchFn,
};
