(() => {
  const REPO = "noobyco/autopush";
  const INSTALL_SCRIPT_URL = `https://noobyco.github.io/autopush/install.sh`;
  const API_URL = `https://api.github.com/repos/${REPO}/releases?per_page=30`;

  const OS_META = {
    linux: {
      label: "Linux (.AppImage)",
      match: /linux-x64\.AppImage$|\.AppImage$/i,
      note: "Make it executable once: chmod +x AutoPush-linux-x64.AppImage && ./AutoPush-linux-x64.AppImage",
    },
    "macos-arm64": {
      label: "macOS Apple Silicon (.dmg)",
      match: /darwin-arm64\.dmg$|arm64\.dmg$/i,
      note: "Open the .dmg and drag AutoPush to Applications. If Gatekeeper warns: xattr -dr com.apple.quarantine /Applications/AutoPush.app",
    },
    "macos-x64": {
      label: "macOS Intel (.dmg)",
      match: /darwin-x64\.dmg$|mac-x64\.dmg$|(?<!arm64)-x64\.dmg$/i,
      note: "Open the .dmg and drag AutoPush to Applications. If Gatekeeper warns: xattr -dr com.apple.quarantine /Applications/AutoPush.app",
    },
    windows: {
      label: "Windows x64 (.exe)",
      match: /win32-x64\.exe$|\.exe$/i,
      note: "Run the installer .exe. If SmartScreen warns about an unsigned app, click More info → Run anyway.",
    },
  };

  const osSelect = document.getElementById("os-select");
  const versionSelect = document.getElementById("version-select");
  const downloadBtn = document.getElementById("download-btn");
  const statusText = document.getElementById("status-text");
  const linuxCli = document.getElementById("linux-cli");
  const cmdLinux = document.getElementById("cmd-linux");
  const copyBtn = document.getElementById("copy-btn");
  const osNote = document.getElementById("os-note");
  const metaLinks = document.getElementById("meta-links");
  const checksumLink = document.getElementById("checksum-link");
  const notesLink = document.getElementById("notes-link");
  const metaDot = metaLinks.querySelector(".dot");

  let releases = [];

  // Auto-detect OS
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes("win")) osSelect.value = "windows";
  else if (ua.includes("mac")) osSelect.value = "macos-arm64";
  else osSelect.value = "linux";

  function formatBytes(bytes) {
    if (!bytes) return "";
    const mb = bytes / (1024 * 1024);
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

  function render() {
    const os = osSelect.value;
    const info = OS_META[os];
    const chosen = versionSelect.value;
    const isLatest = chosen === "latest";
    const release = isLatest
      ? releases[0]
      : releases.find((r) => r.tag_name === chosen);

    if (os === "linux") {
      cmdLinux.textContent = isLatest
        ? `curl -fsSL ${INSTALL_SCRIPT_URL} | sh`
        : `curl -fsSL ${INSTALL_SCRIPT_URL} | AUTOPUSH_VERSION=${chosen} sh`;
      linuxCli.hidden = false;
    } else {
      linuxCli.hidden = true;
    }

    if (!release) {
      downloadBtn.href = `https://github.com/${REPO}/releases`;
      downloadBtn.classList.remove("is-disabled");
      downloadBtn.textContent = `Open ${info.label} releases`;
      statusText.textContent = "Browse releases on GitHub.";
      osNote.hidden = true;
      metaLinks.hidden = true;
      return;
    }

    const asset = (release.assets || []).find((a) => info.match.test(a.name));
    const versionLabel = release.tag_name + (isLatest ? " (latest)" : "");
    const date = formatDate(release.published_at);

    if (asset) {
      const sz = formatBytes(asset.size);
      downloadBtn.href = asset.browser_download_url;
      downloadBtn.classList.remove("is-disabled");
      downloadBtn.textContent = `Download ${info.label}${sz ? ` · ${sz}` : ""}`;
      statusText.textContent = `${versionLabel}${date ? ` · ${date}` : ""}`;
      if (info.note) {
        osNote.textContent = info.note;
        osNote.hidden = false;
      } else {
        osNote.hidden = true;
      }
    } else {
      downloadBtn.removeAttribute("href");
      downloadBtn.classList.add("is-disabled");
      downloadBtn.textContent = `No ${info.label} build in ${release.tag_name}`;
      statusText.textContent = `${release.tag_name} currently includes: ${
        (release.assets || [])
          .filter((a) => !/SHA256SUMS/i.test(a.name))
          .map((a) => a.name)
          .join(", ") || "no binaries"
      }`;
      osNote.hidden = true;
    }

    const sums = (release.assets || []).find((a) => /^SHA256SUMS\.txt$/i.test(a.name));
    notesLink.href = release.html_url;
    if (sums) {
      checksumLink.href = sums.browser_download_url;
      checksumLink.hidden = false;
      metaDot.hidden = false;
    } else {
      checksumLink.hidden = true;
      metaDot.hidden = true;
    }
    metaLinks.hidden = false;
  }

  osSelect.addEventListener("change", render);
  versionSelect.addEventListener("change", render);

  copyBtn.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(cmdLinux.textContent.trim());
      copyBtn.textContent = "Copied";
      copyBtn.classList.add("copied");
      setTimeout(() => {
        copyBtn.textContent = "Copy";
        copyBtn.classList.remove("copied");
      }, 1500);
    } catch {
      copyBtn.textContent = "Copy manually";
    }
  });

  fetch(API_URL, { headers: { Accept: "application/vnd.github+json" } })
    .then((res) => (res.ok ? res.json() : Promise.reject(new Error("HTTP " + res.status))))
    .then((data) => {
      releases = (Array.isArray(data) ? data : []).filter((r) => !r.draft);
      versionSelect.textContent = "";
      if (!releases.length) {
        const opt = document.createElement("option");
        opt.value = "latest";
        opt.textContent = "No releases yet";
        versionSelect.appendChild(opt);
        render();
        return;
      }
      const first = document.createElement("option");
      first.value = "latest";
      first.textContent = `${releases[0].tag_name} (Latest)`;
      versionSelect.appendChild(first);

      for (const rel of releases.slice(1)) {
        const opt = document.createElement("option");
        opt.value = rel.tag_name;
        opt.textContent = rel.prerelease ? `${rel.tag_name} (Pre)` : rel.tag_name;
        versionSelect.appendChild(opt);
      }
      versionSelect.value = "latest";
      render();
    })
    .catch(() => {
      render();
    });
})();
