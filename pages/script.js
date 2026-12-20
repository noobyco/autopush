(() => {
  const tabs = Array.from(document.querySelectorAll(".tab[data-os]"));
  const panels = Array.from(document.querySelectorAll(".tab-panel"));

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
})();
