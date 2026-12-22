import { isAbsolute, relative } from "node:path";
import { fileURLToPath } from "node:url";

// Released builds have no reload and no developer tools. The other roles keep
// the usual shortcuts working on macOS: copy, paste, minimise, close and quit.
export function menuTemplate({ packaged, mac }) {
  const view = [
    { role: "resetZoom" },
    { role: "zoomIn" },
    { role: "zoomOut" },
    { type: "separator" },
    { role: "togglefullscreen" },
  ];
  return [
    ...(mac ? [{ role: "appMenu" }] : []),
    { role: "fileMenu" },
    { role: "editMenu" },
    packaged ? { label: "View", submenu: view } : { role: "viewMenu" },
    { role: "windowMenu" },
  ];
}

export function isFileInside(url, folder) {
  try {
    const path = relative(folder, fileURLToPath(url));
    return path !== "" && !path.startsWith("..") && !isAbsolute(path);
  } catch {
    return false;
  }
}
