(() => {
  const REPO = "noobyco/autopush";
  const INSTALL_SCRIPT_URL = `https://noobyco.github.io/autopush/install.sh`;
  const API_URL = `https://api.github.com/repos/${REPO}/releases?per_page=30`;

  const OS_GROUPS = {
    linux: {
      label: "Linux",
      defaultVariant: "linux-appimage",
      fieldLabel: "Package format",
      variants: [
        {
          id: "linux-appimage",
          title: "AppImage",
          desc: "x64 · Self-contained",
          badge: ".AppImage",
          btnLabel: "Linux (AppImage)",
          match: /linux-(x86_64|x64)\.AppImage$|\.AppImage$/i,
          noteTitle: "Make AppImage executable",
          noteDesc: "Run this once in the download folder to launch AutoPush:",
          noteCmd: "chmod +x AutoPush-linux-x86_64.AppImage && ./AutoPush-linux-x86_64.AppImage",
        },
      ],
    },
    macos: {
      label: "macOS",
      defaultVariant: "macos-arm64",
      fieldLabel: "Architecture",
      variants: [
        {
          id: "macos-arm64",
          title: "Apple Silicon",
          desc: "M1, M2, M3, M4 (arm64)",
          badge: ".dmg",
          btnLabel: "macOS (Apple Silicon)",
          match: /darwin-arm64\.dmg$|arm64\.dmg$/i,
          noteTitle: "First launch on macOS",
          noteDesc: "Open the .dmg and drag AutoPush to Applications. If Gatekeeper warns, run:",
          noteCmd: "xattr -dr com.apple.quarantine /Applications/AutoPush.app",
        },
        {
          id: "macos-x64",
          title: "Intel",
          desc: "x86_64 Macs",
          badge: ".dmg",
          btnLabel: "macOS (Intel)",
          match: /darwin-x64\.dmg$|mac-x64\.dmg$/i,
          noteTitle: "First launch on macOS",
          noteDesc: "Open the .dmg and drag AutoPush to Applications. If Gatekeeper warns, run:",
          noteCmd: "xattr -dr com.apple.quarantine /Applications/AutoPush.app",
        },
      ],
    },
    windows: {
      label: "Windows",
      defaultVariant: "windows",
      fieldLabel: "Package format",
      variants: [
        {
          id: "windows",
          title: "Windows (x64)",
          desc: "NSIS installer (.exe)",
          badge: ".exe",
          btnLabel: "Windows (x64)",
          match: /win32-x64\.exe$|\.exe$/i,
          noteTitle: "Windows installation",
          noteDesc: "Run the installer .exe. If SmartScreen warns about an unsigned app, click More info → Run anyway.",
          noteCmd: "",
        },
      ],
    },
  };

  // DOM refs
  const themeColorMeta = document.getElementById("theme-color-meta");
  const themeButtons = Array.from(document.querySelectorAll("[data-theme-value]"));
  const heroBadgeText = document.getElementById("hero-badge-text");
  const osTabButtons = Array.from(document.querySelectorAll("[data-os-group]"));
  const variantLabel = document.getElementById("variant-label");
  const variantGroup = document.getElementById("variant-group");

  const versionRoot = document.getElementById("version-select-root");
  const versionTrigger = document.getElementById("version-trigger");
  const versionValueEl = document.getElementById("version-value");
  const versionListbox = document.getElementById("version-listbox");

  const downloadBtn = document.getElementById("download-btn");
  const downloadBtnLabel = document.getElementById("download-btn-label");
  const downloadSizeBadge = document.getElementById("download-size-badge");
  const statusSkeleton = document.getElementById("status-skeleton");
  const statusText = document.getElementById("status-text");

  const linuxCli = document.getElementById("linux-cli");
  const cmdLinux = document.getElementById("cmd-linux");
  const copyBtn = document.getElementById("copy-btn");

  const osNote = document.getElementById("os-note");
  const osNoteTitle = document.getElementById("os-note-title");
  const osNoteDesc = document.getElementById("os-note-desc");
  const osNoteCmdWrap = document.getElementById("os-note-cmd-wrap");
  const osNoteCmd = document.getElementById("os-note-cmd");
  const copyNoteBtn = document.getElementById("copy-note-btn");

  const checksumLink = document.getElementById("checksum-link");
  const notesLink = document.getElementById("notes-link");

  const assetsCard = document.getElementById("assets-card");
  const assetsCardDesc = document.getElementById("assets-card-desc");
  const assetsCountBadge = document.getElementById("assets-count-badge");
  const assetsList = document.getElementById("assets-list");

  const toastEl = document.getElementById("toast");
  const toastMessage = document.getElementById("toast-message");

  // State
  let releases = [];
  let isLoading = true;
  let selectedGroup = detectOsGroup();
  let selectedVariant = OS_GROUPS[selectedGroup].defaultVariant;
  let selectedVersion = "latest";
  let versionMenuOpen = false;
  let toastTimer = null;

  function detectOsGroup() {
    const ua = navigator.userAgent.toLowerCase();
    if (ua.includes("win")) return "windows";
    if (ua.includes("mac")) return "macos";
    return "linux";
  }

  function getCurrentVariant() {
    const group = OS_GROUPS[selectedGroup];
    return group.variants.find((v) => v.id === selectedVariant) || group.variants[0];
  }

  function formatBytes(bytes) {
    if (!bytes) return "";
    const mb = bytes / (1024 * 1024);
    if (mb < 1) {
      return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    }
    return `${mb.toFixed(mb >= 100 ? 0 : 1)} MB`;
  }

  function formatDate(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    return Number.isNaN(d.getTime())
      ? ""
      : d.toLocaleDateString(undefined, {
          year: "numeric",
          month: "short",
          day: "numeric",
        });
  }

  function showToast(message) {
    toastMessage.textContent = message;
    toastEl.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
    }, 1800);
  }

  function setButtonCopiedState(btn, copied) {
    const copyIcon = btn.querySelector(".copy-icon");
    const checkIcon = btn.querySelector(".check-icon");
    if (copyIcon) copyIcon.hidden = copied;
    if (checkIcon) checkIcon.hidden = !copied;
  }

  async function copyText(text, btn, toastMsg) {
    try {
      await navigator.clipboard.writeText(text.trim());
      setButtonCopiedState(btn, true);
      showToast(toastMsg);
      setTimeout(() => setButtonCopiedState(btn, false), 1500);
    } catch {
      showToast("Copy failed — please copy manually");
    }
  }

  function createSvg(paths, className = "icon") {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("class", className);
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    for (const def of paths) {
      const el = document.createElementNS(ns, def.tag);
      for (const [k, v] of Object.entries(def.attrs)) {
        el.setAttribute(k, String(v));
      }
      svg.appendChild(el);
    }
    return svg;
  }

  const ICONS = {
    check: () => createSvg([{ tag: "path", attrs: { d: "M20 6 9 17l-5-5" } }], "icon select-item-check"),
    download: () =>
      createSvg([
        { tag: "path", attrs: { d: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" } },
        { tag: "polyline", attrs: { points: "7 10 12 15 17 10" } },
        { tag: "line", attrs: { x1: 12, x2: 12, y1: 15, y2: 3 } },
      ]),
    terminal: () =>
      createSvg([
        { tag: "polyline", attrs: { points: "4 17 10 11 4 5" } },
        { tag: "line", attrs: { x1: 12, x2: 20, y1: 19, y2: 19 } },
      ]),
    monitor: () =>
      createSvg([
        { tag: "rect", attrs: { width: 20, height: 14, x: 2, y: 3, rx: 2 } },
        { tag: "line", attrs: { x1: 8, x2: 16, y1: 21, y2: 21 } },
        { tag: "line", attrs: { x1: 12, x2: 12, y1: 17, y2: 21 } },
      ]),
    grid: () =>
      createSvg([
        { tag: "rect", attrs: { width: 7, height: 7, x: 3, y: 3, rx: 1 } },
        { tag: "rect", attrs: { width: 7, height: 7, x: 14, y: 3, rx: 1 } },
        { tag: "rect", attrs: { width: 7, height: 7, x: 14, y: 14, rx: 1 } },
        { tag: "rect", attrs: { width: 7, height: 7, x: 3, y: 14, rx: 1 } },
      ]),
    pkg: () =>
      createSvg([
        { tag: "path", attrs: { d: "m7.5 4.27 9 5.15" } },
        { tag: "path", attrs: { d: "M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" } },
        { tag: "path", attrs: { d: "m3.3 7 8.7 5 8.7-5" } },
        { tag: "path", attrs: { d: "M12 22V12" } },
      ]),
  };

  function classifyAsset(name) {
    if (/linux.*appimage$/i.test(name)) return { label: "Linux · AppImage", badge: ".AppImage", icon: ICONS.terminal };
    if (/darwin-arm64/i.test(name)) return { label: "macOS · Apple Silicon", badge: ".dmg", icon: ICONS.monitor };
    if (/darwin-x64/i.test(name)) return { label: "macOS · Intel", badge: ".dmg", icon: ICONS.monitor };
    if (/win32|windows|\.exe$/i.test(name)) return { label: "Windows · x64", badge: ".exe", icon: ICONS.grid };
    return { label: "Release asset", badge: "file", icon: ICONS.pkg };
  }

  // Render OS tabs state
  function renderOsTabs() {
    for (const btn of osTabButtons) {
      const active = btn.dataset.osGroup === selectedGroup;
      btn.setAttribute("aria-selected", active ? "true" : "false");
      btn.setAttribute("tabindex", active ? "0" : "-1");
    }
  }

  // Render Variant ToggleGroup
  function renderVariants() {
    const group = OS_GROUPS[selectedGroup];
    variantLabel.textContent = group.fieldLabel;
    variantGroup.textContent = "";

    for (const v of group.variants) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "toggle-item";
      btn.setAttribute("role", "radio");
      btn.setAttribute("aria-checked", v.id === selectedVariant ? "true" : "false");
      btn.dataset.variantId = v.id;

      const meta = document.createElement("span");
      meta.className = "toggle-item-meta";

      const title = document.createElement("span");
      title.className = "toggle-item-title";
      title.textContent = v.title;

      const desc = document.createElement("span");
      desc.className = "toggle-item-desc";
      desc.textContent = v.desc;

      meta.appendChild(title);
      meta.appendChild(desc);

      const badge = document.createElement("span");
      badge.className = "badge badge-secondary badge-sm";
      badge.textContent = v.badge;

      btn.appendChild(meta);
      btn.appendChild(badge);

      btn.addEventListener("click", () => {
        selectedVariant = v.id;
        renderVariants();
        renderReleaseState();
      });

      variantGroup.appendChild(btn);
    }
  }

  // Render custom shadcn Select dropdown for versions
  function renderVersionSelect() {
    versionListbox.textContent = "";

    if (!releases.length) {
      versionValueEl.textContent = isLoading ? "Loading…" : "Latest";
      const label = document.createElement("div");
      label.className = "select-group-label";
      label.textContent = isLoading ? "Fetching releases" : "No releases found";
      versionListbox.appendChild(label);
      return;
    }

    const activeLabel =
      selectedVersion === "latest" ? `${releases[0].tag_name} · Latest` : selectedVersion;
    versionValueEl.textContent = activeLabel;

    const groupLabel = document.createElement("div");
    groupLabel.className = "select-group-label";
    groupLabel.textContent = "Releases";
    versionListbox.appendChild(groupLabel);

    releases.forEach((rel, index) => {
      const value = index === 0 ? "latest" : rel.tag_name;
      const isSelected = selectedVersion === value;

      const opt = document.createElement("button");
      opt.type = "button";
      opt.className = "select-item";
      opt.setAttribute("role", "option");
      opt.setAttribute("aria-selected", isSelected ? "true" : "false");
      opt.dataset.value = value;

      const left = document.createElement("span");
      left.className = "select-item-left";

      const tag = document.createElement("span");
      tag.className = "select-item-tag";
      tag.textContent = rel.tag_name;
      left.appendChild(tag);

      if (index === 0) {
        const latestBadge = document.createElement("span");
        latestBadge.className = "badge badge-secondary badge-sm";
        latestBadge.textContent = "Latest";
        left.appendChild(latestBadge);
      } else if (rel.prerelease) {
        const preBadge = document.createElement("span");
        preBadge.className = "badge badge-outline badge-sm";
        preBadge.textContent = "Pre";
        left.appendChild(preBadge);
      }

      opt.appendChild(left);
      opt.appendChild(ICONS.check());

      opt.addEventListener("click", () => {
        selectedVersion = value;
        closeVersionMenu();
        renderVersionSelect();
        renderReleaseState();
        versionTrigger.focus();
      });

      versionListbox.appendChild(opt);
    });
  }

  function openVersionMenu() {
    versionMenuOpen = true;
    versionTrigger.setAttribute("aria-expanded", "true");
    versionListbox.hidden = false;
    const selected = versionListbox.querySelector('[aria-selected="true"]');
    const target = selected || versionListbox.querySelector(".select-item");
    if (target) target.focus();
  }

  function closeVersionMenu() {
    versionMenuOpen = false;
    versionTrigger.setAttribute("aria-expanded", "false");
    versionListbox.hidden = true;
  }

  // Render All Release Assets card
  function renderAssetsCard(release) {
    if (!release) {
      assetsCard.hidden = true;
      return;
    }

    const binaries = (release.assets || []).filter((a) => !/SHA256SUMS/i.test(a.name));
    if (!binaries.length) {
      assetsCard.hidden = true;
      return;
    }

    assetsCardDesc.textContent = `Direct downloads for ${release.tag_name}.`;
    assetsCountBadge.textContent = `${binaries.length} ${binaries.length === 1 ? "file" : "files"}`;
    assetsList.textContent = "";

    for (const asset of binaries) {
      const info = classifyAsset(asset.name);
      const sz = formatBytes(asset.size);

      const row = document.createElement("div");
      row.className = "asset-row";

      const left = document.createElement("div");
      left.className = "asset-info";

      const iconWrap = document.createElement("div");
      iconWrap.className = "asset-icon-wrap";
      iconWrap.appendChild(info.icon());

      const textWrap = document.createElement("div");
      textWrap.className = "asset-text";

      const nameEl = document.createElement("span");
      nameEl.className = "asset-name";
      nameEl.textContent = asset.name;

      const metaEl = document.createElement("span");
      metaEl.className = "asset-meta";
      metaEl.textContent = sz ? `${info.label} · ${sz}` : info.label;

      textWrap.appendChild(nameEl);
      textWrap.appendChild(metaEl);

      left.appendChild(iconWrap);
      left.appendChild(textWrap);

      const right = document.createElement("div");
      right.className = "asset-actions";

      const badge = document.createElement("span");
      badge.className = "badge badge-outline badge-sm asset-badge-format";
      badge.textContent = info.badge;

      const dl = document.createElement("a");
      dl.className = "btn btn-outline btn-icon-sm";
      dl.href = asset.browser_download_url;
      dl.setAttribute("aria-label", `Download ${asset.name}`);
      dl.title = `Download ${asset.name}`;
      dl.appendChild(ICONS.download());

      right.appendChild(badge);
      right.appendChild(dl);

      row.appendChild(left);
      row.appendChild(right);

      assetsList.appendChild(row);
    }

    assetsCard.hidden = false;
  }

  // Main state renderer
  function renderReleaseState() {
    const info = OS_GROUPS[selectedGroup].variants.find((v) => v.id === selectedVariant)
      || getCurrentVariant();
    const isLatest = selectedVersion === "latest";
    const release = isLatest
      ? releases[0]
      : releases.find((r) => r.tag_name === selectedVersion);

    // Hero badge
    if (isLoading) {
      heroBadgeText.textContent = "Loading latest release…";
      heroBadgeText.classList.add("shimmer");
    } else if (releases.length) {
      const latestDate = formatDate(releases[0].published_at);
      heroBadgeText.textContent = latestDate
        ? `${releases[0].tag_name} · Released ${latestDate}`
        : `${releases[0].tag_name} · Latest release`;
      heroBadgeText.classList.remove("shimmer");
    } else {
      heroBadgeText.textContent = "GitHub Releases";
      heroBadgeText.classList.remove("shimmer");
    }

    // Linux terminal one-liner
    if (selectedGroup === "linux") {
      cmdLinux.value = isLatest
        ? `curl -fsSL ${INSTALL_SCRIPT_URL} | sh`
        : `curl -fsSL ${INSTALL_SCRIPT_URL} | AUTOPUSH_VERSION=${selectedVersion} sh`;
      linuxCli.hidden = false;
    } else {
      linuxCli.hidden = true;
    }

    // Loading state
    if (isLoading) {
      downloadBtn.href = `https://github.com/${REPO}/releases/latest`;
      downloadBtn.classList.remove("is-disabled");
      downloadBtnLabel.textContent = `Download for ${info.btnLabel}`;
      downloadSizeBadge.hidden = true;
      statusSkeleton.hidden = false;
      statusText.hidden = true;
      osNote.hidden = true;
      checksumLink.hidden = true;
      assetsCard.hidden = true;
      return;
    }

    statusSkeleton.hidden = true;
    statusText.hidden = false;

    if (!release) {
      downloadBtn.href = `https://github.com/${REPO}/releases`;
      downloadBtn.classList.remove("is-disabled");
      downloadBtnLabel.textContent = `Open ${info.btnLabel} releases`;
      downloadSizeBadge.hidden = true;
      statusText.textContent = "Browse available builds directly on GitHub.";
      osNote.hidden = true;
      checksumLink.hidden = true;
      notesLink.href = `https://github.com/${REPO}/releases`;
      renderAssetsCard(null);
      return;
    }

    const asset = (release.assets || []).find((a) => info.match.test(a.name));
    const date = formatDate(release.published_at);
    const versionLabel = isLatest ? `${release.tag_name} (latest)` : release.tag_name;

    if (asset) {
      const sz = formatBytes(asset.size);
      downloadBtn.href = asset.browser_download_url;
      downloadBtn.classList.remove("is-disabled");
      downloadBtnLabel.textContent = `Download for ${info.btnLabel}`;
      if (sz) {
        downloadSizeBadge.textContent = sz;
        downloadSizeBadge.hidden = false;
      } else {
        downloadSizeBadge.hidden = true;
      }

      statusText.textContent = "";
      const vSpan = document.createElement("span");
      vSpan.textContent = versionLabel;
      statusText.appendChild(vSpan);
      if (date) {
        const dot = document.createElement("span");
        dot.className = "dot";
        dot.setAttribute("aria-hidden", "true");
        dot.textContent = "·";
        const dSpan = document.createElement("span");
        dSpan.textContent = date;
        statusText.appendChild(dot);
        statusText.appendChild(dSpan);
      }

      // Platform note Alert
      if (info.noteTitle || info.noteDesc) {
        osNoteTitle.textContent = info.noteTitle;
        osNoteDesc.textContent = info.noteDesc;
        if (info.noteCmd) {
          osNoteCmd.value = info.noteCmd;
          osNoteCmdWrap.hidden = false;
        } else {
          osNoteCmdWrap.hidden = true;
        }
        osNote.hidden = false;
      } else {
        osNote.hidden = true;
      }
    } else {
      downloadBtn.removeAttribute("href");
      downloadBtn.classList.add("is-disabled");
      downloadBtnLabel.textContent = `No ${info.btnLabel} build in ${release.tag_name}`;
      downloadSizeBadge.hidden = true;
      const available = (release.assets || [])
        .filter((a) => !/SHA256SUMS/i.test(a.name))
        .map((a) => a.name);
      statusText.textContent = available.length
        ? `Available in ${release.tag_name}: ${available.join(", ")}`
        : `${release.tag_name} has no downloadable binaries yet.`;
      osNote.hidden = true;
    }

    // Footer links
    const sums = (release.assets || []).find((a) => /^SHA256SUMS\.txt$/i.test(a.name));
    notesLink.href = release.html_url || `https://github.com/${REPO}/releases`;
    if (sums) {
      checksumLink.href = sums.browser_download_url;
      checksumLink.hidden = false;
    } else {
      checksumLink.hidden = true;
    }

    renderAssetsCard(release);
  }

  // Event listeners: OS Tabs
  osTabButtons.forEach((btn, idx) => {
    btn.addEventListener("click", () => {
      selectedGroup = btn.dataset.osGroup;
      selectedVariant = OS_GROUPS[selectedGroup].defaultVariant;
      renderOsTabs();
      renderVariants();
      renderReleaseState();
    });

    btn.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        const dir = e.key === "ArrowRight" ? 1 : -1;
        const next = osTabButtons[(idx + dir + osTabButtons.length) % osTabButtons.length];
        next.click();
        next.focus();
      }
    });
  });

  // Event listeners: Version Select
  versionTrigger.addEventListener("click", () => {
    if (versionMenuOpen) closeVersionMenu();
    else openVersionMenu();
  });

  versionTrigger.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (!versionMenuOpen) openVersionMenu();
    } else if (e.key === "Escape" && versionMenuOpen) {
      closeVersionMenu();
    }
  });

  versionListbox.addEventListener("keydown", (e) => {
    const items = Array.from(versionListbox.querySelectorAll(".select-item"));
    const idx = items.indexOf(document.activeElement);
    if (e.key === "Escape") {
      e.preventDefault();
      closeVersionMenu();
      versionTrigger.focus();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      const next = items[(idx + 1) % items.length];
      if (next) next.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      const prev = items[(idx - 1 + items.length) % items.length];
      if (prev) prev.focus();
    }
  });

  document.addEventListener("click", (e) => {
    if (versionMenuOpen && !versionRoot.contains(e.target)) {
      closeVersionMenu();
    }
  });

  // Event listeners: Copy buttons
  copyBtn.addEventListener("click", () => {
    copyText(cmdLinux.value, copyBtn, "Install command copied");
  });

  copyNoteBtn.addEventListener("click", () => {
    copyText(osNoteCmd.value, copyNoteBtn, "Command copied to clipboard");
  });

  // Theme management (defaults to "light", supports "dark" and "system")
  const THEME_STORAGE_KEY = "autopush-theme";
  const colorSchemeMedia = window.matchMedia
    ? window.matchMedia("(prefers-color-scheme: dark)")
    : null;

  function getStoredTheme() {
    try {
      const value = localStorage.getItem(THEME_STORAGE_KEY);
      if (value === "light" || value === "dark" || value === "system") return value;
    } catch {
      // ignore storage errors
    }
    return "light";
  }

  let selectedTheme = getStoredTheme();

  function applyTheme(mode) {
    selectedTheme = mode;
    const isDark =
      mode === "dark" || (mode === "system" && Boolean(colorSchemeMedia && colorSchemeMedia.matches));
    document.documentElement.classList.toggle("dark", isDark);
    document.documentElement.dataset.themeMode = mode;
    if (themeColorMeta) {
      themeColorMeta.setAttribute("content", isDark ? "#09090b" : "#ffffff");
    }
    for (const btn of themeButtons) {
      const active = btn.dataset.themeValue === mode;
      btn.setAttribute("aria-checked", active ? "true" : "false");
      btn.setAttribute("tabindex", active ? "0" : "-1");
    }
  }

  function setTheme(mode) {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, mode);
    } catch {
      // ignore storage errors
    }
    applyTheme(mode);
  }

  themeButtons.forEach((btn, idx) => {
    btn.addEventListener("click", () => {
      setTheme(btn.dataset.themeValue);
    });
    btn.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        const dir = e.key === "ArrowRight" ? 1 : -1;
        const next = themeButtons[(idx + dir + themeButtons.length) % themeButtons.length];
        next.click();
        next.focus();
      }
    });
  });

  if (colorSchemeMedia && typeof colorSchemeMedia.addEventListener === "function") {
    colorSchemeMedia.addEventListener("change", () => {
      if (selectedTheme === "system") applyTheme("system");
    });
  }

  applyTheme(selectedTheme);

  // Initial render before fetch completes
  renderOsTabs();
  renderVariants();
  renderVersionSelect();
  renderReleaseState();

  // Fetch GitHub releases
  fetch(API_URL, { headers: { Accept: "application/vnd.github+json" } })
    .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
    .then((data) => {
      releases = (Array.isArray(data) ? data : []).filter((r) => !r.draft);
      isLoading = false;
      selectedVersion = "latest";
      renderVersionSelect();
      renderReleaseState();
    })
    .catch(() => {
      isLoading = false;
      renderVersionSelect();
      renderReleaseState();
    });
})();
