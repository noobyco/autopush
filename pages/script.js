(() => {
  const REPO = "noobyco/autopush-releases";
  const INSTALL_SCRIPT_URL = `https://noobyco.github.io/autopush-releases/install.sh`;
  const API_URL = `https://api.github.com/repos/${REPO}/releases?per_page=30`;

  const tabs = Array.from(document.querySelectorAll(".tab[data-os]"));
  const panels = Array.from(document.querySelectorAll(".tab-panel"));
  const select = document.getElementById("version-select");
  const releaseMeta = document.getElementById("release-meta");
  const linuxCmd = document.getElementById("cmd-linux-one");
  const dlLinux = document.getElementById("dl-linux");
  const dlMacos = document.getElementById("dl-macos");
  const dlWindows = document.getElementById("dl-windows");
  const checksumRow = document.getElementById("checksum-row");
  const checksumLink = document.getElementById("checksum-link");
  const releasePageLink = document.getElementById("release-page-link");

  let releases = [];

  function selectOs(os) {
    for (const tab of tabs) {
      const active = tab.dataset.os === os;
      tab.setAttribute("aria-selected", String(active));
    }
    for (const panel of panels) {
      panel.classList.toggle("active", panel.id === `panel-${os}`);
    }
  }

  for (const tab of tabs) {
    tab.addEventListener("click", () => selectOs(tab.dataset.os));
  }

  // Auto-select visitor OS
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes("win")) selectOs("windows");
  else if (ua.includes("mac")) selectOs("macos");
  else selectOs("linux");

  function formatBytes(bytes) {
    if (!bytes) return "";
    const mb = bytes / (1024 * 1024);
    return `${mb.toFixed(mb >= 100 ? 0 : 1)} MB`;
  }

  function formatDate(iso) {
    if (!iso) return "";
    const date = new Date(iso);
    return Number.isNaN(date.getTime())
      ? ""
      : date.toLocaleDateString(undefined, {
          year: "numeric",
          month: "short",
          day: "numeric",
        });
  }

  function clear(el) {
    while (el.firstChild) el.removeChild(el.firstChild);
  }

  function makeButton(href, label, primary = true) {
    const a = document.createElement("a");
    a.className = `btn btn-sm ${primary ? "btn-primary" : "btn-secondary"}`;
    a.href = href;
    a.rel = "noreferrer";
    a.textContent = label;
    return a;
  }

  function makeUnavailable(text) {
    const span = document.createElement("span");
    span.className = "btn btn-sm btn-disabled";
    span.textContent = text;
    return span;
  }

  function findAsset(release, pattern) {
    return (release?.assets || []).find((a) => pattern.test(a.name));
  }

  function renderSelectedVersion() {
    const chosen = select.value;
    const isLatest = chosen === "latest";
    const release = isLatest
      ? releases[0]
      : releases.find((r) => r.tag_name === chosen);

    // Update Linux one-liner
    if (isLatest) {
      linuxCmd.textContent = `curl -fsSL ${INSTALL_SCRIPT_URL} | sh`;
    } else {
      linuxCmd.textContent = `curl -fsSL ${INSTALL_SCRIPT_URL} | AUTOPUSH_VERSION=${chosen} sh`;
    }

    clear(dlLinux);
    clear(dlMacos);
    clear(dlWindows);

    if (!release) {
      releaseMeta.textContent =
        "Could not load release list right now. Check the Releases page directly.";
      dlLinux.appendChild(
        makeButton(`https://github.com/${REPO}/releases`, "Open Releases"),
      );
      dlMacos.appendChild(
        makeButton(`https://github.com/${REPO}/releases`, "Open Releases"),
      );
      dlWindows.appendChild(
        makeButton(`https://github.com/${REPO}/releases`, "Open Releases"),
      );
      checksumRow.hidden = true;
      return;
    }

    const published = formatDate(release.published_at);
    const label = release.tag_name + (isLatest ? " (latest)" : "");
    releaseMeta.textContent = published
      ? `Selected: ${label} · Released ${published}`
      : `Selected: ${label}`;

    // Linux assets
    const linuxTar = findAsset(release, /linux-x64\.tar\.gz$/i);
    const linuxApp = findAsset(release, /linux-x64\.AppImage$/i);
    if (linuxTar) {
      const sz = formatBytes(linuxTar.size);
      dlLinux.appendChild(
        makeButton(
          linuxTar.browser_download_url,
          `Download .tar.gz${sz ? ` (${sz})` : ""}`,
        ),
      );
    }
    if (linuxApp) {
      const sz = formatBytes(linuxApp.size);
      dlLinux.appendChild(
        makeButton(
          linuxApp.browser_download_url,
          `AppImage${sz ? ` (${sz})` : ""}`,
          !linuxTar,
        ),
      );
    }
    if (!linuxTar && !linuxApp) {
      dlLinux.appendChild(makeUnavailable("No Linux build in this release"));
    }

    // macOS assets
    const macArm = findAsset(release, /darwin-arm64\.zip$/i);
    const macX64 = findAsset(release, /darwin-x64\.zip$/i);
    if (macArm) {
      dlMacos.appendChild(makeButton(macArm.browser_download_url, "Apple Silicon (.zip)"));
    }
    if (macX64) {
      dlMacos.appendChild(
        makeButton(macX64.browser_download_url, "Intel (.zip)", !macArm),
      );
    }
    if (!macArm && !macX64) {
      dlMacos.appendChild(makeUnavailable("Coming soon"));
    }

    // Windows assets
    const winZip = findAsset(release, /win32-x64\.zip$|\.exe$/i);
    if (winZip) {
      const sz = formatBytes(winZip.size);
      dlWindows.appendChild(
        makeButton(
          winZip.browser_download_url,
          `Download Windows${sz ? ` (${sz})` : ""}`,
        ),
      );
    } else {
      dlWindows.appendChild(makeUnavailable("Coming soon"));
    }

    // Checksum + release notes
    const sums = findAsset(release, /^SHA256SUMS\.txt$/i);
    releasePageLink.href = release.html_url;
    if (sums) {
      checksumLink.href = sums.browser_download_url;
      checksumLink.hidden = false;
      checksumRow.querySelector(".sep").hidden = false;
    } else {
      checksumLink.hidden = true;
      checksumRow.querySelector(".sep").hidden = true;
    }
    checksumRow.hidden = false;
  }

  select.addEventListener("change", renderSelectedVersion);

  // Copy buttons
  for (const btn of document.querySelectorAll(".copy-btn[data-copy]")) {
    btn.addEventListener("click", async () => {
      const target = document.getElementById(btn.dataset.copy);
      if (!target) return;
      try {
        await navigator.clipboard.writeText(target.textContent.trim());
        const prev = btn.textContent;
        btn.textContent = "Copied";
        btn.classList.add("copied");
        setTimeout(() => {
          btn.textContent = prev;
          btn.classList.remove("copied");
        }, 1600);
      } catch {
        btn.textContent = "Select & copy";
      }
    });
  }

  // Load releases from GitHub API
  fetch(API_URL, { headers: { Accept: "application/vnd.github+json" } })
    .then((res) => (res.ok ? res.json() : Promise.reject(new Error("HTTP " + res.status))))
    .then((data) => {
      releases = (Array.isArray(data) ? data : []).filter((r) => !r.draft);
      clear(select);
      if (!releases.length) {
        const opt = document.createElement("option");
        opt.value = "latest";
        opt.textContent = "No releases yet";
        select.appendChild(opt);
        renderSelectedVersion();
        return;
      }
      const latestOpt = document.createElement("option");
      latestOpt.value = "latest";
      latestOpt.textContent = `${releases[0].tag_name} (Latest)`;
      select.appendChild(latestOpt);

      for (const rel of releases.slice(1)) {
        const opt = document.createElement("option");
        opt.value = rel.tag_name;
        opt.textContent = rel.prerelease
          ? `${rel.tag_name} (Pre-release)`
          : rel.tag_name;
        select.appendChild(opt);
      }
      select.value = "latest";
      renderSelectedVersion();
    })
    .catch(() => {
      renderSelectedVersion();
    });
})();
