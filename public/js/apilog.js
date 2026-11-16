/*
 * Opens and closes the floating API log panel. The log itself is filled
 * by app.js (it polls /api/netlog); this file only shows or hides it.
 * Written with Claude assistance; reviewed by me.
 */

(() => {
  const button = document.getElementById("apiLogButton");
  const panel = document.getElementById("apiLogPanel");
  const close = document.getElementById("apiLogClose");
  const gameView = document.getElementById("gameView");

  // The button only exists while the game screen is showing.
  const sync = () => {
    button.hidden = gameView.hidden;
    if (gameView.hidden) panel.hidden = true;
  };
  new MutationObserver(sync).observe(gameView, {
    attributes: true,
    attributeFilter: ["hidden"]
  });
  sync();

  button.addEventListener("click", () => { panel.hidden = !panel.hidden; });
  close.addEventListener("click", () => { panel.hidden = true; });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !panel.hidden) panel.hidden = true;
  });
})();