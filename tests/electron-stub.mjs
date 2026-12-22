// The parts of Electron that desktop/main.mjs uses, driven by globalThis.host.
const host = () => globalThis.host;
export const app = {
  commandLine: { getSwitchValue: () => "", appendSwitch() {} },
  requestSingleInstanceLock: () => true,
  quit() {},
  whenReady: () => Promise.resolve(),
  getPath: () => host().folder,
  getAppPath: () => host().folder,
  isPackaged: false,
  getVersion: () => "0.0.0",
  on() {},
};
export class BrowserWindow {
  host = host();
  webContents = {
    mainFrame: this.host.frame,
    send: (channel, data) => this.host.onSend(channel, data),
    setWindowOpenHandler() {},
    on() {},
  };
  removeMenu() {}
  loadFile() {}
  isDestroyed() {
    return false;
  }
  isFocused() {
    return true;
  }
}
export class Notification {
  static isSupported() {
    return false;
  }
}
export const Menu = {
  buildFromTemplate: (menu) => menu,
  setApplicationMenu() {},
};
export const nativeImage = {};
export const clipboard = {};
export const shell = {};
export const ipcMain = {
  handle: (name, handler) => {
    host().handlers[name] = handler;
  },
  on() {},
};
export const dialog = {
  showErrorBox: (_title, message) => {
    host().fatal = message;
  },
};
export const protocol = { registerSchemesAsPrivileged() {}, handle() {} };
export const safeStorage = {
  isEncryptionAvailable: () => true,
  getSelectedStorageBackend: () => "stub",
  encryptString: (text) => Buffer.from(text),
  decryptString: (bytes) => bytes.toString(),
};
export const session = {
  defaultSession: {
    setPermissionRequestHandler() {},
    setPermissionCheckHandler() {},
    webRequest: { onBeforeRequest() {} },
  },
};
