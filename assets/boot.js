      /* [BOOT] Aguarda 12s para celulares lentos. Nunca troca uma tela que já abriu. */
      window.__movaBooted = false;
      window.__movaBootError = null;
      window.addEventListener("error", function (e) {
        if (!window.__movaBooted) window.__movaBootError = (e && e.message) || "erro desconhecido";
      });
      window.addEventListener("unhandledrejection", function (e) {
        if (!window.__movaBooted) {
          var reason = e && e.reason;
          window.__movaBootError = reason && reason.message ? reason.message : String(reason || "falha ao iniciar");
        }
      });
      setTimeout(function () {
        if (window.__movaBooted) return;
        var view = document.getElementById("view");
        if (view && view.querySelector(".screen:not(#bootFallback), .splash")) return;
        var load = document.getElementById("load");
        if (load) load.hidden = true;
        var msg = document.getElementById("bootMsg");
        var btn = document.getElementById("bootRestore");
        var detail = document.getElementById("bootError");
        if (msg) msg.textContent = "O app demorou para abrir. Tente novamente.";
        if (detail && window.__movaBootError) {
          detail.hidden = false;
          detail.textContent = "Detalhe: " + window.__movaBootError;
        }
        if (btn) btn.hidden = false;
      }, 12000);
    