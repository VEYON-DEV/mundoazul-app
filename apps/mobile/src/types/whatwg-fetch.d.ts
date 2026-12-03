declare module 'whatwg-fetch' {
  /** The XHR-backed fetch export used by React Native, independent of Expo's global override. */
  export function fetch(input: string, init?: RequestInit): Promise<Response>;
}
