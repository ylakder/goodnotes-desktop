/// <reference types="vite/client" />

interface GoodnotesBridge {
  platform: string;
  version: string;
  getAppVersion?: () => Promise<string>;
  checkForUpdates?: () => Promise<{ state: string; message?: string }>;
  installUpdate?: () => Promise<boolean>;
  onUpdateStatus?: (callback: (status: { state: string; version?: string; percent?: number; message?: string }) => void) => () => void;
  openPdfDialog?: () => Promise<{
    filePath: string;
    fileName: string;
    data: Uint8Array;
  } | null>;
  readPdfFromPath?: (filePath: string) => Promise<Uint8Array | null>;
  onPrepareClose?: (callback: () => void) => () => void;
  reportReady?: () => void;
  confirmClose?: (allowClose: boolean) => void;
}

interface Window {
  goodnotes?: GoodnotesBridge;
}
