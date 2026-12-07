const { app, BrowserWindow, ipcMain, dialog } = require("electron");
const { autoUpdater } = require("electron-updater");
const path = require("path");
const fs = require("fs");
const http = require("http");
let mainWindow = null;
let updateCheckInProgress = false;

function sendUpdateStatus(status) {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send("updates:status", status);
}

function configureAutoUpdater() {
  if (!app.isPackaged) return;
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.allowDowngrade = false;
  autoUpdater.on("checking-for-update", () => sendUpdateStatus({ state: "checking" }));
  autoUpdater.on("update-available", (info) => sendUpdateStatus({ state: "available", version: info.version }));
  autoUpdater.on("update-not-available", (info) => sendUpdateStatus({ state: "current", version: info.version }));
  autoUpdater.on("download-progress", (progress) => sendUpdateStatus({ state: "downloading", percent: Math.round(progress.percent) }));
  autoUpdater.on("update-downloaded", (info) => sendUpdateStatus({ state: "downloaded", version: info.version }));
  autoUpdater.on("error", (error) => {
    console.error("Goodnotes update error:", error);
    sendUpdateStatus({ state: "error", message: error.message || "Update check failed" });
  });
}

let productionServer = null;
const APP_ORIGIN = "http://127.0.0.1:5173";
let rendererReady = false;
let closeRequested = false;
let closeApproved = false;
const approvedPdfPaths = new Set();

const hasSingleInstanceLock = app.requestSingleInstanceLock();
if (!hasSingleInstanceLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

async function startProductionServer() {
  const distDirectory = path.resolve(__dirname, "../dist");
  await fs.promises.access(path.join(distDirectory, "index.html"));
  const mimeTypes = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".mjs": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".ico": "image/x-icon",
    ".woff": "font/woff",
    ".woff2": "font/woff2",
    ".wasm": "application/wasm",
  };

  productionServer = http.createServer(async (request, response) => {
    if (request.headers.host !== "127.0.0.1:5173") {
      response.writeHead(403).end("Forbidden");
      return;
    }
    if (request.method !== "GET" && request.method !== "HEAD") {
      response.writeHead(405, { Allow: "GET, HEAD" }).end();
      return;
    }

    try {
      const requestUrl = new URL(request.url || "/", APP_ORIGIN);
      const decodedPath = decodeURIComponent(requestUrl.pathname);
      let filePath = path.resolve(distDirectory, `.${decodedPath}`);
      if (filePath !== distDirectory && !filePath.startsWith(`${distDirectory}${path.sep}`)) {
        response.writeHead(403).end("Forbidden");
        return;
      }

      let stats = null;
      try {
        stats = await fs.promises.stat(filePath);
      } catch {
        // Unknown app routes fall back to the Vite-built entry point.
      }
      if (!stats || stats.isDirectory()) filePath = path.join(distDirectory, "index.html");
      const body = await fs.promises.readFile(filePath);
      const headers = {
        "Content-Type": mimeTypes[path.extname(filePath).toLowerCase()] || "application/octet-stream",
        "Content-Length": body.byteLength,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
      };
      response.writeHead(200, headers);
      if (request.method === "HEAD") response.end();
      else response.end(body);
    } catch (error) {
      console.error("Could not serve the Goodnotes application file:", error);
      response.writeHead(404, { "Cache-Control": "no-store" }).end("Not found");
    }
  });

  await new Promise((resolve, reject) => {
    productionServer.once("error", reject);
    productionServer.listen(5173, "127.0.0.1", () => {
      productionServer.removeListener("error", reject);
      resolve();
    });
  });
}

