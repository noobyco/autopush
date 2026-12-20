const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("studio", {
  call: (action, value) => ipcRenderer.invoke("studio", action, value),
  subscribe: (fn) => {
    const listener = (_, data) => fn(data);
    ipcRenderer.on("update", listener);
    return () => ipcRenderer.removeListener("update", listener);
  },
});

contextBridge.exposeInMainWorld("appUpdates", {
  request: (action) => ipcRenderer.invoke("app-update", action),
  subscribe: (fn) => {
    const listener = (_, data) => fn(data);
    ipcRenderer.on("app-update", listener);
    return () => ipcRenderer.removeListener("app-update", listener);
  },
});

contextBridge.exposeInMainWorld("dragClip", (id) => ipcRenderer.send("drag-clip", id));
ipcRenderer.on("exit-clip", () => window.dispatchEvent(new Event("exit-clip")));
