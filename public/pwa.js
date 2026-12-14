"use strict";
(() => {
  if (location.protocol === "file:" || !("serviceWorker" in navigator)) return;
  navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch(error => {
    console.warn("No se pudo habilitar la pantalla de reconexión.", error);
  });
  if (window.matchMedia("(display-mode: standalone)").matches) return;
  const install = document.createElement("button");
  install.className = "secondary";
  install.type = "button";
  install.textContent = "Instalar";
  install.title = "Instalar Mi Oficina en este equipo";
  install.hidden = true;
  document.querySelector(".office-actions").prepend(install);
  let prompt;
  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    prompt = event;
    install.hidden = false;
  });
  install.addEventListener("click", async () => {
    if (!prompt) return;
    const request = prompt;
    prompt = null;
    install.hidden = true;
    await request.prompt();
  });
  window.addEventListener("appinstalled", () => install.remove());
})();