function createWindow() {
  rendererReady = false;
  closeRequested = false;
  closeApproved = false;
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    title: "Goodnotes",
    backgroundColor: "#ffffff",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  mainWindow.webContents.on("will-navigate", (event, navigationUrl) => {
    if (!navigationUrl.startsWith(`${APP_ORIGIN}/`) && navigationUrl !== APP_ORIGIN) {
      event.preventDefault();
    }
  });

  mainWindow.loadURL(APP_ORIGIN);

  mainWindow.on("close", (event) => {
    if (!rendererReady || closeApproved) return;
    event.preventDefault();
    if (!closeRequested) {
      closeRequested = true;
      mainWindow.webContents.send("app:prepare-close");
    }
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
    rendererReady = false;
    closeRequested = false;
    closeApproved = false;
  });
}


ipcMain.on("app:renderer-ready", () => {
  rendererReady = true;
});

ipcMain.on("app:close-decision", (_event, allowClose) => {
  if (!mainWindow || !closeRequested) return;
  if (allowClose === true) {
    closeApproved = true;
    mainWindow.close();
  } else {
    closeRequested = false;
  }
});

ipcMain.handle("updates:get-version", () => app.getVersion());
ipcMain.handle("updates:check", async () => {
  if (!app.isPackaged) return { state: "development" };
  if (updateCheckInProgress) return { state: "checking" };
  updateCheckInProgress = true;
  try {
    await autoUpdater.checkForUpdates();
    return { state: "checking" };
  } catch (error) {
    sendUpdateStatus({ state: "error", message: error.message || "Update check failed" });
    return { state: "error", message: error.message || "Update check failed" };
  } finally {
    updateCheckInProgress = false;
  }
});
ipcMain.handle("updates:install", () => {
  if (!app.isPackaged) return false;
  autoUpdater.quitAndInstall(false, true);
  return true;
});

ipcMain.handle("dialog:openPdf", async (event) => {
  if (!mainWindow || event.sender !== mainWindow.webContents) return null;
  const result = await dialog.showOpenDialog({
    title: "Select a PDF book",
    properties: ["openFile"],
    filters: [{ name: "PDF Documents", extensions: ["pdf"] }],
  });
  if (result.canceled || !result.filePaths.length) return null;
  const filePath = result.filePaths[0];
  approvedPdfPaths.add(filePath);
  const fileBuffer = await fs.promises.readFile(filePath);
  return {
    filePath,
    fileName: path.basename(filePath, path.extname(filePath)),
    data: new Uint8Array(fileBuffer),
  };
});

ipcMain.handle("pdf:readFromPath", async (event, filePath) => {
  if (!mainWindow || event.sender !== mainWindow.webContents) return null;
  if (!filePath || typeof filePath !== "string" || !approvedPdfPaths.has(filePath)) return null;
  try {
    const fileBuffer = await fs.promises.readFile(filePath);
    return new Uint8Array(fileBuffer);
  } catch (error) {
    console.error("Failed to read PDF from path:", error);
    return null;
  }
});

if (hasSingleInstanceLock) {
  app.whenReady().then(async () => {
    configureAutoUpdater();
    // Remove obsolete encrypted auth-session files from the former cloud-login build.
    try {
      await fs.promises.rm(path.join(app.getPath("userData"), "secure-auth"), { recursive: true, force: true });
    } catch (error) {
      console.warn("Could not remove obsolete local authentication data:", error);
    }
    if (app.isPackaged) {
      try {
        await startProductionServer();
      } catch (error) {
        console.error("Could not start the local Goodnotes server:", error);
        await dialog.showMessageBox({
          type: "error",
          title: "Goodnotes could not start",
          message: "Goodnotes could not open its local application server on port 5173.",
          detail: "Close any other program using 127.0.0.1:5173, then try again.",
        });
        app.quit();
        return;
      }
    }

    createWindow();
    if (app.isPackaged) {
      setTimeout(() => { void autoUpdater.checkForUpdates().catch((error) => console.error("Initial update check failed:", error)); }, 12000);
      setInterval(() => { void autoUpdater.checkForUpdates().catch((error) => console.error("Scheduled update check failed:", error)); }, 6 * 60 * 60 * 1000);
    }

    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });
}

app.on("before-quit", () => {
  if (productionServer) {
    productionServer.close();
    productionServer = null;
  }
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
