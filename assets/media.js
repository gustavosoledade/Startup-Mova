"use strict";
      // Keep the stored object reference stable. Only the rendered element gets a signed URL.
      const movaMediaRequests = new WeakMap();
      function movaPrivateObject(value) {
        try {
          const url = new URL(value);
          if (url.origin !== new URL(movaSupabaseConfig().url).origin) return null;
          const match = url.pathname.match(/^\/storage\/v1\/object\/public\/(capas|festas-media|stories)\/(.+)$/);
          return match && { bucket: match[1], path: decodeURIComponent(match[2]) };
        } catch { return null; }
      }
      function movaMediaAttrs(value) {
        const attr = movaPrivateObject(value) ? "data-mova-media" : "src";
        return attr + '="' + esc(value) + '"';
      }
      async function movaLoadMedia(el) {
        const reference = el.dataset.movaMedia, client = sbNow();
        const object = movaPrivateObject(reference);
        if (!client || !object || movaMediaRequests.has(el)) return;
        movaMediaRequests.set(el, true);
        let delay = 15000;
        try {
          const { data, error } = await client.storage.from(object.bucket).createSignedUrl(object.path, 120);
          if (!el.isConnected || el.dataset.movaMedia !== reference) return;
          if (error || !data?.signedUrl) {
            el.removeAttribute("src");
            return;
          }
          // Preserve playback position by refreshing videos only when they need a new source.
          if (!(el instanceof HTMLVideoElement && !el.paused && el.readyState >= 2)) el.src = data.signedUrl;
          delay = 100000;
        } catch {
          if (el.isConnected) el.removeAttribute("src");
        } finally {
          setTimeout(() => {
            movaMediaRequests.delete(el);
            if (el.isConnected) void movaLoadMedia(el);
          }, delay);
        }
      }
      new MutationObserver((records) => {
        for (const record of records) for (const node of record.addedNodes) {
          if (!(node instanceof Element)) continue;
          if (node.matches("[data-mova-media]")) void movaLoadMedia(node);
          node.querySelectorAll("[data-mova-media]").forEach(movaLoadMedia);
        }
      }).observe(document.documentElement, { childList: true, subtree: true });
