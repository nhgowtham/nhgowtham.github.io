/* Theme toggle and the "More" menu. */
(() => {
  const root = document.documentElement;
  const btn = document.querySelector(".theme-toggle");

  const label = () => {
    if (!btn) return;
    const next = root.dataset.theme === "dark" ? "light" : "dark";
    btn.setAttribute("aria-label", `Switch to ${next} mode`);
  };
  label();

  btn?.addEventListener("click", () => {
    const t = root.dataset.theme === "dark" ? "light" : "dark";
    root.dataset.theme = t;
    try { localStorage.setItem("theme", t); } catch (e) {}
    label();
    document.dispatchEvent(new CustomEvent("themechange", { detail: t }));
  });

  // Follow the system setting until the visitor picks a theme themselves.
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", (e) => {
    let saved = null;
    try { saved = localStorage.getItem("theme"); } catch (err) {}
    if (saved) return;
    root.dataset.theme = e.matches ? "dark" : "light";
    label();
    document.dispatchEvent(new CustomEvent("themechange", { detail: root.dataset.theme }));
  });

  // Close the More menu on outside click or Escape.
  const more = document.querySelector(".nav-more");
  if (more) {
    document.addEventListener("click", (e) => { if (!more.contains(e.target)) more.open = false; });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && more.open) { more.open = false; more.querySelector("summary").focus(); }
    });
  }
})();
