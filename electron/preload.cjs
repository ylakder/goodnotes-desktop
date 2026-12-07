const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("goodnotes", {
  platform: process.platform,
  version: "1.0.0",
  getAppVersion: () => ipcRenderer.invoke("updates:get-version"),
  checkForUpdates: () => ipcRenderer.invoke("updates:check"),
  installUpdate: () => ipcRenderer.invoke("updates:install"),
  onUpdateStatus: (callback) => {
    const listener = (_event, status) => callback(status);
    ipcRenderer.on("updates:status", listener);
    return () => ipcRenderer.removeListener("updates:status", listener);
  },
  openPdfDialog: () => ipcRenderer.invoke("dialog:openPdf"),
  readPdfFromPath: (filePath) => ipcRenderer.invoke("pdf:readFromPath", filePath),
  onPrepareClose: (callback) => {
    const listener = () => callback();
    ipcRenderer.on("app:prepare-close", listener);
    return () => ipcRenderer.removeListener("app:prepare-close", listener);
  },
  reportReady: () => ipcRenderer.send("app:renderer-ready"),
  confirmClose: (allowClose) => ipcRenderer.send("app:close-decision", allowClose === true),
});
