// acquireVsCodeApi() can only be called once per webview lifetime
declare function acquireVsCodeApi(): {
  postMessage(msg: unknown): void;
  getState(): unknown;
  setState(state: unknown): void;
};

const vscodeApi = acquireVsCodeApi();

export function useVsCodeApi() {
  return vscodeApi;
}
