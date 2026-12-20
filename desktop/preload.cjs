const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("studio", {
  call: (action, value) => ipcRenderer.invoke("studio", action, value),
  subscribe: (fn) => {
    const listener = (_, data) => fn(data);
    ipcRenderer.on("update", listener);
    return () => ipcRenderer.removeListener("update", listener);
  },
});
