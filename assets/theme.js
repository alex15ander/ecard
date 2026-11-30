(function () {
  var key = "ecard-theme";
  var btn = document.getElementById("themeToggle");
  if (!btn) return;

  function currentTheme() {
    return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
  }

  function applyTheme(theme, persist) {
    document.documentElement.setAttribute("data-theme", theme);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "dark" ? "#000000" : "#F5F5F7");
    btn.setAttribute("aria-label", theme === "dark" ? "切換淺色模式" : "切換深色模式");
    btn.setAttribute("title", theme === "dark" ? "切換淺色" : "切換深色");
    if (persist) {
      try { localStorage.setItem(key, theme); } catch (e) {}
    }
  }

  applyTheme(currentTheme(), false);

  btn.addEventListener("click", function () {
    var next = currentTheme() === "dark" ? "light" : "dark";
    applyTheme(next, true);
    var ev = next === "dark" ? "點擊-切換深色" : "點擊-切換淺色";
    if (window.goatcounter && typeof window.goatcounter.count === "function") {
      window.goatcounter.count({ path: ev, title: ev, event: true });
    }
  });

  try {
    if (!localStorage.getItem(key) && window.matchMedia) {
      var mq = window.matchMedia("(prefers-color-scheme: dark)");
      var onChange = function (e) {
        if (!localStorage.getItem(key)) applyTheme(e.matches ? "dark" : "light", false);
      };
      if (typeof mq.addEventListener === "function") mq.addEventListener("change", onChange);
      else if (typeof mq.addListener === "function") mq.addListener(onChange);
    }
  } catch (e) {}
})();
