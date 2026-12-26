      "use strict";
      /* [BOOT] Alguns previews/iframes lançam exceção ao acessar localStorage.
         Se for o caso, usa memória temporária: o app abre igual, só não persiste. */
      try {
        localStorage.setItem("__mova_test__", "1");
        localStorage.removeItem("__mova_test__");
      } catch (e) {
        const mem = {};
        Object.defineProperty(window, "localStorage", {
          value: {
            getItem: (k) => (k in mem ? mem[k] : null),
            setItem: (k, v) => { mem[k] = String(v); },
            removeItem: (k) => { delete mem[k]; },
          },
          configurable: true,
        });
      }
      /* =====================================================================
   MOVA — MAPA DE ARQUITETURA FUTURA (Supabase) · LEIA ANTES DE LIGAR O BACKEND
   =====================================================================
   ESTADO HOJE: Fases 0 a 5 ligadas — mova-config.js + SDK @supabase/supabase-js v2
   (CDN, defer) + cliente único criado em um só ponto. Sem URL/chave
   publishable preenchidas, o app abre em modo prévia local (o localStorage
   é só cache de interface, não banco de dados). Com a configuração
   preenchida, o módulo "LIGAÇÃO REAL — FASES 1 A 5" (antes do bloco
   "Carregamento por seção") sobrescreve os métodos api.* e ações A.* para
   falar com o Supabase: auth/perfil, organizações, festas/lotes/cupons,
   RSVP/ingressos (RPCs), lista de espera, convidados/check-in, despesas,
   equipe, salvos/interesses/follows, posts, denúncias/suporte/moderação,
   concierge/claim e quota. Em modo conectado o localStorage guarda só
   preferências de UI. Sem credenciais, tudo continua na prévia local.
   Os comentários [SUPABASE] da camada api base descrevem a prévia local;
   o caminho conectado está no módulo do fim do script.
   BANCO: schema-mova-v1.sql (33 tabelas, RLS, RPCs e buckets).
   COMO LIGAR: 1) rodar o schema-mova-v1.sql no projeto Supabase (PartyMova);
   2) criar os buckets capas, festas-media, stories, avatares, organizacoes;
   3) preencher URL + chave publishable (antiga anon) em mova-config.js
      (quem protege os dados é o RLS — NUNCA service_role/secret no front);
   4) substituir cada ponto [SUPABASE] pelo call indicado, um módulo por vez;
   5) pagamentos/webhooks só em Edge Functions (segredo nunca no front).
   TIPOS DE CONTA: Usuário (pessoa física) e Empresa (pessoa jurídica) são
   o mesmo auth.users com perfis.tipo_conta; Administração é papel interno
   (perfis.papel_interno / claim no JWT), nunca cadastro público.
   ===================================================================== */
      /* =====================================================================
   GUIA DE LEITURA DESTE ARQUIVO (para o dev de backend — Gustavo)
   ---------------------------------------------------------------------
   1) CSS no <style>: identidade escura/verde, gota fluida, dock de vidro.
      Ícones são SVG de traço branco (objeto ICONS + função I/IC).
      NÃO usar emoji colorido na interface — quebra a identidade.
   2) Estado global S é só cache de sessão + save() em localStorage.
      Dados de domínio entram/saem sempre pela camada api.* (cada método
      traz o aviso [SUPABASE]). No backend, a sessão vem do Supabase Auth
      e save() some.
   3) V.* = telas (views) que retornam HTML. A.* = ações dos botões
      (data-a="nome:argumento"). render() desenha a tela atual.
   4) Módulos no fim do arquivo sobrescrevem telas/ações anteriores
      (auth, agenda, concierge/claim, capa/galeria/limites). Ao migrar,
      leia de baixo pra cima: a última definição é a que vale.
   5) Avisos de integração, pesquisáveis no editor:
      [SUPABASE] = call de banco/auth/storage/realtime/RPC/Edge Function
      [BACKEND]  = serviço fora do Supabase (vídeo, mapa, e-mail)
      [PAGAMENTO]= Mercado Pago/assinatura/webhook (segredo só no servidor)
      [PUSH]     = notificação push/e-mail/WhatsApp
      Índice completo: ~/workspace/startup-festas/mapa-supabase.md
   ===================================================================== */
      const $ = (s) => document.querySelector(s),
        $$ = (s) => [...document.querySelectorAll(s)];
      const esc = (s) =>
        String(s ?? "").replace(
          /[&<>"']/g,
          (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
        );
      const brl = (v) =>
        "R$ " +
        Number(v || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      // UUID temporário para a prévia; o servidor será a fonte final dos IDs.
      const uid = () =>
        crypto.randomUUID ? crypto.randomUUID() : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
          const r = (Math.random() * 16) | 0;
          return (c === "x" ? r : (r & 3) | 8).toString(16);
        });
      const todayStr = () => new Date().toISOString().slice(0, 10);
      const fmtDate = (d) => {
        if (!d) return "";
        const x = new Date(d + "T12:00");
        return x.toLocaleDateString("pt-BR", { weekday: "short", day: "numeric", month: "short" });
      };
      const daysLeft = (d) => Math.round((new Date(d + "T12:00") - new Date(todayStr() + "T12:00")) / 864e5);
      const whenLabel = (d) => {
        const n = daysLeft(d);
        return n < 0 ? "Já foi" : n === 0 ? "É hoje" : n === 1 ? "Amanhã" : "Em " + n + " dias";
      };
      const GRADS = [
        "linear-gradient(150deg,#123524,#4be38f)",
        "linear-gradient(150deg,#2a1450,#b26bff)",
        "linear-gradient(150deg,#4a1f0f,#ff9a3d)",
        "linear-gradient(150deg,#0f2a3a,#5ec8ff)",
        "linear-gradient(150deg,#3a0f2a,#ff6bb0)",
        "linear-gradient(150deg,#3a3410,#ffc24b)",
        "linear-gradient(150deg,#0f3a3a,#3ddad7)",
        "linear-gradient(150deg,#2a2a2a,#8a8a8a)",
      ];
      const AVC = ["#4be38f", "#ffc24b", "#5ec8ff", "#ff6bb0", "#b26bff", "#ff9a3d", "#3ddad7"];
      const CATS = [
        "Festas",
        "Música",
        "Shows",
        "Festivais",
        "Gastronomia",
        "Esportes",
        "Arte e cultura",
        "Networking",
        "Universitário",
        "Experiências",
        "Vida noturna",
        "Corporativo",
      ];
      const STYLES = [
        "Funk",
        "Pagode",
        "Eletrônica",
        "Sertanejo",
        "Pop",
        "Forró",
        "Rock",
        "Samba",
        "Trap",
        "Axé",
      ];
      const PERKS = [
        "Open bar",
        "Open food",
        "Bar pago",
        "Área VIP",
        "Estacionamento",
        "Acessível",
        "Ar-condicionado",
        "Chapelaria",
      ];
      const CITIES = ["Salvador", "Feira de Santana", "Recife", "São Paulo", "Aracaju"];
      const ROLES = [
        "Proprietário",
        "Administrador",
        "Financeiro",
        "Marketing",
        "Operacional",
        "Check-in",
        "Analista",
      ];
      const PERMS = [
        "Gerir eventos",
        "Ver financeiro",
        "Editar financeiro",
        "Campanhas",
        "Check-in",
        "Ver dados",
        "Gerir equipe",
      ];
      const ROLE_PERMS = {
        Proprietário: PERMS,
        Administrador: [
          "Gerir eventos",
          "Ver financeiro",
          "Campanhas",
          "Check-in",
          "Ver dados",
          "Gerir equipe",
        ],
        Financeiro: ["Ver financeiro", "Editar financeiro", "Ver dados"],
        Marketing: ["Campanhas", "Ver dados"],
        Operacional: ["Gerir eventos", "Check-in"],
        "Check-in": ["Check-in"],
        Analista: ["Ver dados"],
      };

      // Cache local vazio: nenhum perfil, evento ou interação de exemplo é tratado como dado real.
      function emptyState() {
        return {
          v: 5,
          logged: false,
          user: {
            id: uid(),
            accountType: "usuario",
            name: "",
            user: "",
            email: "",
            phone: "",
            birth: "",
            city: "Salvador",
            bairro: "",
            bio: "",
            plan: "Starter",
            followers: 0,
            following: 0,
            styles: [],
            onboarded: true,
            role: null,
          },
          orgs: [],
          events: [],
          posts: [],
          stories: [],
          people: [],
          saved: [],
          interest: [],
          going: [],
          followingPeople: [],
          followingOrgs: [],
          likedPosts: [],
          savedPosts: [],
          myPosts: [],
          tickets: [],
          orders: [],
          waitlists: {},
          waitlistUsers: [],
          notifs: [],
          friendsGoing: {},
          recoveryError: "",
          prefs: {
            push: false,
            email: true,
            inapp: true,
            sharePresence: false,
            publicProfile: true,
            publicHistory: false,
            marketing: false,
            twofa: false,
            location: false,
            consentTerms: false,
            consentAnalytics: false,
          },
          campaigns: [],
          affiliates: [],
          crm: [],
          adminUsers: [],
          support: [],
          reports: [],
          audit: [],
          platform: { fee: 10, plans: { Starter: 0, Pro: 49, Business: 149, Enterprise: 0 } },
          sessions: [],
          quotaUsage: {},
          analytics: [],
          analyticsViews: {},
          route: "splash",
          hist: [],
          params: {},
          pendingHash: null,
          signupType: "usuario",
          signupDraft: {},
          explore: {
            q: "",
            city: "Salvador",
            cat: "Todas",
            when: "Tudo",
            price: "Qualquer preço",
            max: 10000,
            age: "Todas",
            avail: "Todos",
            sort: "Data",
            view: "cards",
            dist: 0,
            tonight: false,
            parking: false,
          },
          homeCat: "Todas",
          socialTab: "feed",
          profileTab: "posts",
          ticketTab: "Próximos",
          dashTab: "geral",
          bizTab: "dash",
          adminTab: "dash",
          setTab: "dados",
          draft: null,
          checkout: null,
          couponApplied: null,
          offline: !navigator.onLine,
          sessionExpired: false,
        };
      }
      //       S é apenas cache de sessão; ao conectar auth, a sessão vem de Supabase Auth.
      let S;
      /* [BOOT] Estado salvo de versão antiga pode vir sem campos novos.
         Funde sobre o emptyState() limpo: preserva o que o usuário fez e
         completa o que falta — campo ausente nunca derruba o boot. Cache de
         versão anterior (com dados de exemplo) é descartado. */
      const mergeState = (base, saved) => {
        if (Array.isArray(base)) return Array.isArray(saved) ? saved : base;
        if (base && typeof base === "object") {
          if (!saved || typeof saved !== "object" || Array.isArray(saved)) return base;
          const out = { ...base };
          for (const k of Object.keys(saved)) out[k] = k in base ? mergeState(base[k], saved[k]) : saved[k];
          return out;
        }
        return saved === undefined || saved === null ? base : saved;
      };
      try {
        const saved = JSON.parse(localStorage.getItem("movaBetaStateV4"));
        S =
          saved && typeof saved === "object" && !Array.isArray(saved) && saved.v >= 5
            ? mergeState(emptyState(), saved)
            : emptyState();
        if (!Array.isArray(S.events) || !S.user || !Array.isArray(S.tickets)) S = emptyState();
      } catch (e) {
        S = emptyState();
      }
      // [SUPABASE] AUTH: auth.getSession() restaura a sessão assinada; hoje o cache não persiste login nem senha.
      let publishingParty=false;
      S.logged = false;

      const save = () => {
        try {
          // [SUPABASE] Modo conectado: localStorage guarda só preferências de UI; dados de domínio vivem no banco.
          const cache =
            movaSbStatus() === "ready"
              ? { v: 5, logged: false, route: "splash", hist: [], prefs: {...S.prefs,lat:undefined,lng:undefined}, explore: S.explore, user: { city: S.user.city, bairro: S.user.bairro } }
              : { ...S, logged: false, route: S.logged ? "splash" : S.route, hist: [] };
          localStorage.setItem("movaBetaStateV4", JSON.stringify(cache)); 
        } catch (e) {
          if (!save._warned) {
            save._warned = true;
            setTimeout(() => toast("Não foi possível guardar as preferências neste aparelho."), 400);
          }
        }
      };
      /* =====================================================================
   FASE 0 · CONEXÃO COM O SUPABASE (configuração + cliente único)
   ---------------------------------------------------------------------
   - A URL e a chave pública (publishable, antiga anon) ficam em
     mova-config.js (window.MOVA_SUPABASE). Quem protege os dados são as
     regras (RLS) do banco. A chave service_role/secret NUNCA entra aqui.
   - Sem configuração válida, o app abre em modo prévia local: nenhuma
     chamada de rede, nenhum erro no boot, aviso honesto na tela.
   - O cliente é criado UMA vez, neste ponto. O resto do app fala só com
     a camada api.* — nenhuma tela chama o Supabase direto.
   - O SDK (@supabase/supabase-js v2) chega pelo CDN com defer; o cliente
     só é criado quando window.supabase já existe (no DOMContentLoaded).
     Até lá o app já pintou a primeira tela.
   ===================================================================== */

      let __movaSbClient = null; // instância única do cliente (null em prévia local)
      let __movaSbError = ""; // erro ao criar o cliente
      let __movaSbSdkMissing = false; // SDK não carregou (CDN fora do ar / sem rede)

      // Lê mova-config.js. Placeholder ou vazio = sem configuração.
      function movaSupabaseConfig() {
        const raw = window.MOVA_SUPABASE || {};
        const url = String(raw.url || "").trim();
        const key = String(raw.anonKey || "").trim();
        const placeholder = (v) => !v || /COLE_AQUI/i.test(v);
        // Chave-mestra nunca vai para o front: recusa e fica na prévia local.
        if (/service_role/i.test(key) || /^sb_secret_/i.test(key)) {
          return { configured: false, unsafe: true, url: "", key: "" };
        }
        if (placeholder(url) || placeholder(key) || !/^https?:\/\/[^\s]+$/i.test(url)) {
          return { configured: false, unsafe: false, url: "", key: "" };
        }
        // Aceita a URL com ou sem /rest/v1/ no fim (o createClient quer só https://<ref>.supabase.co).
        const base = url.replace(/\/+$/, "").replace(/\/rest\/v1$/i, "").replace(/\/+$/, "");
        if (!/^https?:\/\/[^\s/]+$/i.test(base)) {
          return { configured: false, unsafe: false, url: "", key: "" };
        }
        return { configured: true, unsafe: false, url: base, key };
      }

      // Cria o cliente uma única vez. Retorna null em prévia local ou antes do SDK.
      function movaSupabaseClient() {
        if (__movaSbClient) return __movaSbClient;
        if (__movaSbError) return null;
        const cfg = movaSupabaseConfig();
        if (!cfg.configured) return null;
        if (!window.supabase || typeof window.supabase.createClient !== "function") return null;
        try {
          __movaSbClient = window.supabase.createClient(cfg.url, cfg.key, {
            global:{fetch:async (url,opts={})=>{
              if(typeof publishingParty==="undefined" || !publishingParty || !String(url).includes("/rest/v1/") && !String(url).includes("/storage/v1/"))return fetch(url,opts);
              const ac=new AbortController(),stop=()=>ac.abort();
              const timer=setTimeout(stop,60000);
              if(opts.signal?.aborted)stop();
              opts.signal?.addEventListener("abort",stop,{once:true});
              try{return await fetch(url,{...opts,signal:ac.signal})}
              finally{clearTimeout(timer);opts.signal?.removeEventListener("abort",stop)}
            }},
            auth: {
              persistSession: true, // sessão assinada do Supabase Auth
              autoRefreshToken: true,
              detectSessionInUrl: true, // o app usa #/rota; links de recuperação de senha (?recovery=1) são lidos pelo SDK
            },
          });
        } catch (e) {
          __movaSbError = "Não foi possível iniciar a conexão com o servidor.";
          console.warn("[MOVA] Cliente Supabase não foi criado.", e);
        }
        return __movaSbClient;
      }

      // Estado da conexão: preview (sem config), loading, ready, error ou unsafe.
      function movaSbStatus() {
        const cfg = movaSupabaseConfig();
        if (cfg.unsafe) return "unsafe";
        if (!cfg.configured) return "preview";
        if (movaSupabaseClient()) return "ready";
        return __movaSbError || __movaSbSdkMissing ? "error" : "loading";
      }

      // Confere o carregamento do cliente local.
      function movaSbBootCheck() {
        if (!movaSupabaseConfig().configured) return;
        if (!window.supabase || typeof window.supabase.createClient !== "function") {
          __movaSbSdkMissing = true;
          console.warn("[MOVA] Cliente local do Supabase indisponível.");
        }
        movaSupabaseClient();
        if (typeof render === "function") {
          try {
            render();
          } catch (e) {}
        }
      }
      if (document.readyState === "loading")
        document.addEventListener("DOMContentLoaded", movaSbBootCheck, { once: true });
      else setTimeout(movaSbBootCheck, 0);

      const ev = (id) => S.events.find((e) => e.id === String(id) || e.id === id);

      /* ===== estados de carregamento por seção =====
         Simula a espera da futura chamada de dados sem travar a navegação:
         a lista mostra skeleton com a gota e se atualiza sozinha ao terminar. */
      const SECTION_ROUTES = ["home", "visitor", "city", "explore", "social", "tickets", "organizer", "dash"];
      const sectionLoad = {};
      SECTION_ROUTES.forEach((r) => (sectionLoad[r] = { done: true, t: null }));
      const sectionKey = (route = S.route) => (SECTION_ROUTES.includes(route) ? route : null);
      function sectionPending(key) {
        return !!key && sectionLoad[key] && !sectionLoad[key].done;
      }
      function startSectionLoad(key) {
        if (!key) return;
        const st = sectionLoad[key];
        clearTimeout(st.t);
        st.done = false;
        st.t = setTimeout(() => {
          st.done = true;
          if (sectionKey() === key) refreshWhenIdle();
        }, 450);
      }
      function refreshWhenIdle() {
        const a = document.activeElement;
        const view = $("#view");
        if (a && view && view.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) {
          setTimeout(refreshWhenIdle, 150);
          return;
        }
        render();
      }
      const skeletonHTML = (label = "Carregando") =>
        `<div class="sk-list" role="status" aria-busy="true" aria-label="${esc(label)}"><div class="sk-row"><span class="sk-goo goo"><img alt="" src="${blob()}"></span><span>${esc(label)}…</span></div>${[0, 1, 2]
          .map(
            () =>
              `<div class="sk-card"><span class="sk-thumb sk-block"></span><span class="sk-lines"><span class="sk-block" style="width:62%;height:14px"></span><span class="sk-block" style="width:88%"></span><span class="sk-block" style="width:45%"></span></span></div>`,
          )
          .join("")}</div>`;

      // Fachada de dados: telas chamam estes métodos; S é só cache de sessão.
      /* Camada api: única porta de entrada/saída dos dados de domínio. S é só cache de sessão.
         Cada método traz o comentário [SUPABASE] do call que o substitui no backend. */
      const api = {
        /* ===== AUTH ===== */
        auth: {
          // [SUPABASE] AQUI: supabase.auth.signInWithPassword({ email, password }) — o servidor valida a senha e devolve a sessão assinada. Hoje: sessão de prévia local e temporária, sem guardar a senha em nenhum lugar.
          signIn: (email, password) => {
            if (!email || !password) return { ok: false, code: "INVALID_CREDENTIALS" };
            if (!S.user.name) {
              S.user.id = uid();
              S.user.name = email.split("@")[0];
              S.user.user = norm(S.user.name).replace(/[^a-z0-9]+/g, ".");
            }
            S.user.email = email;
            S.sessions = [{ dev: "Este aparelho · sessão de prévia", when: "agora", cur: true }];
            S.sessionExpired = false;
            return { ok: true, user: S.user };
          },
          // [SUPABASE] supabase.auth.signOut(); hoje: encerra a sessão local em memória.
          signOut: () => {
            S.logged = false;
            S.sessions = [];
          },
          // [SUPABASE] supabase.auth.signUp({ email, password, options: { data: { tipo_conta } } }); hoje: perfil local limpo.
          signUp: (profile) => (S.user = { ...S.user, ...profile }),
          // [SUPABASE] AUTH+DB: conta nova nasce limpa (perfil criado por trigger em auth.users + RLS por usuario_id); o catálogo público de festas continua. Hoje: zera as coleções locais do usuário anterior.
          resetCollections: () => {
            S.events.forEach((e) => {
              e.mine = false;
              e.guests = (e.guests || []).filter((g) => g.via !== "MOVA");
              e.team = (e.team || []).filter((m) => m.name !== "Você");
            });
            S.orgs = [];
            S.saved = [];
            S.interest = [];
            S.going = [];
            S.followingPeople = [];
            S.followingOrgs = [];
            S.likedPosts = [];
            S.savedPosts = [];
            S.myPosts = [];
            S.tickets = [];
            S.orders = [];
            S.waitlists = {};
            S.campaigns = [];
            S.affiliates = [];
            S.crm = [];
            S.notifs = [];
          },
          // [SUPABASE] supabase.auth.resetPasswordForEmail(email, { redirectTo }) ou signInWithOtp({ phone }); o envio real (e-mail/SMS/WhatsApp) acontece no servidor. Hoje: registra o pedido de prévia e informa que nada foi enviado.
          resetPassword: (contact) => {
            if (!validContact(contact)) return { ok: false, code: "INVALID_CONTACT" };
            return { ok: true, delivery: "pending_backend", contact };
          },
        },
        /* ===== EVENTOS ===== */
        events: {
          // [SUPABASE] select festas públicas futuras com joins de organizacoes e lotes; hoje: cache vazio/local.
          listPublic: () => S.events.filter((e) => e.status === "Publicado" && e.visibility === "Público" && isFuture(e)),
          // [SUPABASE] select festa por slug/UUID; hoje: cache local.
          get: (id) => S.events.find((e) => e.id === String(id) || e.id === id),
          // [SUPABASE] insert/update public.festas + public.lotes; slug e UUID definitivos vêm do servidor.
          save: (event) => {
            const index = S.events.findIndex((item) => item.id === event.id);
            if (index >= 0) S.events[index] = event;
            else S.events.unshift(event);
            return event;
          },
          // [SUPABASE] delete public.festas where id = ... and organizador_id = auth.uid() (RLS do dono); a cota mensal não é devolvida. Hoje: remove do cache local.
          remove: (id) => {
            const before = S.events.length;
            S.events = S.events.filter((e) => e.id !== String(id) && e.id !== id);
            return S.events.length < before;
          },
          // [SUPABASE] update festas.status (arquivar/cancelar) com RLS do organizador + auditoria. Hoje: flag local.
          setStatus: (id, status) => {
            const e = ev(id);
            if (e) e.status = status;
            return e || null;
          },
          // [SUPABASE] update festas.status_claim do concierge; hoje: status local do convite.
          setConciergeStatus: (event, status) => {
            if (event && event.concierge) event.concierge.status = status;
            return event ? event.concierge : null;
          },
          // [SUPABASE] insert cupons (festa_id, codigo, desconto, usos, limite, validade) com RLS do organizador; hoje: cache local.
          addCoupon: (event, coupon) => {
            if (!event || !Array.isArray(event.coupons)) return null;
            event.coupons.push(coupon);
            return coupon;
          },
          // [SUPABASE] delete cupons where festa_id = ... and codigo = ... (RLS do organizador); hoje: cache local.
          removeCoupon: (event, code) => {
            if (!event || !Array.isArray(event.coupons)) return;
            event.coupons = event.coupons.filter((c) => c.code !== code);
          },
        },
        /* ===== RSVP / PRESENÇA ===== */
        rsvp: {
          // [SUPABASE] select confirmados where usuario_id = auth.uid(); hoje: cache local.
          list: () => S.going.slice(),
          // [SUPABASE] confere se o usuário confirmou presença na festa; hoje: cache local.
          has: (id) => S.going.includes(id) || S.going.includes(String(id)),
          // [SUPABASE] RPC confirmar_presenca(festa_id), respeitando lotação e idade; idempotente por (usuario_id, festa_id). Hoje: mutação no cache.
          confirm: (event, guest) => {
            const already = S.going.includes(event.id) || S.going.includes(String(event.id));
            if (!already) {
              event.n = (event.n || 0) + 1;
              event.guests.unshift(guest);
              S.going.push(event.id);
            }
            return { ok: true, already };
          },
          // [SUPABASE] RPC cancelar_presenca(festa_id); remove o confirmado e invalida o ingresso de RSVP. Hoje: mutação no cache.
          cancel: (event, name) => {
            const has = S.going.includes(event.id) || S.going.includes(String(event.id));
            if (!has) return { ok: false };
            event.n = Math.max(0, event.n - 1);
            event.guests = event.guests.filter((guest) => !(guest.name === name && guest.via === "MOVA"));
            S.going = S.going.filter((id) => id !== event.id && id !== String(event.id));
            api.tickets.removeRsvp(event.id);
            return { ok: true };
          },
        },
        /* ===== INGRESSOS / SALVOS / INTERESSE ===== */
        tickets: {
          // [SUPABASE] select ingressos where usuario_id = auth.uid() (RLS do dono); hoje: cache local.
          list: () => S.tickets.slice(),
          // [SUPABASE] select ingresso por id para abrir QR/comprovante; hoje: cache local.
          find: (id) => S.tickets.find((t) => t.id === id),
          // [SUPABASE] RPC emitir_ingresso_rsvp(festa_id): insert public.ingressos (usuario_id, lote='RSVP gratuito', preco=0, taxa=0, status='Válido') sem duplicar por (usuario_id, festa_id) — o índice único no banco é a trava. O QR real é assinado no servidor. Hoje: ingresso local com QR de prévia.
          issueRsvp: (event, holder) => {
            const userId = S.user.id || "local";
            const existing = S.tickets.find(
              (t) => String(t.ev) === String(event.id) && t.userId === userId && t.lot === "RSVP gratuito" && t.status === "Válido",
            );
            if (existing) return { ok: true, ticket: existing, already: true };
            const id = uid();
            const ticket = {
              id,
              code: ("RSVP-" + id.replace(/[^a-z0-9]/gi, "").slice(0, 8)).toUpperCase(),
              ev: event.id,
              lot: "RSVP gratuito",
              holder: holder || S.user.name || "Convidado",
              price: 0,
              fee: 0,
              date: todayStr(),
              status: "Válido",
              cat: "Gratuito",
              userId,
            };
            S.tickets.unshift(ticket);
            return { ok: true, ticket, already: false };
          },
          // [SUPABASE] delete public.ingressos where festa_id = ... and usuario_id = auth.uid() and lote = 'RSVP gratuito' (cancelar presença invalida o QR no servidor); hoje: remove do cache local.
          removeRsvp: (eventId) => {
            const before = S.tickets.length;
            S.tickets = S.tickets.filter(
              (t) => !(String(t.ev) === String(eventId) && t.lot === "RSVP gratuito" && t.status === "Válido"),
            );
            return S.tickets.length < before;
          },
        },
        saved: {
          // [SUPABASE] select salvos (usuario_id, festa_id) com RLS do dono; hoje: cache local.
          list: () => S.saved.slice(),
          // [SUPABASE] confere se a festa está salva; hoje: cache local.
          has: (id) => S.saved.includes(id) || S.saved.includes(String(id)),
          // [SUPABASE] insert/delete public.salvos; devolve true se ficou salvo; hoje: cache local.
          toggle: (id) => toggleIn(S.saved, id),
        },
        interest: {
          // [SUPABASE] select interesses (usuario_id, festa_id); hoje: cache local.
          list: () => S.interest.slice(),
          // [SUPABASE] confere se a festa está no radar do usuário; hoje: cache local.
          has: (id) => S.interest.includes(id) || S.interest.includes(String(id)),
          // [SUPABASE] insert/delete public.interesses + contador da festa; hoje: cache local.
          toggle: (id) => {
            const on = toggleIn(S.interest, id);
            const e = ev(id);
            if (e) e.interest = Math.max(0, (e.interest || 0) + (on ? 1 : -1));
            return on;
          },
        },
        /* ===== SEGUIR ===== */
        follows: {
          // [SUPABASE] select follows where seguidor_id = auth.uid() (pessoas); hoje: cache local.
          people: () => S.followingPeople.slice(),
          // [SUPABASE] select follows de organizações; hoje: cache local.
          orgs: () => S.followingOrgs.slice(),
          // [SUPABASE] confere se segue a pessoa; hoje: cache local.
          isPerson: (user) => S.followingPeople.includes(user),
          // [SUPABASE] confere se segue o organizador; hoje: cache local.
          isOrg: (name) => S.followingOrgs.includes(name),
          // [SUPABASE] insert/delete public.follows (seguidor_id, seguido_id); hoje: cache local.
          togglePerson: (user) => toggleIn(S.followingPeople, user),
          // [SUPABASE] insert/delete public.follows (seguidor_id, organizacao_id); hoje: cache local.
          toggleOrg: (name) => toggleIn(S.followingOrgs, name),
        },
        /* ===== POSTS / STORIES / PESSOAS ===== */
        posts: {
          // [SUPABASE] select publicacoes (autor, festa_id, midia_url, legenda) ordenado por data; hoje: cache local.
          list: () => S.posts.slice(),
          // [SUPABASE] select publicacao por id + comentarios; hoje: cache local.
          find: (id) => S.posts.find((p) => p.id === id),
          // [SUPABASE] select publicacoes de um @usuario; hoje: cache local.
          byUser: (user) => S.posts.filter((p) => p.user === user),
          // [SUPABASE] curtidas_publicacao (publicacao_id, usuario_id). Hoje: cache local.
          isLiked: (id) => S.likedPosts.includes(id),
          // [SUPABASE] insert/delete curtidas_publicacao; hoje: cache local.
          toggleLike: (id) => toggleIn(S.likedPosts, id),
          // [SUPABASE] publicacoes_salvas (usuario_id, publicacao_id). Hoje: cache local.
          isSaved: (id) => S.savedPosts.includes(id),
          // [SUPABASE] insert/delete em publicacoes_salvas; hoje: cache local.
          toggleSave: (id) => toggleIn(S.savedPosts, id),
          // [SUPABASE] insert publicacoes + Storage quando houver mídia; hoje: cache local.
          create: (post) => {
            S.posts.unshift(post);
            return post;
          },
          // [SUPABASE] insert comentarios (publicacao_id, autor_id, texto); hoje: cache local.
          addComment: (id, comment) => {
            const p = S.posts.find((x) => x.id === id);
            if (!p) return false;
            p.comments.push(comment);
            return true;
          },
        },
        stories: {
          // [SUPABASE] select stories where expira_em > now(); hoje: cache local filtrado por 24h.
          list: () => S.stories.filter((story) => !story.ts || Date.now() - story.ts < 24 * 3600e3),
          // [SUPABASE] Storage upload bucket stories + insert public.stories; banco impõe expiração de 24h. Hoje: item local.
          create: (story) => S.stories.unshift(story),
          // [SUPABASE] select/delete stories expirados (expira_em < now()); o banco remove sozinho por política. Hoje: limpa o cache local.
          prune: () => {
            S.stories = S.stories.filter((story) => !story.ts || Date.now() - story.ts < 24 * 3600e3);
            return S.stories.length;
          },
        },
        people: {
          // [SUPABASE] select perfis públicos para "quem seguir" e convites; hoje: cache local.
          list: () => S.people.slice(),
        },
        /* ===== CONVIDADOS / DESPESAS / DENÚNCIAS / SUPORTE ===== */
        guests: {
          // [SUPABASE] select confirmados da festa (só organizador vê a lista identificável); hoje: cache local.
          list: (event) => (event && Array.isArray(event.guests) ? event.guests : []),
          // [SUPABASE] select convidado por posição na lista; hoje: cache local.
          at: (event, index) => (event && Array.isArray(event.guests) ? event.guests[+index] : null),
          // [SUPABASE] insert confirmados/convidados (festa_id, nome, origem); hoje: cache local.
          add: (event, guest) => {
            if (!event) return;
            if (!Array.isArray(event.guests)) event.guests = [];
            event.guests.unshift(guest);
          },
          // [SUPABASE] delete convidado por id; hoje: cache local.
          removeAt: (event, index) => {
            if (event && Array.isArray(event.guests)) event.guests.splice(+index, 1);
          },
          // [SUPABASE] update confirmados.rsvp; hoje: cache local.
          setRsvp: (event, index, rsvp) => {
            const g = event && event.guests ? event.guests[+index] : null;
            if (g) g.rsvp = rsvp;
          },
          // [SUPABASE] update confirmados.vip; hoje: cache local.
          toggleVip: (event, index) => {
            const g = event && event.guests ? event.guests[+index] : null;
            if (g) g.vip = !g.vip;
          },
          // [SUPABASE] update confirmados.acompanhantes; hoje: cache local.
          addPlus: (event, index) => {
            const g = event && event.guests ? event.guests[+index] : null;
            if (g) g.plus = (g.plus || 0) + 1;
          },
          // [SUPABASE] RPC checkin_confirmado (anti-duplicidade, operador, horário); hoje: flag local.
          checkIn: (event, index) => {
            const g = event && event.guests ? event.guests[+index] : null;
            if (g) g.inside = true;
            return g;
          },
        },
        expenses: {
          // [SUPABASE] select despesas (festa_id, categoria, descricao, valor); hoje: cache local sem movimentação financeira.
          list: (event) => (event && Array.isArray(event.expenses) ? event.expenses : []),
          // [SUPABASE] insert despesas; hoje: cache local.
          add: (event, expense) => {
            if (!event) return;
            if (!Array.isArray(event.expenses)) event.expenses = [];
            event.expenses.push(expense);
          },
          // [SUPABASE] delete despesa por id; hoje: cache local.
          removeAt: (event, index) => {
            if (event && Array.isArray(event.expenses)) event.expenses.splice(+index, 1);
          },
          // [SUPABASE] select sum(valor) from despesas where festa_id; hoje: cache local.
          total: (event) =>
            event && Array.isArray(event.expenses) ? event.expenses.reduce((a, x) => a + (+x.val || 0), 0) : 0,
          // [SUPABASE] update festas.orcamento; hoje: cache local.
          setBudget: (event, value) => {
            if (event) event.budget = Math.max(0, +value || 0);
          },
        },
        reports: {
          // [SUPABASE] select denuncias + acoes_moderacao (fila do Admin); hoje: fila local neste aparelho.
          list: () => S.reports.slice(),
          // [SUPABASE] insert denuncias com protocolo gerado no servidor; hoje: protocolo local e fila local do Admin.
          create: (report) => {
            const entry = {
              id: report.id || "DEN-" + uid().toUpperCase().slice(0, 6),
              kind: report.kind || "Conteúdo",
              target: report.target || "",
              reason: report.reason || "Denúncia do usuário",
              status: "Pendente",
              at: todayStr(),
            };
            S.reports.unshift(entry);
            return entry;
          },
          // [SUPABASE] update denuncias.status + insert acoes_moderacao (quem, quando, decisão); hoje: cache local.
          resolve: (index, action) => {
            const r = S.reports[+index];
            if (!r) return null;
            r.status = action === "remover" ? "Removido" : "Mantido";
            return r;
          },
        },
        support: {
          // [SUPABASE] select suporte_tickets where usuario_id = auth.uid() (ou todos, no Admin interno); hoje: fila local.
          list: () => S.support.slice(),
          // [SUPABASE] select protocolo por posição; hoje: cache local.
          at: (index) => S.support[+index] || null,
          // [SUPABASE] insert suporte_tickets (protocolo gerado no servidor, assunto, mensagem, status); hoje: protocolo local.
          create: (ticket) => {
            const entry = {
              id: "SUP-" + uid().toUpperCase().slice(0, 6),
              who: ticket.who || "",
              subj: ticket.subj || "Dúvida",
              message: ticket.message || "",
              status: ticket.status || "Aberto",
              cat: ticket.cat || "Geral",
              at: todayStr(),
            };
            S.support.unshift(entry);
            return entry;
          },
          // [SUPABASE] update suporte_tickets.status + mensagens (atendimento interno); hoje: cache local.
          updateStatus: (index, status, reply) => {
            const t = S.support[+index];
            if (!t) return null;
            t.status = status;
            if (reply) t.reply = reply;
            return t;
          },
        },
        waitlist: {
          // [SUPABASE] select lista_espera_usuarios (Admin interno); hoje: cache local neste aparelho.
          users: () => S.waitlistUsers.slice(),
          // [SUPABASE] insert lista_espera_usuarios (nome, contato, cidade, consentimento LGPD) com policy só-insert p/ anon; hoje: cache local.
          joinUser: (entry) => {
            if (S.waitlistUsers.some((u) => norm(u.contact) === norm(entry.contact)))
              return { ok: false, code: "ALREADY_WAITING" };
            S.waitlistUsers.unshift({ ...entry });
            return { ok: true, entry: S.waitlistUsers[0] };
          },
          // [SUPABASE] RPC entrar_lista_espera(festa_id); hoje: objeto local em S.waitlists.
          eventJoin: (eventId, entry) => {
            S.waitlists[eventId] = { ...entry };
            return S.waitlists[eventId];
          },
          // [SUPABASE] RPC sair_lista_espera(festa_id); hoje: cache local.
          eventLeave: (eventId) => {
            delete S.waitlists[eventId];
          },
          // [SUPABASE] confere se o usuário está na lista de espera da festa; hoje: cache local.
          eventEntry: (eventId) => S.waitlists[eventId] || null,
        },
        claim: {
          // [SUPABASE] RPC claim_festa(codigo) valida token, transfere organizador e grava auditoria; hoje: mutação local.
          transfer: (event, ownerId) => {
            event.concierge.status = "transferida";
            event.claimed = true;
            event.ownerId = ownerId;
          },
        },
        orgs: {
          // [SUPABASE] select public.organizacoes where membro = auth.uid(); hoje: cache local.
          list: () => S.orgs.slice(),
          // [SUPABASE] insert public.organizacoes + public.organizacao_membros (papel='Proprietário'); hoje: cache local.
          create: (org) => {
            S.orgs.unshift(org);
            return org;
          },
          // [SUPABASE] update public.organizacoes (nome, email, endereco) com RLS do proprietário; hoje: cache local.
          update: (id, patch) => {
            const o = S.orgs.find((x) => x.id === id);
            if (!o) return null;
            Object.assign(o, patch);
            return o;
          },
        },
        notifications: {
          // [SUPABASE] insert public.notificacoes (usuario_id, categoria, texto, alvo, lida=false); Realtime opcional. Hoje: cache local.
          push: (cat, txt, target) => {
            const n = { id: uid(), cat, txt, ago: "agora", read: false };
            if (target) n.target = target;
            S.notifs.unshift(n);
            return n;
          },
          // [SUPABASE] update notificacoes set lida = true where usuario_id = auth.uid(); hoje: flag local.
          markAllRead: () => {
            S.notifs.forEach((n) => (n.read = true));
          },
          // [SUPABASE] update notificacoes.lida where id = ... and usuario_id = auth.uid(); hoje: flag local.
          markRead: (id) => {
            const n = S.notifs.find((x) => x.id === id);
            if (n) n.read = true;
            return n || null;
          },
        },
        audit: {
          // [SUPABASE] insert public.audit_log (quem, quando, acao, objeto, justificativa) via RPC interna; hoje: trilha local.
          log: (action, obj, why = "") => {
            const entry = { who: "você", when: "agora", action, obj, why };
            S.audit.unshift(entry);
            return entry;
          },
        },
        quota: {
          // [SUPABASE] RPC/trigger ao inserir public.festas grava a cota mensal do dono (usuario_id, mes, quantidade); excluir não devolve cota. Hoje: livro-caixa local.
          add: (userId, count) => {
            const key = userId + ":" + todayStr().slice(0, 7);
            S.quotaUsage[key] = (S.quotaUsage[key] || 0) + count;
            return S.quotaUsage[key];
          },
          // [SUPABASE] select count(*) das festas do dono no mês (fonte da verdade no servidor); hoje: alinha o livro-caixa local com as festas existentes.
          ensure: (userId, count) => {
            const key = userId + ":" + todayStr().slice(0, 7);
            S.quotaUsage[key] = Math.max(S.quotaUsage[key] || 0, count);
            return S.quotaUsage[key];
          },
        },
        profile: {
          // [SUPABASE] select/update public.perfis com RLS auth.uid(); hoje: perfil de sessão local.
          current: () => S.user,
          update: (profile) => Object.assign(S.user, profile),
        },
        organizer: {
          // [SUPABASE] select festas where organizador_id = auth.uid(); hoje: cache de eventos próprios.
          events: () => S.events.filter((event) => event.ownerId === S.user.id && !event.claimed),
        },
      };
      // [ANALYTICS] Eventos locais nomeados; nada sai do aparelho e só registra com consentimento explícito.
      const track = (name) => {
        if (!S.prefs.consentAnalytics) return;
        if (!Array.isArray(S.analytics)) S.analytics = [];
        S.analytics.push({ name, at: new Date().toISOString() });
        // [SUPABASE] analytics_eventos: só com consentimento e sessão; envio sem bloquear a tela.
        if (movaSbStatus() === "ready" && S.user && S.user.id) {
          try {
            movaSupabaseClient().from("analytics_eventos").insert({ usuario_id: S.user.id, nome: name }).then(() => {}, () => {});
          } catch (e) {}
        }
        const METRIC_MAP = { signup_completed: "cadastro_concluido", rsvp_confirmed: "presenca_confirmada", share: "festa_compartilhada", claim_completed: "claim_concluido", pwa_installed: "pwa_instalado" };
        const metric = METRIC_MAP[name];
        if (metric && typeof trackEvent === "function") trackEvent(metric);
      };
      const apiStatusHTML = () => {
        if (S.sessionExpired)
          return `<div class="api-state" role="alert"><b>Sessão expirada</b><span>Entre novamente para continuar.</span><button class="btn ghost sm" data-a="go:auth">Entrar</button></div>`;
        if (!navigator.onLine || S.offline)
          return `<div class="api-state" role="status"><b>Sem conexão</b><span>O conteúdo local continua disponível; atualize quando voltar à internet.</span><button class="btn ghost sm" data-a="retryData">Tentar de novo</button></div>`;
        if (S.apiError)
          return `<div class="api-state" role="alert"><b>Não foi possível carregar agora</b><span>${esc(S.apiError)}</span><button class="btn ghost sm" data-a="retryData">Tentar de novo</button></div>`;
        const st = movaSbStatus();
        if (st === "unsafe")
          return `<div class="api-state" role="alert"><b>Chave inválida no app</b><span>Use só a chave pública (publishable, antiga anon) do Supabase. A chave secreta nunca vai para o front-end.</span></div>`;
        if (st === "error")
          return `<div class="api-state" role="alert"><b>Não foi possível conectar ao servidor</b><span>O app segue em prévia local nesta sessão. O que criar não será publicado nem sincronizado.</span><button class="btn ghost sm" data-a="retryData">Tentar de novo</button></div>`;
        if (st === "loading") return "";

        if (st === "ready") return "";
        return `<div class="api-state" role="alert">Configuração ausente. Abra o MOVA com todos os arquivos da pasta.</div>`;
      };
      // Mensagens públicas para erros mapeados; nunca renderizar detalhes internos do servidor.
      const API_MESSAGES = {
        INVALID_CREDENTIALS: "Informe um e-mail e uma senha válidos.",
        INVALID_CONTACT: "Informe um e-mail ou telefone válido.",
        ALREADY_WAITING: "Este contato já está na lista de espera.",
        EMAIL_ALREADY_REGISTERED: "Este e-mail já está cadastrado. Tente entrar ou recuperar a senha.",
        WEAK_PASSWORD: "Escolha uma senha mais forte e tente novamente.",
        TICKET_SOLD_OUT: "Os ingressos acabaram enquanto você concluía a compra.",
        LOT_CLOSED: "Este lote encerrou. Escolha outro lote disponível.",
        CLAIM_INVALID: "O link de claim é inválido. Confira o endereço recebido da MOVA.",
        CLAIM_EXPIRED: "Este link de claim expirou. Solicite um novo à equipe MOVA.",
      };
      const apiErrorText = (code) => API_MESSAGES[code] || "Não foi possível concluir. Tente novamente.";
      window.addEventListener("offline", () => {
        S.offline = true;
        if (typeof render === "function") render();
      });
      window.addEventListener("online", () => {
        S.offline = false;
        if (typeof render === "function") render();
      });
      const orgOf = (e) => S.orgs.find((o) => o.name === e.org);
      const ICONS = {
        camera: "M4 8h3l2-3h6l2 3h3v11H4zM12 16a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z",
        image: "M4 5h16v14H4zM4 16l5-5 3 3 3-3 5 5M9 9a1.6 1.6 0 1 0 0-3.2A1.6 1.6 0 0 0 9 9z",
        link: "M10 14a4 4 0 0 0 6 0l3-3a4 4 0 1 0-6-6l-1.5 1.5M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 1 0 6 6L12.5 17.5",
        building: "M5 21V5h9v16M14 10h5v11M3 21h18M8 8h2m-2 4h2m-2 4h2",
        briefcase: "M3 8h18v11H3zM9 8V5h6v3M3 13h18",
        spark:
          "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.9 2.6L22.5 19.5l-2.6.9L19 23l-.9-2.6-2.6-.9 2.6-.9z",
        flame: "M12 3s5 4.5 5 9a5 5 0 0 1-10 0c0-2 1-3.5 1-3.5S9 10 10 10c0-3 2-7 2-7z",
        music: "M9 18V6l10-2v11M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zm10-3a3 3 0 1 1-6 0 3 3 0 0 1 6 0z",
        lock: "M6 11h12v10H6zM9 11V8a3 3 0 0 1 6 0v3M12 15v3",
        card: "M3 7h18v10H3zM3 11h18M7 15h4",
        doc: "M7 3h7l4 4v14H7zM14 3v4h4M10 12h5m-5 4h5",
        move: "M12 3v18M3 12h18M12 3L9 6m3-3 3 3M12 21l-3-3m3 3 3-3M3 12l3-3m-3 3 3 3M21 12l-3-3m3 3-3 3",
        video: "M3 7h13v10H3zM16 10l5-3v10l-5-3",
        sun: "M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M19 5l-1.5 1.5m-11 11L5 19",
        moon: "M20 14A8 8 0 1 1 10 4a6.5 6.5 0 0 0 10 10z",
        drop: "M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z",
        hand: "M8 21v-7l-3-3c-.8-.8.4-2 1.3-1.3L8 11V5a1.5 1.5 0 0 1 3 0V4a1.5 1.5 0 0 1 3 0v1a1.5 1.5 0 0 1 3 0v6a7 7 0 0 1-7 7H8z",
        party: "M5 21l3-10 7 7zM8 11l7-7M15 4l1 3m3-1-3 1M19 9l2 1M6 4l1 2M3 8l2 1",
        warn: "M12 4L2 20h20zM12 10v5m0 3v.01",
        ban: "M5 5a10 10 0 1 0 14 14A10 10 0 0 0 5 5zm0 0l14 14",
        phone: "M8 3h8v18H8zM11 18h2",
        bank: "M3 9l9-6 9 6M5 9v9m5-9v9m4-9v9m5-9v9M3 21h18",
        mega: "M4 11v3l11 4V7zM15 9a4 4 0 0 1 0 7M7 14v6h3v-5",
        handshake: "M8 12l3 3a2 2 0 0 0 3 0l2-2M3 9l5-3 4 3 4-3 5 3-4 6-3 3a2.5 2.5 0 0 1-4 0l-4-4z",
        key: "M14 10a4 4 0 1 0 4 4l3-3v-3h-3l-2-2a4 4 0 0 0-2 4zM8.5 13.5L3 19v2h2l5.5-5.5",
        age: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 15l8-6M9 10h.01M15 14h.01",
        home: "M4 11l8-7 8 7v9h-6v-6H10v6H4z",
        compass: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm4 5l-2.5 6.5L7 17l2.5-6.5z",
        plus: "M12 5v14M5 12h14",
        users:
          "M8 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zm8 0a3.5 3.5 0 1 0-2-6.2M3 20c0-3 2.5-5 5-5s5 2 5 5m1-4.6c2.4.4 4 2.2 4 4.6",
        user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 8c1-3.5 3.8-5 7-5s6 1.5 7 5",
        bell: "M6 16v-5a6 6 0 1 1 12 0v5l1.5 3h-15zm4 5a2.2 2.2 0 0 0 4 0",
        search: "M11 5a6 6 0 1 0 0 12 6 6 0 0 0 0-12zm5 11l5 5",
        pin: "M12 21s-7-6-7-11a7 7 0 1 1 14 0c0 5-7 11-7 11zm0-8.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
        heart: "M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-3 4.5 4.5 0 0 1 8 3c0 6-8 11-8 11z",
        ticket:
          "M4 8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2a2.5 2.5 0 0 0 0 5v1a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-1a2.5 2.5 0 0 0 0-5zM14 6v2m0 3v2m0 3v2",
        back: "M19 12H5m6-6-6 6 6 6",
        x: "M6 6l12 12M18 6 6 18",
        check: "M4 12.5l5 5L20 6.5",
        share: "M12 3v12m0-12L8 7m4-4 4 4M5 13v7h14v-7",
        mark: "M6 4h12v17l-6-4-6 4z",
        chat: "M4 5h16v11H9l-5 4z",
        send: "M21 3 10 14M21 3l-7 18-4-7-7-4z",
        gear: "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zm8 3a8 8 0 0 1-.2 1.6l2 1.5-2 3.4-2.3-1a8 8 0 0 1-2.7 1.6L14.4 22h-4L10 19.1a8 8 0 0 1-2.7-1.6l-2.3 1-2-3.4 2-1.5A8 8 0 0 1 4.8 12c0-.5.1-1 .2-1.6L3 8.9l2-3.4 2.3 1a8 8 0 0 1 2.7-1.6L10.4 2h4l.4 2.9a8 8 0 0 1 2.7 1.6l2.3-1 2 3.4-2 1.5c.1.5.2 1 .2 1.6z",
        chart: "M4 20V10m6 10V4m6 16v-8m4 8H2",
        shield: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z",
        wallet: "M3 7h18v12H3zM3 7l3-3h13v3M16 13h2",
        qr: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM20 14v6h-6M17 17h.01",
        cal: "M5 6h14v14H5zM5 10h14M9 3v4m6-4v4",
        money: "M3 8h18v9H3zM12 15a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
        flag: "M5 21V4m0 1h12l-2.5 3.5L17 12H5",
        eye: "M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12zm10 2.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
        edit: "M4 20l4-1L20 7l-3-3L5 16z",
        trash: "M4 7h16M9 7V4h6v3m-8 0 1 13h8l1-13",
        copy: "M8 8h12v12H8zM4 16V4h12",
        dl: "M12 4v11m0 0 4-4m-4 4-4-4M5 20h14",
        star: "M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6-5.4-3-5.4 3 1.1-6L3.2 9.4l6.1-.8z",
        menu: "M4 7h16M4 12h16M4 17h16",
        down: "M12 4v12m-5-5 5 5 5-5M5 20h14",
        play: "M7 4l13 8-13 8z",
      };
      // Ícone branco de traço dentro de círculo — substitui emoji colorido em botões/cards grandes.
      const IC = (n) => `<span class="icn">${I(n)}</span>`;
      const I = (n, cls = "") =>
        `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[n] || ICONS.party}"/></svg>`;
      const blob = () => $("#load img").src;
      const mascot = (sz = 90) =>
        `<span class="goo mascot-goo" style="width:${sz}px;height:${sz}px" role="img" aria-label="Mascote MOVA, a gota fluida"><img alt="" src="${blob()}"></span>`;
      let busy = false;
      function loading(text = "Carregando", ms = 750) {
        const l = $("#load");
        if (!l) return;
        busy = true;
        clearTimeout(loading.t);
        l.hidden = false;
        l.classList.remove("out");
        $("#loadt").textContent = text;
        clearTimeout(loading.failsafe);
        loading.failsafe = setTimeout(() => { l.hidden = true; busy = false; }, ms + 3000);
        loading.t = setTimeout(() => {
          l.classList.add("out");
          loading.t = setTimeout(() => {
            l.hidden = true;
            busy = false;
          }, 250);
        }, ms);
      }
      const cheer = (t) => {
        $("#note").innerHTML = `<div class="toast cheer"><img alt="" src="${blob()}"><span>${t}</span></div>`;
        clearTimeout(toast.t);
        toast.t = setTimeout(() => ($("#note").innerHTML = ""), 2600);
      };
      /* imagens geradas localmente — scene() do original */
      const sceneCache = {};
      function scene(seed, w = 600, h = 900) {
        const k = seed + ":" + w + "x" + h;
        if (sceneCache[k]) return sceneCache[k];
        let sd = seed * 9301 + 49297;
        const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
        const c = document.createElement("canvas");
        c.width = w;
        c.height = h;
        const g = c.getContext("2d");
        const hues = [
          [12, 330],
          [275, 12],
          [200, 285],
          [35, 350],
          [320, 230],
          [160, 265],
        ][seed % 6];
        let b = g.createLinearGradient(0, 0, 0, h);
        b.addColorStop(0, `hsl(${hues[1]} 45% 8%)`);
        b.addColorStop(0.6, `hsl(${hues[0]} 60% 24%)`);
        b.addColorStop(1, "#0b060d");
        g.fillStyle = b;
        g.fillRect(0, 0, w, h);
        g.globalCompositeOperation = "screen";
        for (let i = 0; i < 7; i++) {
          const x = r() * w,
            x2 = r() * w,
            hu = hues[i % 2];
          const l = g.createLinearGradient(x, 0, x2, h * 0.8);
          l.addColorStop(0, `hsla(${hu} 100% 70% / .55)`);
          l.addColorStop(1, `hsla(${hu} 100% 60% / 0)`);
          g.fillStyle = l;
          g.beginPath();
          g.moveTo(x - 4, -10);
          g.lineTo(x + 4, -10);
          g.lineTo(x2 + 90, h * 0.8);
          g.lineTo(x2 - 90, h * 0.8);
          g.fill();
        }
        for (let i = 0; i < 110; i++) {
          g.fillStyle = `hsla(${hues[i % 2] + r() * 30} 100% 72% / ${r() * 0.45})`;
          g.beginPath();
          g.arc(r() * w, r() * h * 0.62, r() * r() * w * 0.035 + 1, 0, 7);
          g.fill();
        }
        g.globalCompositeOperation = "source-over";
        for (let row = 0; row < 3; row++) {
          const y = h * (0.6 + row * 0.13),
            sz = w * (0.045 + row * 0.022);
          g.fillStyle = `hsl(${hues[1]} 35% ${11 - row * 4}%)`;
          g.strokeStyle = g.fillStyle;
          g.lineCap = "round";
          for (let x = -20; x < w + 40; x += sz * (1.7 + r())) {
            const yy = y + r() * sz * 1.6;
            g.beginPath();
            g.arc(x, yy, sz * 0.62, 0, 7);
            g.fill();
            g.beginPath();
            g.ellipse(x, yy + sz * 2.3, sz * 1.15, sz * 1.8, 0, 0, 7);
            g.fill();
            g.fillRect(x - sz, yy + sz * 2.3, sz * 2, h);
            if (r() > 0.55) {
              const d = r() > 0.5 ? 1 : -1;
              g.lineWidth = sz * 0.38;
              g.beginPath();
              g.moveTo(x + d * sz * 0.8, yy + sz * 1.6);
              g.quadraticCurveTo(x + d * sz * 1.9, yy + sz * 0.4, x + d * sz * 1.4, yy - sz * 1.7);
              g.stroke();
            }
          }
        }
        g.globalCompositeOperation = "saturation";
        g.fillStyle = "#000";
        g.fillRect(0, 0, w, h);
        g.globalCompositeOperation = "source-over";
        for (let i = 0; i < 2600; i++) {
          g.fillStyle = `rgba(255,255,255,${r() * 0.07})`;
          g.fillRect(r() * w, r() * h, 1.5, 1.5);
        }
        return (sceneCache[k] = c.toDataURL("image/jpeg", 0.82));
      }
      const av = (name, cls = "") => {
        const n = String(name || "");
        const person = (S.people || []).find((p) => p.name === n);
        const photo = (n === String(S.user && S.user.name || "") && S.user && S.user.photo) ? S.user.photo : (person && person.photo) || "";
        if (photo)
          return `<img class="av ${cls}" src="${esc(photo)}" alt="${esc(n)}" loading="lazy" onerror="this.style.display='none'">`;
        return `<span class="av ${cls}" style="background:${AVC[[...n].reduce((a, c) => a + c.charCodeAt(0), 0) % AVC.length]}">${esc(
          n
            .split(" ")
            .map((w) => w[0])
            .slice(0, 2)
            .join(""),
        )}</span>`;
      };
      const toast = (m) => {
        $("#note").innerHTML = `<div class="toast">${m}</div>`;
        clearTimeout(toast.t);
        toast.t = setTimeout(() => ($("#note").innerHTML = ""), 2400);
      };
      const sheet = (title, body) => {
        $("#layer").innerHTML =
          `<div class="shade" data-a="shade"><div class="sheet" role="dialog" aria-label="${esc(title)}"><div class="row between"><h2 class="h2">${esc(title)}</h2><button class="ic" data-a="close" aria-label="Fechar">${I("x")}</button></div>${body}</div></div>`;
      };
      const closeSheet = () => {
        $("#layer").innerHTML = "";
      };
      const confirmBox = (title, msg, action, label = "Confirmar") =>
        sheet(
          title,
          `<p class="mute">${msg}</p><button class="btn danger" data-a="${action}">${label}</button><button class="btn ghost" data-a="close">Voltar</button>`,
        );
      const val = (id) => {
        const el = document.getElementById(id);
        return el ? el.value.trim() : "";
      };
      const notify = (cat, txt) => api.notifications.push(cat, txt);
      const auditLog = (action, obj, why = "") => api.audit.log(action, obj, why);
      function qrSVG(seedStr, sz = 170) {
        if (window.QRCode && typeof window.QRCode.create === "function") {
          try {
            const qr = window.QRCode.create(String(seedStr), { errorCorrectionLevel: "M" });
            const m = qr.modules;
            const n = m.size;
            const c = sz / n;
            let cells = "";
            for (let y = 0; y < n; y++)
              for (let x = 0; x < n; x++) {
                if (m.get(x, y)) cells += `<rect x="${x * c}" y="${y * c}" width="${c}" height="${c}" fill="#000"/>`;
              }
            return `<svg width="${sz}" height="${sz}" viewBox="0 0 ${sz} ${sz}" role="img" aria-label="QR Code do ingresso"><rect width="${sz}" height="${sz}" fill="#fff"/>${cells}</svg>`;
          } catch (e) {
            console.warn("[MOVA] Falha ao gerar QR real, usando reserva.", e);
          }
        }
        let h = 0;
        for (const c of String(seedStr)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
        let cells = "";
        const n = 21,
          c = sz / n;
        for (let y = 0; y < n; y++)
          for (let x = 0; x < n; x++) {
            h = (h * 1103515245 + 12345) >>> 0;
            const corner = (x < 7 && y < 7) || (x > n - 8 && y < 7) || (x < 7 && y > n - 8);
            const on = corner
              ? x % 6 !== 0 &&
                y % 6 !== 0 &&
                (x === 0 ||
                  x === 6 ||
                  y === 0 ||
                  y === 6 ||
                  (x > 1 && x < 5 && y > 1 && y < 5) ||
                  (x > n - 7 && x < n - 2 && y > 1 && y < 5) ||
                  (x > 1 && x < 5 && y > n - 7 && y < n - 2))
              : (h >> 16) % 2 === 0;
            if (on) cells += `<rect x="${x * c}" y="${y * c}" width="${c}" height="${c}" fill="#000"/>`;
          }
        return `<svg width="${sz}" height="${sz}" viewBox="0 0 ${sz} ${sz}" role="img" aria-label="QR Code do ingresso (prévia local)"><rect width="${sz}" height="${sz}" fill="#fff"/>${cells}</svg>`;
      }
      const coverSeedOf = (e) => {
        if (e && e.coverSeed != null) return +e.coverSeed;
        const digits = String((e && e.id) || "7").replace(/\D/g, "");
        return (parseInt(digits.slice(-6), 10) || 7) % 23;
      };
      const coverSrcOf = (e) => (e && e.coverUrl) || scene(coverSeedOf(e), 600, 900);
      const coverHTML = (e, h = 170) =>
        `<div class="cover" style="min-height:${h}px;background:#050806;position:relative;overflow:hidden"><img class="coverimg" ${movaMediaAttrs(coverSrcOf(e))} alt="" loading="lazy" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;pointer-events:none" onerror="this.onerror=null;this.src='${scene(coverSeedOf(e), 600, 900)}'"><div class="cap"><span class="tag">${esc(whenLabel(e.date))}</span> <span class="tag grey">${esc(e.cat)}</span><h3 class="h2" style="margin-top:8px">${esc(e.name)}</h3><p class="small">${fmtDate(e.date)} · ${esc(e.time)} · ${esc(e.place)}, ${esc(e.city)}</p></div></div>`;
      const priceLabel = (e) =>
        e.price > 0 ? "a partir de " + brl(Math.min(...e.lots.map((l) => l.price))) : "Grátis";
      const eventCard = (e) =>
        `<button class="card tap col" data-a="openEvent:${e.id}" style="padding:10px">${coverHTML(e, 150)}<span class="row between" style="padding:2px 6px"><span><b>${esc(e.org)}</b>${e.verified ? ` <span class="hot-t" title="Organizador verificado">${I("check")}</span>` : ""}${e.concierge && e.concierge.status !== "transferida" ? ` <span class="tag warn">${I("pin")} Cadastrado pela MOVA</span>` : ""}${e.source ? ` <span class="tag grey">${I("link")} Link externo</span>` : ""}<br><span class="small mute">${e.n} confirmados · ${esc(e.age)}</span></span><span class="tag">${esc(priceLabel(e))}</span></span></button>`;
      const eventRow = (e) =>
        `<button class="card tap row" data-a="openEvent:${e.id}"><span class="mini-cover" aria-hidden="true" style="overflow:hidden;padding:0"><img ${movaMediaAttrs(coverSrcOf(e))} alt="" loading="lazy" style="width:100%;height:100%;object-fit:cover;display:block" onerror="this.onerror=null;this.src='${scene(coverSeedOf(e), 600, 900)}'"></span><span class="grow"><b>${esc(e.name)}</b><br><span class="small mute">${fmtDate(e.date)} · ${esc(e.time)} · ${esc(e.place)}</span><br><span class="small hot-t">${esc(priceLabel(e))}</span> <span class="small mute">· ${e.n} vão</span></span>${I("back")}</button>`;
      const emptyBox = (em, txt, btn = "") =>
        `<div class="empty"><img alt="" src="${blob()}"><p>${txt}</p>${btn}</div>`;
      const kpi = (label, val, sub = "") =>
        `<div class="kpi"><span class="small mute">${label}</span><b>${val}</b>${sub ? `<span class="small mute">${sub}</span>` : ""}</div>`;
      const switchRow = (label, desc, key) =>
        `<div class="menurow"><span class="grow"><b>${label}</b><br><span class="small mute">${desc}</span></span><button class="switch" role="switch" aria-checked="${!!S.prefs[key]}" data-a="pref:${key}" aria-label="${label}"></button></div>`;
      const chipsRow = (items, cur, action) =>
        `<div class="chips" role="tablist">${items.map((x) => `<button class="chip" role="tab" aria-selected="${cur === x}" aria-pressed="${cur === x}" data-a="${action}:${esc(x)}">${esc(x)}</button>`).join("")}</div>`;
      function download(name, content, type = "text/csv") {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([content], { type }));
        a.download = name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
        toast("Arquivo gerado: " + name);
      }
      /* ======== VIEWS: auth, home, explorar, evento ======== */
      const V = {};
      const topBar = (title = "", right = "") =>
        `<div class="top"><button class="logo" data-a="go:home" aria-label="MOVA início">MOVA<i>.</i></button><span class="row">${right}<button class="ic" data-a="menu" aria-label="Abrir menu">${I("menu")}</button>${S.logged ? `<button class="ic" data-a="go:notifications" aria-label="Notificações">${I("bell")}${S.notifs.some((n) => !n.read) ? `<span class="bdg">${S.notifs.filter((n) => !n.read).length}</span>` : ""}</button><button data-a="go:profile" aria-label="Perfil">${av(S.user.name, "sm")}</button>` : `<button class="chip" data-a="go:auth">Entrar</button>`}</span></div>`;
      const backBar = (title, right = "") =>
        `<div class="top"><button class="ic" data-a="back" aria-label="Voltar">${I("back")}</button><b class="d" style="font-size:20px">${esc(title)}</b><span class="row">${right}<button class="ic" data-a="menu" aria-label="Abrir menu">${I("menu")}</button></span></div>`;

      V.splash = () =>
        `<section class="screen" id="splash" style="position:absolute;inset:0"><img src="${scene(7)}" alt=""><div class="c"><div><div class="logo" style="font-size:52px">MOVA<i>.</i></div><p class="tagline">move your night</p></div><h1>Sua festa começa aqui.</h1><p class="mute">Descubra eventos, encontre sua galera e organize festas.</p><button class="btn hot" data-a="go:visitor">Explorar eventos</button><button class="btn" data-a="go:auth">Entrar</button><button class="btn ghost" data-a="go:signup">Criar conta</button>${S.sessionRestoreFailed ? `<p class="small bad" style="text-align:center">${esc(S.sessionRestoreMessage || "Não foi possível verificar sua sessão.")}</p><button class="btn ghost" data-a="retrySession">Tentar de novo</button>` : ""}</div></section>`;
      V.terms = () =>
        `${backBar("Termos de Uso")}<span class="tag warn">Rascunho para revisão jurídica</span>
 <div class="card col"><h2 class="h2">Uso da MOVA</h2><p>Use a plataforma de forma legal, respeitosa e segura. Não publique informações enganosas, conteúdo ilegal ou material sem autorização.</p>
 <h3 class="h3">Eventos e ingressos</h3><p>O organizador é responsável pela precisão das informações, capacidade, classificação etária, acessibilidade e cumprimento do evento. Compras e reembolsos só estarão disponíveis quando o serviço de pagamentos estiver conectado.</p>
 <h3 class="h3">Conta e segurança</h3><p>Mantenha suas informações corretas e não compartilhe credenciais. Recursos de conta e autenticação aguardam integração com o serviço de identidade.</p>
 <h3 class="h3">Moderação e suporte</h3><p>A MOVA poderá revisar denúncias e remover conteúdo que viole estes termos. O canal de suporte ainda será configurado.</p>
 <p class="small mute">Este texto é um rascunho e precisa de validação jurídica antes da publicação.</p></div>`;
      V.privacy = () =>
        `${backBar("Política de Privacidade")}<span class="tag warn">Rascunho para revisão jurídica</span>
 <div class="card col"><h2 class="h2">Dados pessoais</h2><p>Quando a conta e os serviços estiverem conectados, a MOVA tratará dados necessários para autenticação, perfil, descoberta de eventos, RSVP, compras e atendimento.</p>
 <h3 class="h3">Finalidades e compartilhamento</h3><p>Dados de presença serão limitados à contagem pública; a lista identificável ficará disponível à própria pessoa e ao organizador autorizado. Marketing dependerá de consentimento separado.</p>
 <h3 class="h3">Armazenamento e direitos</h3><p>Solicitações de acesso, correção, exportação e exclusão podem ser feitas pelo canal de suporte. ${sbOn() ? "No modo conectado, os dados ficam no servidor da MOVA e seguem as regras de acesso (RLS) do banco." : "Esta prévia local não envia dados a um servidor."}</p>
 <p class="small mute">Este texto é um rascunho e precisa de validação jurídica e operacional antes da publicação.</p></div>`;
      V.createIntro = () =>
        `<div class="top"><button class="ic" data-a="back" aria-label="Voltar">${I("back")}</button><button class="mute" data-a="cancelDraft">Cancelar</button></div>
 <div class="grow"></div><img class="mascot" src="gosma.png" alt="Moscote MOVA, a gota fluida"><h1 style="text-align:center;font-size:36px">Vamos criar um evento juntos.</h1><p class="mute" style="text-align:center">É bem rápido, são só 5 minutinhos!</p><div class="grow"></div><button class="btn" data-a="startCreate">Criar evento</button>`;

      const authBase =
        () => `<div class="col" style="align-items:center;text-align:center;padding-top:36px">${mascot(110)}<div class="logo" style="font-size:52px">MOVA<i>.</i></div><p class="mute">Entre para acessar seu perfil e sua Central.<br><span class="small">${movaSbStatus() === "ready" ? "Entre com o e-mail e a senha da sua conta MOVA." : "Login indisponível. Confira os arquivos e a conexão."}</span></p></div>
<div class="col"><label class="fl">E-mail<input type="email" id="loginId" placeholder="voce@email.com" autocomplete="email"></label>
<label class="fl">Senha<input type="password" id="loginPw" placeholder="Sua senha" autocomplete="current-password"></label>
<button class="btn hot" data-a="login">Entrar</button>
<button class="btn ghost" data-a="go:recover">Recuperar senha</button>
<button class="btn" data-a="go:signup">Criar conta</button>
<p class="small mute" style="text-align:center">Ao entrar você aceita os <button class="hot-t" data-a="terms">Termos de Uso</button> e a <button class="hot-t" data-a="privacy">Política de Privacidade</button>.</p></div>`;

      V.recover =
        () => `${backBar("Recuperar senha")}<div class="col" style="align-items:center;text-align:center">${mascot(80)}<p class="mute">Informe seu e-mail ou telefone cadastrado. A gente prepara a recuperação de acesso com segurança.</p></div>
<div class="card col"><label class="fl">E-mail ou telefone<input type="text" id="recId" placeholder="voce@email.com ou (71) 99999-0000" autocomplete="username"></label>
<button class="btn hot" data-a="doRecover">Enviar link de recuperação</button>
<p class="small mute">${sbOn() ? "Se o e-mail estiver cadastrado, você recebe um link para criar a nova senha. Recuperação por SMS/WhatsApp ainda não está ativa." : "O envio real por e-mail, SMS ou WhatsApp entra quando o backend de autenticação for conectado. Nenhuma mensagem é enviada agora."}</p>
<button class="btn ghost" data-a="go:auth">Voltar ao login</button></div>`;

      V.recovery = () => {
        if (S.recoveryError)
          return `${backBar("Recuperar senha")}<div class="col" style="align-items:center;text-align:center">${mascot(84)}
 <h1 class="h2">Link expirado ou inválido</h1><p class="mute">${esc(S.recoveryError || "O link de recuperação expirou ou não é válido.")}</p></div>
 <button class="btn hot" data-a="go:recover">Pedir novo e-mail</button>
 <button class="btn ghost" data-a="go:auth">Ir para o login</button>`;
        return `${backBar("Definir nova senha")}<div class="col" style="align-items:center;text-align:center">${mascot(80)}
 <h1 class="h2">Crie uma nova senha</h1><p class="mute">Digite a nova senha da sua conta MOVA. Você entra direto depois de salvar.</p></div>
 <div class="card col"><label class="fl">Nova senha<input type="password" id="recPw" placeholder="Mínimo 6 caracteres" autocomplete="new-password"></label>
 <label class="fl">Confirmar nova senha<input type="password" id="recPw2" placeholder="Repita a nova senha" autocomplete="new-password"></label>
 <button class="btn hot" data-a="saveRecoveryPw">Salvar nova senha e entrar</button>
 <p class="small mute">Se o link não funcionar, peça outro e-mail: <button class="hot-t" data-a="go:recover">reenviar link</button>.</p></div>`;
      };

      // [SUPABASE] DB: página da festa = select festas+organizacoes+lotes por slug; realtime p/ confirmados/stories ao vivo. Hoje: objeto local.
      const eventBase = () => {
        const e = ev(S.params.id);
        if (!e) return emptyBox("", "Evento não encontrado.");
        const saved = api.saved.has(e.id),
          inter = api.interest.has(e.id),
          going = api.rsvp.has(e.id);
        const following = api.follows.isOrg(e.org);
        const others = S.events.filter((o) => o.org === e.org && o.id !== e.id && o.status === "Publicado");
        const soldOut = e.n >= e.cap;
        const wl = api.waitlist.eventEntry(e.id);
        return `${backBar("Evento", `<button class="ic" data-a="shareEvent:${e.id}" aria-label="Compartilhar">${I("share")}</button>`)}
 ${coverHTML(e, 230)}
 <div class="row wrap"><span class="tag">${esc(e.cat)}</span><span class="tag grey">${esc(e.age)}</span><span class="tag grey">${e.online ? "Online" : "Presencial"}</span><span class="tag grey">${esc(e.visibility)}</span>${soldOut ? '<span class="tag bad">Esgotado</span>' : ""}</div>
 <div class="col"><h1 class="h1">${esc(e.name)}</h1><p class="mute">${esc(e.about)}</p>
 <p>${I("cal")} <b>${fmtDate(e.date)}</b> · ${e.time} às ${e.end} <span class="tag">${esc(whenLabel(e.date))}</span></p>
 <p>${I("pin")} ${esc(e.addr)} ${e.online ? "(link enviado aos confirmados)" : ""}</p>
 <p>${I("music")} ${e.styles.join(" · ")}</p>
 <div class="row wrap">${e.perks.map((p) => `<span class="tag grey">${esc(p)}</span>`).join("")}</div></div>
 ${e.mine ? `<button class="btn hot" data-a="openDash:${e.id}">${I("chart")} Abrir Central da Festa</button>` : ""}
 <div class="card col"><div class="row">${av(e.org)}<span class="grow"><b>${esc(e.org)}</b> ${e.verified ? `<span class="hot-t">${I("check")} verificado</span>` : ""}<br><span class="small mute">Organizador · ${e.interest} interessados</span></span>
 <button class="chip" aria-pressed="${following}" data-a="followOrg:${esc(e.org)}">${following ? "Seguindo" : "Seguir"}</button></div>
 <div class="meter"><i style="width:${Math.min(100, (e.n / e.cap) * 100)}%"></i></div>
 <p class="small mute">${e.n} confirmados de ${e.cap} vagas · ${e.views} visualizações</p></div>
 <div class="col"><h2 class="h2">Ingressos e lotes</h2>
 ${e.lots
   .map((l) => {
     const left = l.stock - l.sold;
     return `<div class="card row between"><span><b>${esc(l.name)}</b><br><span class="small mute">${left > 0 ? left + " restantes" : "Esgotado"} · até ${l.limit} por pessoa · venda até ${fmtDate(l.to)}</span></span><b class="hot-t">${l.price ? brl(l.price) : "Grátis"}</b></div>`;
   })
   .join("")}
 ${wl && wl.offered ? `<div class="card col" style="border-color:var(--hot)"><b>Abriu uma vaga para você!</b><p class="small mute">Você é a primeira pessoa da fila. A vaga fica reservada por 12 horas${wl.expires ? " (até " + esc(wlExpiraLabel(wl.expires)) + ")" : ""}. Confirme sua presença para garantir.</p><button class="btn hot" data-a="toggleGoing:${e.id}">Confirmar minha vaga</button><button class="btn ghost" data-a="leaveWaitlist:${e.id}">Sair da lista</button></div>` : ""}
 ${
   soldOut
     ? wl
       ? `<div class="card col"><b>Você está na lista de espera</b><p class="small mute">${wl.pos != null ? "Posição " + wl.pos + " · " : "Na fila · "}${sbOn() ? "status: " + esc(wl.status || "Aguardando vaga") + "." : "avisaremos quando surgir vaga, com prazo pra comprar."}</p><button class="btn ghost" data-a="leaveWaitlist:${e.id}">Sair da lista</button></div>`
       : `<button class="btn hot" data-a="joinWaitlist:${e.id}">Entrar na lista de espera</button>`
     : `<button class="btn hot" data-a="startCheckout:${e.id}">${e.price > 0 ? "Ingressos em breve" : "Entrada grátis em breve"}</button>`
 }
 <div class="grid3"><button class="btn ghost" data-a="toggleSave:${e.id}">${saved ? "Salvo" : "Salvar"}</button>
 <button class="btn ghost" data-a="toggleInterest:${e.id}">${inter ? "Interesse marcado" : "Interesse"}</button>
 <button class="btn ghost" data-a="toggleGoing:${e.id}">${going ? "Vou!" : "Confirmar"}</button></div></div>
 <div class="card col"><h3 class="h3">Informações</h3>
 <p><b>Regras:</b> <span class="mute">${esc(e.rules)}</span></p>
 <p><b>Acessibilidade:</b> <span class="mute">${esc(e.access)}</span></p>
 <p><b>Cancelamento:</b> <span class="mute">${esc(e.cancelPolicy)}</span></p>
 <p><b>Contato:</b> <span class="mute">${esc(e.contact)}</span></p>
 ${directionsURL(e) ? ` <button class="btn ghost" data-a="openDirections:${e.id}">${I("pin")}Como chegar</button>
 ${e.mine ? `<button class="btn ghost" data-a="uploadEventCover:${e.id}">${I("image")}Enviar capa</button>` : ""}` : ""}
 <button class="btn ghost" data-a="eventMap:${e.id}">${I("pin")}Ver no mapa</button>
 <button class="btn ghost" data-a="safety:${e.id}">${I("shield")}Central de segurança</button>
 <button class="btn ghost" data-a="reportEvent:${e.id}">${I("flag")}Denunciar evento</button></div>
 <div class="col"><h2 class="h2">Perguntas frequentes</h2>${e.faq.map(([q, a]) => `<details class="faq"><summary>${esc(q)}</summary><p class="mute" style="margin-top:8px">${esc(a)}</p></details>`).join("")}</div>
 ${others.length ? `<div class="col"><h2 class="h2">Outros eventos de ${esc(e.org)}</h2>${others.map(eventRow).join("")}</div>` : ""}
`;
      };

      /* ======== VIEWS: social, perfil, ingressos, checkout ======== */
      // [SUPABASE] DB: posts = publicacoes (autor, festa_id, midia_url, legenda) + curtidas_publicacao + comentarios. Hoje: S.posts local.
      const postCard = (p) => {
        const liked = api.posts.isLiked(p.id),
          saved = api.posts.isSaved(p.id);
        const e = p.ev ? ev(p.ev) : null;
        return `<article class="card col">
 <div class="row">${av(p.who)}<span class="grow"><b>${esc(p.who)}</b><br><span class="small mute">@${esc(p.user)} · ${esc(p.ago)}${e ? " · em " + esc(e.name) : ""}</span></span>
 <button class="ic" data-a="postMenu:${p.id}" aria-label="Opções da publicação">${I("menu")}</button></div>
 <button class="postimg" style="background:${GRADS[p.grad % GRADS.length]}" data-a="openPost:${p.id}" aria-label="Abrir publicação">${I(p.em)}${p.video ? '<span class="tag" style="position:absolute;bottom:12px;left:12px">vídeo</span>' : ""}</button>
 <p>${esc(p.cap)}</p>
 <div class="row between">
 <span class="row">
 <button class="row like-btn ${liked ? "liked" : ""}" data-a="likePost:${p.id}" aria-label="Curtir publicação" aria-pressed="${liked}">${I("heart")}<b>${p.likes + (liked ? 1 : 0)}</b></button>
 <button class="row" data-a="openPost:${p.id}" aria-label="Ver comentários">${I("chat")}<b>${p.comments.length}</b></button>
 <button class="row" data-a="sharePost:${p.id}" aria-label="Compartilhar publicação">${I("send")}</button></span>
 <button class="row" data-a="savePost:${p.id}" aria-pressed="${saved}">${I("mark")}<span class="small">${saved ? "Salvo" : "Salvar"}</span></button></div>
 ${e ? `<button class="btn ghost" data-a="openEvent:${e.id}">Ver ${esc(e.name)}</button>` : ""}
 </article>`;
      };
      // [SUPABASE] DB+REALTIME: feed social = select publicacoes de quem segue (follows) ordenado; realtime p/ curtidas/comentários novos. Hoje: lista local.
      V.social = () => {
        if (sectionPending("social")) return `${topBar("Social")}${skeletonHTML("Carregando feed social")}`;
        const all = api.posts.list();
        const followingPosts = all.filter((p) => api.follows.isPerson(p.user) || p.user === S.user.user);
        const list = S.socialTab === "seguindo" ? followingPosts : all;
        const stories = api.stories.list();
        const storyGroups = [];
        const seenStoryUsers = new Set();
        stories.forEach((st, i) => {
          const key = st.user || st.who;
          if (seenStoryUsers.has(key)) return;
          seenStoryUsers.add(key);
          storyGroups.push({ st, i });
        });
        const people = api.people.list();
        const orgNames = [...new Set(S.events.map((e) => e.org))];
        return `${topBar("Social")}
 <div class="stories">${
   storyGroups.length
     ? storyGroups
         .map(
           ({ st, i }) =>
             `<button class="story-b" data-a="story:${i}"><span class="ring-s"><img ${movaMediaAttrs(st.photo || scene(i + 4, 160, 160))} alt="Story de ${esc(st.who)}"></span>${esc(st.who.split(" ")[0])}</button>`,
         )
         .join("")
     : ""
 }<button class="story-b" data-a="newStory"><span class="ring-s mine"><img src="${scene(21, 160, 160)}" alt=""><i>+</i></span>Seu story</button></div>
 ${stories.length ? "" : '<p class="small mute">Nenhum story ativo nas últimas 24h. Quando alguém publicar, aparece aqui.</p>'}
 <button class="card tap row" data-a="newPost">${av(S.user.name)}<span class="mute grow">Compartilhe sua experiência…</span>${IC("camera")}</button>
 <div class="seg"><button aria-pressed="${S.socialTab === "feed"}" data-a="socialTab:feed">Pra você</button><button aria-pressed="${S.socialTab === "seguindo"}" data-a="socialTab:seguindo">Seguindo</button><button aria-pressed="${S.socialTab === "pessoas"}" data-a="socialTab:pessoas">Pessoas</button></div>
 ${
   S.socialTab === "pessoas"
     ? `<div class="col"><h2 class="h2">Quem seguir</h2>${
         people.length
           ? people
               .map((p) => {
                 const f = api.follows.isPerson(p.user);
                 return `<div class="card row">${av(p.name)}<span class="grow"><b>${esc(p.name)}</b><br><span class="small mute">@${esc(p.user)} · ${p.followers} seguidores<br>${esc(p.bio)}</span></span><button class="chip" aria-pressed="${f}" data-a="followPerson:${esc(p.user)}">${f ? "Seguindo" : "Seguir"}</button></div>`;
               })
               .join("")
           : emptyBox("users", "Nenhum perfil público carregado ainda.")
       }
 <h2 class="h2">Organizadores</h2>${
   orgNames.length
     ? orgNames
         .map((o) => {
           const f = api.follows.isOrg(o);
           return `<div class="card row">${av(o)}<span class="grow"><b>${esc(o)}</b><br><span class="small mute">${S.events.filter((e) => e.org === o).length} evento(s)</span></span><button class="chip" aria-pressed="${f}" data-a="followOrg:${esc(o)}">${f ? "Seguindo" : "Seguir"}</button></div>`;
         })
         .join("")
     : emptyBox("party", "Nenhum organizador com festa publicada ainda.")
 }</div>`
     : list.length
       ? list.map(postCard).join("")
       : emptyBox(
           "chat",
           "Nada por aqui ainda. Siga pessoas e organizadores pra encher este feed.",
           `<button class="btn hot sm" data-a="socialTab:pessoas">Encontrar pessoas</button>`,
         )
 }
 <p class="small mute" style="text-align:center">Feed social separado do feed de eventos, com stories que somem em 24h.</p>`;
      };
      V.post = () => {
        const p = api.posts.find(S.params.id);
        if (!p) return emptyBox("", "Publicação não encontrada.");
        return `${backBar("Publicação")}${postCard(p)}
 <div class="col"><h2 class="h2">Comentários</h2>
 ${p.comments.length ? p.comments.map((c) => `<div class="row">${av(c.who, "sm")}<span class="card grow" style="padding:12px"><b>${esc(c.who)}</b><br>${esc(c.txt)}</span></div>`).join("") : emptyBox("", "Seja o primeiro a comentar.")}
 <div class="row"><span class="grow"><input type="text" id="commentTxt" placeholder="Escreva um comentário…"></span><button class="ic" data-a="comment:${p.id}" aria-label="Comentar">${I("send")}</button></div></div>`;
      };

      // [SUPABASE] DB: perfil = perfis (tipo_conta, bio, cidade) + contagens de follows/ingressos/salvos; foto no bucket 'avatares'. Hoje: S.user local.
      V.profile = () => {
        const u = api.profile.current(),
          myPosts = api.posts.byUser(u.user);
        const attended = api.tickets.list().filter((t) => t.status === "Utilizado");
        const savedIds = api.saved.list();
        const interestIds = api.interest.list();
        const tab = S.profileTab === "conquistas" ? "posts" : S.profileTab;
        let body = "";
        if (tab === "posts")
          body = myPosts.length
            ? myPosts.map(postCard).join("")
            : emptyBox(
                "camera",
                "Você ainda não publicou nada.",
                `<button class="btn hot sm" data-a="newPost">Criar publicação</button>`,
              );
        if (tab === "eventos")
          body = `<div class="col"><h3 class="h3">Frequentados</h3>${attended.length ? attended.map((t) => eventRow(ev(t.ev))).join("") : emptyBox("ticket", "Nenhum evento frequentado ainda.")}
 <h3 class="h3">Interesse</h3>${interestIds.length ? interestIds.map((id) => eventRow(ev(id))).join("") : emptyBox("", "Nenhum interesse marcado.")}
 <h3 class="h3">Salvos</h3>${savedIds.length ? savedIds.map((id) => eventRow(ev(id))).join("") : emptyBox("", "Nada salvo ainda.")}</div>`;
        if (tab === "orgs")
          body = `<div class="col">${S.orgs.map((o) => `<button class="card tap col" data-a="openOrg:${o.id}"><span class="row">${av(o.name)}<span class="grow"><b>${esc(o.name)}</b> ${o.verified ? `<span class="hot-t">${I("check")}</span>` : ""}<br><span class="small mute">${esc(o.cat)} · plano ${esc(o.plan)} · ${o.members.length} membros</span></span></span></button>`).join("")}
 <button class="btn ghost" data-a="go:bizSignup">+ Criar organização</button></div>`;
        return `${topBar("Perfil")}
 <div class="card col" style="align-items:center;text-align:center">${av(u.name, "lg")}
 <div><h1 class="h2">${esc(u.name)}</h1><p class="mute">@${esc(u.user)} · ${esc(u.city)}</p><p style="margin-top:6px">${esc(u.bio)}</p>
 <p class="small" style="margin-top:8px"><b>${u.followers}</b> seguidores · <b>${u.following}</b> seguindo · plano <span class="tag">${esc(u.plan)}</span> <span class="tag ${u.accountType === "empresa" ? "" : "grey"}">${u.accountType === "empresa" ? "Empresa" : "Usuário"}</span></p></div>
 <div class="grid2" style="width:100%"><button class="btn ghost" data-a="editProfile">Editar perfil</button><button class="btn ghost" data-a="shareProfile">Compartilhar</button></div>
 <button class="btn ghost" data-a="openPeopleSearch" style="width:100%">${I("users")}Buscar pessoas</button></div>
 <div class="grid2">

 <button class="kpi" data-a="go:saved"><span class="small mute">${I("mark")}Salvos</span><b>${savedIds.length}</b></button>
 <button class="kpi" data-a="go:notifications"><span class="small mute">${I("bell")}Avisos</span><b>${S.notifs.filter((n) => !n.read).length}</b></button></div>
 <div class="card col" style="gap:0">
 ${(u.accountType === "empresa"
   ? [
       ["business", "briefcase", "MOVA Business", "Em breve"],

       ["social", "camera", "MOVA Social", "Publicações e momentos"],
       ["explore", "compass", "Explorar", "Busca e filtros de festas"],
       ["organizer", "party", "Organizador", "Central da Festa e seus eventos"],
       ["plans", "spark", "Planos e taxas", "Limite mensal por plano"],
       ["settings", "gear", "Configurações", "Conta, privacidade, segurança e ajuda"],
     ]
   : [

       ["social", "camera", "MOVA Social", "Publicações e momentos"],
       ["explore", "compass", "Explorar", "Busca e filtros de festas"],
       ["organizer", "party", "Organizador", "Central da Festa e seus eventos"],
       ["business", "briefcase", "MOVA Business", "Em breve"],
       ["plans", "spark", "Planos e taxas", "Limite mensal por plano"],
       ["settings", "gear", "Configurações", "Conta, privacidade, segurança e ajuda"],
     ]
 )
   .map(
     ([r, em, t, d]) =>
       `<button class="menurow" data-a="go:${r}">${IC(em)}<span class="grow"><b>${t}</b><br><span class="small mute">${d}</span></span>${I("back")}</button>`,
   )
   .join("")}
 </div>
 <div class="seg"><button aria-pressed="${tab === "posts"}" data-a="profileTab:posts">Publicações</button><button aria-pressed="${tab === "eventos"}" data-a="profileTab:eventos">Eventos</button><button aria-pressed="${tab === "orgs"}" data-a="profileTab:orgs">Organizações</button></div>
 ${body}`;
      };

      // [SUPABASE] DB: salvos = tabela salvos (usuario_id, festa_id) com RLS do dono; lido via api.saved.list().
      V.saved = () => {
        const ids = api.saved.list();
        return `${backBar("Salvos")}${ids.length ? ids.map((id) => eventRow(ev(id))).join("") : emptyBox("", "Toque no marcador de um evento para guardar aqui.", `<button class="btn hot sm" data-a="go:explore">Explorar festas</button>`)}`;
      };

      V.tickets = () => {
        const tabs = ["Próximos", "Anteriores", "Cancelados", "Reembolsados"];
        const filt = (t) =>
          S.ticketTab === "Próximos"
            ? t.status === "Válido"
            : S.ticketTab === "Anteriores"
              ? t.status === "Utilizado"
              : S.ticketTab === "Cancelados"
                ? t.status === "Cancelado"
                : t.status === "Reembolsado";
        if(S.ticketsUnavailable)return backBar("Ingressos")+sectionError("Seus ingressos não carregaram.");
        const list = api.tickets.list().filter(filt);
        return `${backBar("MOVA Pass · Ingressos")}
 ${chipsRow(tabs, S.ticketTab, "ticketTab")}
 ${sectionPending("tickets") ? skeletonHTML("Carregando ingressos") : ``}${
   sectionPending("tickets") ? "" : list.length
     ? list
         .map((t) => {
           const e = ev(t.ev) || { id: "0", name: t.evName || "Evento", date: t.evDate || t.date, time: t.evTime || "", place: t.evPlace || "" };
           return `<div class="ticket col">
 <div class="row"><span class="mini-cover"><img src="${scene((+e.id || 1) + 2, 240, 240)}" alt=""></span>
 <span class="grow"><b>${esc(e.name)}</b><br><span class="small mute">${fmtDate(e.date)} · ${e.time} · ${esc(e.place)}</span><br><span class="tag ${t.status === "Válido" ? "" : t.status === "Utilizado" ? "grey" : t.status === "Cancelado" ? "bad" : "warn"}">${esc(t.status)}</span></span></div>
 <p class="small mute">${esc(t.lot)} · titular ${esc(t.holder)}<br>Valor ${brl(t.price)} + taxa ${brl(t.fee)} · comprado em ${fmtDate(t.date)} · código ${esc(t.code)}</p>
 <div class="grid2"><button class="btn hot" data-a="showTicket:${t.id}">Ver QR Code</button><button class="btn ghost" data-a="ticketMenu:${t.id}">Opções</button></div>
 </div>`;
         })
         .join("")
     : emptyBox(
         "ticket",
         "Nenhum ingresso nesta aba.",
         `<button class="btn hot sm" data-a="go:explore">Achar uma festa</button>`,
       )
 }
 ${sectionPending("tickets") ? "" : sbOn() ? '<p class="small mute">Ingressos emitidos pelo servidor MOVA. Pagamentos ainda não estão ativos.</p>' : '<p class="small mute">Nenhum pagamento foi processado: os ingressos ficam guardados só neste aparelho.</p>'}`;
      };

      // [SUPABASE] EDGE FUNCTION: checkout cria pedido + pagamento Mercado Pago (Pix/cartão) no servidor; ingresso só nasce no webhook aprovado (idempotência). Hoje: compra indisponível (tela em breve).
      // [SUPABASE] DB+REALTIME+PUSH: notificacoes (usuario_id, categoria, alvo) + realtime no app; push/e-mail/WhatsApp via Edge Function. Hoje: S.notifs local.
      V.notifications = () => {
        const cats = [
          "Todas",
          "Compras",
          "Eventos",
          "Social",
          "Organizadores",
          "Lista de espera",
          "Promoções",
          "Sistema",
          "Segurança",
        ];
        const cur = S.params.cat || "Todas";
        const list = cur === "Todas" ? S.notifs : S.notifs.filter((n) => n.cat === cur);
        return `${backBar("Notificações", `<button class="small hot-t" data-a="readAllNotifs">Ler todas</button>`)}
 ${chipsRow(cats, cur, "notifCat")}
 ${
   list.length
     ? list
         .map(
           (n) =>
             `<button class="card tap row" data-a="openNotif:${n.id}">${IC({ Compras: "ticket", Eventos: "party", Social: "chat", "Lista de espera": "cal", Promoções: "spark", Sistema: "gear", Segurança: "shield", Organizadores: "party" }[n.cat] || "bell")}<span class="grow"><span class="tag grey">${esc(n.cat)}</span> <span class="small mute">${esc(n.ago)}</span><br>${esc(n.txt)}</span>${n.read ? "" : '<span class="tag">novo</span>'}</button>`,
         )
         .join("")
     : emptyBox("", "Nenhuma notificação aqui.")
 }
 <button class="btn ghost" data-a="go:settings">Preferências de notificação</button>`;
      };


      const photoFiles=new WeakMap();
      function photos(d){return photoFiles.get(d)||[]}
      function draftCover(d){return d.usePhoto && photos(d)[0]?.url}
      function draftPictures(d){
        return `<label class="btn ghost">Adicionar fotos<input hidden id="partyPhotos" multiple type="file" accept="image/jpeg,image/webp,image/png"></label>
        ${photos(d).length?`<div class="photoStrip">${photos(d).map((p,i)=>`<button data-a="removePhoto:${i}" aria-label="Remover foto ${i+1}"><img draggable="false" src="${p.url}" alt=""><span>×</span></button>`).join("")}</div>
        <button class="chip" data-a="togglePhoto" aria-pressed="${!!d.usePhoto}">${d.usePhoto?"Primeira foto como capa":"Usar primeira foto como capa"}</button>`:""}`;
      }
      document.addEventListener("change",e=>{
        if(e.target.id!=="partyPhotos" || !S.draft)return;
        readDraft();const d=S.draft,list=photos(d);
        if(!list.length)d.usePhoto=true;
        for(const file of e.target.files){
          if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>52428800){toast("Use JPG, PNG ou WebP de até 50 MB.");continue}
          list.push({file,url:URL.createObjectURL(file)});
        }
        photoFiles.set(d,list);render("");
      });
      async function savePhotos(d,id){
        const c=sbNow(),list=photos(d);let errors=0;
        for(const [i,item] of list.entries()){
          try{
            const r=await movaUpload("festas-media",id+"/"+uid()+".jpg",item.file);
            if(!r.ok)throw Error();
            const result=await c.from("festa_midias").insert({festa_id:id,tipo:"foto",url:r.url,ordem:(ev(id)?.media?.length||0)+i});
            if(result.error)throw result.error;
            if(!i && d.usePhoto){
              const u=await c.from("festas").update({capa_url:r.url}).eq("id",id);
              if(u.error)throw u.error;
            }
          }catch{errors++}finally{URL.revokeObjectURL(item.url)}
        }
        photoFiles.delete(d);
        return errors;
      }
      function draftStepValid(d) {
        if (!d) return false;
        if ((d.step || 1) === 1) return !!d.name && d.name.trim().length >= 3;
        if (d.step === 2) return !!d.date && daysLeft(d.date) >= 0 && !!d.time && !!d.place && d.place.trim().length >= 2 && !!d.city;
        if (d.step === 3) return +d.cap >= 1 && +d.cap <= 100000 && d.price !== "" && +d.price >= 0;
        if (d.step === 4) return Array.isArray(d.styles) && d.styles.length > 0;
        return true;
      }

      V.create = () => {
        const d = S.draft || (S.draft = blankDraft());
        const n = Math.min(5, Math.max(1, d.step || 1));
        if (d.price == null) d.price = d.lots && d.lots[0] ? +d.lots[0].price : 0;
        if (!d.img) d.img = 5;
        const head = `<div class="top"><button class="logo" data-a="go:home" aria-label="MOVA início">MOVA<i>.</i></button><button class="mute" data-a="cancelDraft">Cancelar</button></div>
 <div class="wiz-head"><button class="ic" data-a="prev" aria-label="Voltar um passo">${I("back")}</button><div class="bar grow"><i style="width:${n * 20}%"></i></div><span class="small mute">${n}/5</span></div>`;
        const title = ["Qual é o nome do evento?", "Quando e onde?", "Quanta gente e quanto?", "Deixe com a sua cara", "Tudo certo?"][n - 1];
        const field = (id, label, type = "text", extra = "") =>
          `<label class="fl">${label}<input id="${id}" type="${type}" value="${esc(d[id === "dName" ? "name" : id === "dDate" ? "date" : id === "dTime" ? "time" : id === "dPlace" ? "place" : id === "dPrice" ? "price" : "about"] ?? "")}" ${extra}></label>`;
        const pick = (list, sel, act) =>
          `<div class="chips">${list.map((x) => `<button class="chip" aria-pressed="${sel(x)}" data-a="${act}:${x}">${x}</button>`).join("")}</div>`;
        const cap = +d.cap || 200;
        const capMin = Math.min(10, cap), capMax = Math.max(2000, cap);
        const cityOpts = d.city && !CITIES.includes(d.city) ? [d.city, ...CITIES] : CITIES;
        let body = "";
        if (n === 1) {
          body = field("dName", "Nome", "text", 'maxlength="32" placeholder="Ex.: Aniversário da Lu"');
        } else if (n === 2) {
          body = field("dDate", "Data", "date", `min="${todayStr()}"`) +
            field("dTime", "Horário", "time") +
            field("dPlace", "Local ou bairro", "text", 'maxlength="40" placeholder="Ex.: Ondina"') + `<button class="btn ghost" data-a="venuePicker">${I("pin")} ${Number.isFinite(d.lat)?"Ajustar ponto da festa":"Marcar local no mapa"}</button>`;
        } else if (n === 3) {
          body = `<label class="fl">Vagas: <b id="capv" class="capv">${cap}</b><input type="range" id="dCap" min="${capMin}" max="${capMax}" step="5" value="${cap}" oninput="document.getElementById('capv').textContent=this.value"></label>` +
            field("dPrice", "Ingresso em reais (0 = grátis)", "number", 'min="0" max="999"');
        } else if (n === 4) {
          body = `${draftPictures(d)}<div class="grid3">${[5, 6, 11, 12, 13, 14].map((i) => `<button class="swatch" aria-label="Capa ${i}" aria-pressed="${d.img === i}" data-a="pickCover:${i}"><img src="${scene(i, 200, 240)}" alt=""></button>`).join("")}</div>
 <label class="fl">Estilos musicais (escolha um ou mais)</label>${pick(STYLES, (x) => (d.styles || []).includes(x), "dStyle")}
 <label class="fl">O que tem na festa</label>${pick(PERKS, (x) => (d.perks || []).includes(x), "dPerk")}
 <label class="fl">Cidade<select id="dCity">${cityOpts.map((x) => `<option ${d.city === x ? "selected" : ""}>${x}</option>`).join("")}</select></label>` +
            field("dAbout", "Descrição curta", "text", 'maxlength="70" placeholder="O que vai rolar?"');
        } else {
          const pv = Object.assign({}, d, {
            n: 0,
            org: "Você",
            coverSeed: d.img,
            date: d.date,
            time: d.time,
            place: d.place || "Local a definir",
            city: d.city || S.user.city || "Salvador",
            cat: d.cat || "Festas",
          });
          body = `<article class="ev-preview"><img ${movaMediaAttrs(draftCover(d) || coverSrcOf(pv))} alt="" onerror="this.onerror=null;this.src='${scene(coverSeedOf(pv), 600, 900)}'">
 <div class="info"><h2>${esc(d.name || "Seu evento")}</h2><p class="small">${fmtDate(d.date)} · ${esc(d.time || "")} · ${esc(d.place || "Local a definir")}</p><p class="small mute">${d.cap} vagas · ${+d.price ? brl(+d.price) : "Grátis"}</p></div></article>`;
        }
        if(n===5)body+=draftPictures(d);
        const cta = n < 5 ? "Continuar" : d.editId ? "Salvar alterações" : "Publicar no feed";
        return `<div class="wiz col">${head}<h1>${title}</h1>${body}<div class="grow"></div><button class="btn ${n < 5 ? "" : "hot"}" data-a="next" ${draftStepValid(Object.assign({}, d, { step: n })) ? "" : "disabled"}>${cta}</button></div>`;
      };

      // [SUPABASE] DB: organizador = festas onde organizador_id=auth.uid() ou membro da organização (RLS por papel). Hoje: flag e.mine local.
      const organizerBase = () => {
        const mine = api.organizer.events();
        const drafts = mine.filter((e) => e.status === "Rascunho");
        return `${backBar("Organizador")}
 <button class="btn hot" data-a="newEvent">+ Criar evento</button>
 <div class="grid2">${kpi("Meus eventos", mine.length)}${kpi(
   sbOn() ? "Confirmados nas suas festas" : "Confirmações nesta prévia",
   mine.reduce((a, e) => a + e.n, 0),
 )}</div>
 <h2 class="h2">Central da Festa</h2>
 ${
   mine.length
     ? mine
         .map(
           (e) =>
             `<button class="card tap row" data-a="openDash:${e.id}"><span class="mini-cover"><img src="${scene((+e.id || 1) + 2, 240, 240)}" alt=""></span><span class="grow"><b>${esc(e.name)}</b><br><span class="small mute">${fmtDate(e.date)} · ${e.n}/${e.cap} confirmados · ${esc(e.status)}</span><span class="meter" style="display:block;margin-top:6px"><i style="width:${Math.min(100, (e.n / e.cap) * 100)}%"></i></span></span>${I("back")}</button>`,
         )
         .join("")
     : emptyBox("party", "Você ainda não organiza nenhuma festa.")
 }
 ${drafts.length ? `<h2 class="h2">Rascunhos</h2>${drafts.map((e) => eventRow(e)).join("")}` : ""}
 <div class="card col"><h3 class="h3">Calendário</h3>${
   [...mine]
     .sort((a, b) => daysLeft(a.date) - daysLeft(b.date))
     .map((e) => `<p class="row between"><span>${fmtDate(e.date)}</span><b>${esc(e.name)}</b></p>`)
     .join("") || '<p class="mute small">Sem eventos no calendário.</p>'
 }</div>
`;
      };

      /* Painel financeiro do evento — composição original: balão de pensamento,
   anel de lotação com a gota fluida no centro, arrecadação e ações rápidas */
      // [SUPABASE] DB: painel financeiro = agregações de pedidos/pagamentos/despesas da festa (view ou RPC). Hoje: soma local de lotes e despesas do próprio evento.
      function finHero(e, revenue, expenses) {
        const pct = e.cap ? Math.min(100, Math.round((e.n / e.cap) * 100)) : 0,
          left = Math.max(0, e.cap - e.n),
          C = 2 * Math.PI * 108,
          A = C * 0.78;
        const dl = daysLeft(e.date),
          daysTxt = dl < 0 ? "Já foi" : dl === 0 ? "É hoje" : dl === 1 ? "Falta 1 dia" : "Em " + dl + " dias";
        const use = e.budget ? expenses / e.budget : 0;
        const tip =
          use >= 0.8
            ? ["O orçamento tá apertando. Bora revisar os gastos?", "dashTab:financeiro", "Ver financeiro"]
            : !e.n
              ? [
                  "Lista vazia ainda. Manda o convite que a galera aparece.",
                  "shareEvent:" + e.id,
                  "Mandar convite",
                ]
              : e.n / e.cap < 0.75
                ? ["Ainda tem vaga sobrando. Um story novo costuma ajudar.", "dashTab:divulgacao", "Divulgar"]
                : ["Casa quase cheia. Já deixa o check-in no jeito.", "dashTab:convidados", "Ver convidados"];
        return `<div class="think"><svg viewBox="0 0 320 112" preserveAspectRatio="none" aria-hidden="true"><path d="M60 90C32 94 10 80 14 62C4 46 18 28 44 30C54 12 90 8 112 20C132 4 182 4 204 19C228 8 268 14 276 33C302 32 316 50 305 64C312 82 288 94 260 89C244 106 202 108 180 97C158 110 118 108 102 96C90 102 68 100 60 90Z"/></svg><p>${daysTxt}. ${left} vagas.<br>${pct > 75 ? "O evento tá quase cheio..." : e.n ? "A lista tá crescendo..." : "Bora chamar a galera..."}</p><i></i><i></i></div>
 <div class="ring"><svg viewBox="0 0 250 250" role="img" aria-label="${pct}% lotado"><g transform="rotate(130 125 125)"><circle cx="125" cy="125" r="108" stroke="var(--line)" stroke-dasharray="${A} ${C}"/><circle cx="125" cy="125" r="108" stroke="var(--hot)" stroke-dasharray="${(A * pct) / 100 || 0.1} ${C}"/></g></svg><div class="goo orb"><img alt="" src="${blob()}"></div></div>
 <div class="money"><p class="mute">${esc(e.name)} arrecadou</p><b>${brl(revenue)}</b><p class="small mute">${fmtDate(e.date)} · ${e.time} · ${daysTxt}</p></div>
 <div class="acts">${[
   ["down", "withdraw:" + e.id, "Sacar"],
   ["wallet", "dashTab:financeiro", "Gastos"],
   ["qr", "dashTab:checkin", "Ler QR"],
   ["edit", "editEvent:" + e.id, "Editar evento"],
 ]
   .map((a) => `<button data-a="${a[1]}"><span class="ic">${I(a[0])}</span>${a[2]}</button>`)
   .join("")}</div>
 <div class="tip"><img alt="" src="${blob()}"><p class="small">${tip[0]}</p><button class="link" data-a="${tip[1]}">${tip[2]}</button></div>`;
      }
      const ICONS2 = { down: "M12 4v12m-5-5 5 5 5-5M5 20h14" };
      const DASH_TABS = [
        ["geral", "Visão geral"],
        ["convidados", "Participantes"],
        ["ingressos", "Ingressos"],
        ["espera", "Lista de espera"],
        ["checkin", "Check-in"],
        ["divulgacao", "Divulgação"],
        ["financeiro", "Financeiro"],
        ["stats", "Estatísticas"],
        ["equipe", "Equipe"],
        ["config", "Configurações"],
      ];
      // [SUPABASE] DB: Central da Festa = festas+convidados/confirmados+lotes+lista_espera+equipe; cada aba lê/escreve sua tabela com RLS do organizador. Hoje: tudo no objeto da festa.
      V.dash = () => {
        const e = ev(S.params.id);
        if (!e) return emptyBox("", "Evento não encontrado.");
        const tab = S.dashTab;
        const revenue = e.lots.reduce((a, l) => a + l.sold * l.price, 0);
        const fees = (revenue * S.platform.fee) / 100;
        const expenses = api.expenses.total(e);
        let body = "";
        if (tab === "geral")
          body = `${finHero(e, revenue, expenses)}
 <button class="card col" style="text-align:left;width:100%" data-a="dashTab:convidados"><span class="row between"><span class="row">${I("users")} Confirmados</span><span class="chip">${Math.round((e.n / e.cap) * 100)}% lotado</span></span><span><span class="big">${e.n}</span> <span class="mute">/ ${e.cap}</span></span><span class="bar" style="display:block"><i style="width:${Math.min(100, (e.n / e.cap) * 100)}%"></i></span></button>
   <div class="grid2">${kpi(
   "Ingressos vendidos",
   e.lots.reduce((a, l) => a + l.sold, 0),
 )}${kpi("Vagas disponíveis", Math.max(0, e.cap - e.n))}${kpi("Despesas", brl(expenses))}</div>
 <p class="small mute">Receita e repasses só aparecem quando o pagamento real for conectado ao servidor.</p>
 <div class="card col"><h3 class="h3">Desempenho</h3>
 <div class="meter" style="height:auto;background:none"><span class="row between small"><span>Ocupação</span><b>${Math.round((e.n / e.cap) * 100)}%</b></span><span class="bar" style="display:block"><i style="width:${Math.min(100, (e.n / e.cap) * 100)}%"></i></span></div>
 <div class="meter" style="height:auto;background:none"><span class="row between small"><span>Entradas</span><b>${api.guests.list(e).filter((g) => g.inside).length} de ${e.n}</b></span><span class="bar" style="display:block"><i style="width:${e.n ? (api.guests.list(e).filter((g) => g.inside).length / e.n) * 100 : 0}%"></i></span></div>
 <div class="meter" style="height:auto;background:none"><span class="row between small"><span>Orçamento usado</span><b>${e.budget ? Math.round((expenses / e.budget) * 100) : 0}%</b></span><span class="bar" style="display:block"><i style="width:${e.budget ? Math.min(100, (expenses / e.budget) * 100) : 0}%;${e.budget && expenses / e.budget >= 0.8 ? "background:#ffc857" : ""}"></i></span></div>
 <p class="small mute">${e.views} visualizações · ${e.interest} interessados</p></div>
 <div class="card col"><h3 class="h3">Ações rápidas</h3>
 <div class="grid2"><button class="btn ghost" data-a="editEvent:${e.id}">Editar</button>
 <button class="btn ghost" data-a="shareEvent:${e.id}">Compartilhar convite</button>
 <button class="btn ghost" data-a="dashTab:divulgacao">Divulgar</button>
 <button class="btn ghost" data-a="postReport:${e.id}">Relatório pós-festa</button></div></div>`;
        if (tab === "convidados") {
          const counts = {};
          api.guests.list(e).forEach((g) => (counts[g.rsvp] = (counts[g.rsvp] || 0) + 1));
          body = `<div class="grid2">${kpi("Confirmados", counts["Confirmado"] || 0)}${kpi("Talvez", counts["Talvez"] || 0)}${kpi("Aguardando", counts["Aguardando"] || 0)}${kpi("Recusados", counts["Recusado"] || 0)}</div>
 <div class="row"><span class="grow"><input type="text" id="guestName" placeholder="Nome do convidado"></span><button class="btn hot sm" data-a="addGuest:${e.id}">Adicionar</button></div>
 <div class="grid2"><button class="btn ghost" data-a="inviteMova:${e.id}">Convidar usuários MOVA</button><button class="btn ghost" data-a="shareEvent:${e.id}">Convite por link/WhatsApp</button></div>
 <div class="card col" style="gap:0">${
   api.guests.list(e).length
     ? api
         .guests
         .list(e)
         .map(
           (g, i) => `<div class="menurow">${av(g.name, "sm")}<span class="grow"><b>${esc(g.name)}</b> ${g.vip ? '<span class="tag warn">VIP</span>' : ""}<br><span class="small mute">${esc(g.rsvp)} · +${g.plus} acompanhante(s) · ${esc(g.lot || "")}</span></span>
 <button class="chip" data-a="guestMenu:${e.id}|${i}" aria-label="Opções de ${esc(g.name)}">•••</button></div>`,
         )
         .join("")
     : emptyBox("users", "Lista vazia ainda. Manda o convite que a galera aparece.")
 }</div>
 <div class="card col"><h3 class="h3">Regras da lista</h3>
 ${switchRow("Restringir convites", "Só quem está na lista entra", "restrictInvites")}
 ${switchRow("Permitir acompanhantes", "Até 2 por convidado", "allowPlus")}
 <button class="btn ghost" data-a="reuseGuests:${e.id}">Reutilizar lista em outro evento</button></div>`;
        }
        if (tab === "ingressos")
          body = `<div class="col">${e.lots
            .map(
              (
                l,
              ) => `<div class="card col"><div class="row between"><b>${esc(l.name)}</b><b class="hot-t">${l.price ? brl(l.price) : "Grátis"}</b></div>
 <div class="meter"><i style="width:${l.stock ? Math.min(100, (l.sold / l.stock) * 100) : 0}%"></i></div>
 <p class="small mute">${l.sold} vendidos de ${l.stock} · limite ${l.limit}/comprador · vendas até ${fmtDate(l.to)} · receita ${brl(l.sold * l.price)}</p></div>`,
            )
            .join("")}
 <button class="btn ghost" data-a="editEvent:${e.id}">Editar lotes e estoque</button>
 <div class="card col"><h3 class="h3">Cupons</h3>${e.coupons.map((c) => `<p class="row between"><span><b>${esc(c.code)}</b> <span class="small mute">−${c.off}${c.kind === "%" ? "%" : ""} · ${c.uses}/${c.limit} usos · até ${fmtDate(c.until)}</span></span><button class="small bad-t" data-a="delCoupon:${e.id}|${esc(c.code)}">Excluir</button></p>`).join("")}
 <div class="row"><span class="grow"><input type="text" id="newCoupon" placeholder="NOVOCUPOM"></span><span style="width:90px"><input type="number" id="newCouponOff" placeholder="%" min="1" max="80"></span><button class="btn hot sm" data-a="createCoupon:${e.id}">Criar</button></div></div>
 <div class="card col"><h3 class="h3">Cortesias e pré-venda</h3>
 <button class="btn ghost" data-a="courtesy:${e.id}">Emitir cortesia</button>
 <button class="btn ghost" data-a="presale:${e.id}">Abrir pré-venda exclusiva</button>
 <button class="btn ghost" data-a="boxOffice:${e.id}">Venda presencial (bilheteria)</button></div></div>`;
        if (tab === "espera") {
          const wl = e.waitlist || [];
          body = wl.length
            ? `<div class="card col" style="gap:0">${wl.map((w, i) => `<div class="menurow"><b>${i + 1}º</b><span class="grow"><b>${esc(w.name)}</b><br><span class="small mute">${esc(w.status || "Aguardando vaga")}</span></span><button class="chip" data-a="offerWaitlist:${e.id}|${i}">Oferecer vaga</button></div>`).join("")}</div>`
            : emptyBox(
                "",
                "Ninguém na lista de espera. Quando esgotar, a fila aparece aqui com posição, prazo e expiração automáticos.",
              );
          body += `<p class="small mute">${sbOn() ? "Oferecer vaga reserva o lugar por 12 horas para a próxima pessoa da fila." : "Fila de espera e aviso de vagas estarão disponíveis após a integração do servidor."}</p>`;
        }
        if (tab === "checkin") {
          const inside = api.guests.list(e).filter((g) => g.inside).length;
          const nextGuest = api.guests.list(e).find((g) => !g.inside);
          body = `<div class="grid2">${kpi("Entraram", inside)}${kpi("Faltam", Math.max(0, e.n - inside))}</div>
 <div class="card col" style="align-items:center;text-align:center"><div class="qrbox">${qrSVG("scan" + e.id, 150)}</div>
 <p class="small mute">${sbOn() ? "Informe o código do ingresso para validar no servidor (uso único). Leia o QR pela câmera ou digite o código abaixo." : "Check-in local de prévia. Ingressos e QR ainda não são validados pelo servidor."}</p>
 <div class="row"><button class="btn hot" data-a="openQrScanner:${e.id}">Ler QR pela câmera</button></div>
 <div class="row"><span class="grow"><input type="text" id="checkCode" placeholder="Código do ingresso" aria-label="Código do ingresso"></span><button class="btn hot sm" data-a="checkinCode:${e.id}">Validar</button></div>
 <button class="btn hot" data-a="scanNext:${e.id}">Ler próximo da lista${nextGuest ? ": " + esc(nextGuest.name) : ""}</button>
 <button class="btn ghost" data-a="scanInvalid:${e.id}">Ver exemplo de ingresso inválido</button></div>
 <div class="row"><span class="grow"><input type="text" id="checkSearch" placeholder="Buscar pelo nome…" aria-label="Buscar convidado pelo nome"></span><button class="btn hot sm" data-a="checkSearchBtn:${e.id}">Buscar</button></div>
 <div class="card col" style="gap:0" id="checkList">${
   api.guests.list(e).length
     ? api
         .guests
         .list(e)
         .map(
           (g, i) => `<div class="menurow">${av(g.name, "sm")}<span class="grow"><b>${esc(g.name)}</b><br><span class="small mute">${g.inside ? "Já entrou" : "Aguardando entrada"}</span></span>${g.inside ? '<span class="tag grey">Utilizado</span>' : `<button class="chip" data-a="manualCheckin:${e.id}|${i}">Check-in manual</button>`}</div>`,
         )
         .join("")
     : emptyBox("users", "Nenhum convidado para o check-in ainda.")
 }</div>`;
        }
        if (tab === "divulgacao")
          body = `<div class="grid2">${kpi("Visualizações", e.views)}${kpi("Interessados", e.interest)}${kpi("Conversão", Math.round((e.n / Math.max(1, e.views)) * 100) + "%")}${kpi("Stories", api.stories.list().filter((s) => s.ev === e.id).length)}</div>
 <div class="card col"><h3 class="h3">Divulgar</h3>
 <button class="btn ghost" data-a="newStoryFor:${e.id}">${I("camera")}Postar story do evento</button>
 <button class="btn ghost" data-a="shareEvent:${e.id}">${I("link")}Criar convite compartilhável</button>
 <button class="btn ghost" data-a="inviteMova:${e.id}">${I("users")}Convidar usuários MOVA</button>
</div>
 <div class="card col"><h3 class="h3">Prévia no feed</h3>${coverHTML(e, 140)}</div>`;
        if (tab === "equipe")
          body = `<div class="card col" style="gap:0">${e.team.map((m, i) => `<div class="menurow">${av(m.name, "sm")}<span class="grow"><b>${esc(m.name)}</b><br><span class="small mute">${esc(m.role)} · ${(ROLE_PERMS[m.role] || []).join(", ")}</span></span>${i ? `<button class="chip" data-a="teamMenu:${e.id}|${i}" aria-label="Opções de ${esc(m.name)}">•••</button>` : '<span class="tag">Você</span>'}</div>`).join("")}</div>
 <div class="row"><span class="grow"><input type="text" id="teamName" placeholder="Nome do coorganizador"></span>
 <span style="width:140px"><select id="teamRole">${ROLES.slice(1)
   .map((r) => `<option>${r}</option>`)
   .join("")}</select></span></div>
 <button class="btn hot" data-a="addTeam:${e.id}">Adicionar à equipe</button>
 <p class="small mute">Permissões por papel, aplicáveis por evento ou organização. Coorganizadores compartilham a gestão.</p>`;
        if (tab === "config")
          body = `<div class="card col"><h3 class="h3">Configurações do evento</h3>
 <p class="row between"><span>Status</span><span class="tag">${esc(e.status)}</span></p>
 <p class="row between"><span>Visibilidade</span><b>${esc(e.visibility)}</b></p>
 <p class="row between"><span>Tipo</span><b>${esc(e.type)}</b></p>
 <button class="btn ghost" data-a="editEvent:${e.id}">${I("edit")}Editar informações</button>
 
 <button class="btn ghost" data-a="archiveEvent:${e.id}">${I("doc")}Arquivar</button>
 <button class="btn danger" data-a="cancelEventAsk:${e.id}">Cancelar evento</button>
 ${(e.mine || S.user.role === "admin") ? `<button class="btn danger" data-a="deleteEventAsk:${e.id}">Excluir evento</button>` : ""}</div>`;
        return `${backBar("Central da Festa")}
 <button class="card tap row" data-a="openEvent:${e.id}"><span class="mini-cover"><img src="${scene((+e.id || 1) + 2, 240, 240)}" alt=""></span><span class="grow"><b>${esc(e.name)}</b><br><span class="small mute">${fmtDate(e.date)} · ${e.time} · ${esc(e.place)} · ${esc(e.status)}</span></span><span class="small hot-t">Ver página</span></button>
 ${chipsRow(
   DASH_TABS.map((t) => t[1]),
   (DASH_TABS.find((t) => t[0] === tab) || [])[1],
   "dashTabLabel",
 )}
 ${body}`;
      };

      /* ======== VIEWS: organizações, configurações ======== */
      // [SUPABASE] DB: organizações/membros/papéis = organizacoes + organizacao_membros (papel por organização/evento, RLS). Hoje: S.orgs local.
      V.orgs = () => `${backBar("Organizações")}
<p class="mute">Uma conta pessoal, várias organizações, papéis diferentes em cada uma.</p>
${S.orgs
  .map(
    (
      o,
    ) => `<div class="card col"><div class="row">${av(o.name)}<span class="grow"><b>${esc(o.name)}</b> ${o.verified ? `<span class="hot-t">${I("check")}</span>` : ""}<br><span class="small mute">${esc(o.cat)} · ${esc(o.cnpj)}<br>${esc(o.email)} · ${esc(o.addr)}</span></span><span class="tag">${esc(o.plan)}</span></div>
<p class="small mute">Membros: ${o.members.map((m) => esc(m.name) + " (" + esc(m.role) + ")").join(" · ")}</p>
<div class="grid2"><button class="btn ghost" data-a="go:business">Abrir Business</button><button class="btn ghost" data-a="editOrg:${o.id}">Editar dados</button></div></div>`,
  )
  .join("")}
<button class="btn hot" data-a="go:bizSignup">+ Criar organização</button>`;

      // [SUPABASE] AUTH+DB: configurações = auth.updateUser (senha/e-mail), MFA (auth.mfa enroll/challenge p/ 2FA), sessões (auth.admin via Edge Function), prefs em perfis. Hoje: toggles locais.
      const settingsBase = () => {
        const u = S.user,
          tab = S.setTab;
        let body = "";
        if (tab === "dados")
          body = `<div class="col">
 <label class="fl">Nome<input type="text" id="setName" value="${esc(u.name)}"></label>
 <label class="fl">Nome de usuário<input type="text" id="setUser" value="${esc(u.user)}"></label>
 <label class="fl">E-mail<input type="email" id="setEmail" value="${esc(u.email)}"></label>
 <label class="fl">Telefone<input type="tel" id="setPhone" value="${esc(u.phone)}"></label>
 <label class="fl">Cidade<select id="setCity">${CITIES.map((c) => `<option ${u.city === c ? "selected" : ""}>${c}</option>`).join("")}</select></label>
 <label class="fl">Nascimento<input type="date" id="setBirth" value="${esc(u.birth || "")}"></label>
 <label class="fl">Bio<textarea id="setBio">${esc(u.bio)}</textarea></label>
 <button class="btn ghost" data-a="uploadAvatar">Enviar foto de perfil</button>
 <button class="btn hot" data-a="saveSettings">Salvar dados</button></div>`;
        if (tab === "privacidade")
          body = `<div class="card col" style="gap:0">
 ${switchRow("Perfil público", "Qualquer pessoa pode ver seu perfil", "publicProfile")}
 ${switchRow("Histórico de eventos público", "Mostrar festas que você frequentou", "publicHistory")}
 ${switchRow("Mostrar minha presença", "Amigos veem quando você confirma", "sharePresence")}
 ${switchRow("Compartilhar localização", "Eventos próximos de você (Nearby)", "location")}
 ${switchRow("Marketing", "Receber campanhas de organizadores (LGPD)", "marketing")}
 </div><button class="btn ghost" data-a="exportMyData">Exportar meus dados</button><button class="btn ghost" data-a="deleteAccountAsk">Excluir minha conta</button><button class="btn ghost" data-a="privacy">Política de Privacidade</button>`;
        if (tab === "seguranca")
          body = `<div class="col">
 <div class="card col" style="gap:0">${switchRow("Autenticação em dois fatores", "Código extra ao entrar", "twofa")}</div>
 <label class="fl">Nova senha<input type="password" id="newPw" placeholder="••••••••"></label>
 <button class="btn ghost" data-a="changePw">Alterar senha</button>
 <div class="card col"><h3 class="h3">Sessões ativas</h3>
 ${S.sessions.map((s, i) => `<p class="row between"><span>${esc(s.dev)}<br><span class="small mute">${esc(s.when)}</span></span>${s.cur ? '<span class="tag">Atual</span>' : `<button class="chip" data-a="killSession:${i}">Encerrar</button>`}</p>`).join("")}</div></div>`;
        if (tab === "notificacoes")
          body = `<div class="card col" style="gap:0">
 ${switchRow("Push", "Notificações no celular", "push")}
 ${switchRow("E-mail", "Resumo e confirmações por e-mail", "email")}
 ${switchRow("No aplicativo", "Central de notificações da MOVA", "inapp")}
 </div><p class="small mute">Categorias: compras, eventos, social, organizadores, lista de espera, promoções, sistema e segurança.</p>`;
        if (tab === "pagamentos")
          body = `<div class="card col"><span class="tag grey">Em breve</span><h3 class="h3">Formas de pagamento</h3>
 <p class="small mute">Cartões, Pix e histórico de compras entram quando o servidor financeiro for conectado. Nenhum dado de pagamento é coletado nesta prévia.</p></div>
 <button class="btn ghost" data-a="go:tickets">Ver meus ingressos</button>`;
        if (tab === "ajuda")
          body = `<div class="col">
 ${[
   ["Como transfiro um ingresso?", "A transferência entra quando o servidor financeiro for conectado. Até lá, o QR fica na carteira local."],
   ["Como peço reembolso?", "Reembolsos seguem a política do evento e entram quando o pagamento for conectado."],
   [
     "Organizar festa é grátis?",
     "Sim. Eventos pessoais e gratuitos não pagam assinatura; a taxa só existe sobre ingressos vendidos.",
   ],
   ["Preciso de empresa pra vender?", "Não. Qualquer conta pode criar evento pago; organização é opcional."],
 ]
   .map(
     ([q, a]) =>
       `<details class="faq"><summary>${q}</summary><p class="mute" style="margin-top:8px">${a}</p></details>`,
   )
   .join("")}
 <button class="btn hot" data-a="supportNew">${I("chat")} Abrir protocolo de atendimento</button>
 <button class="btn ghost" data-a="terms">Termos de Uso</button>
 <button class="btn ghost" data-a="privacy">Política de Privacidade</button>
 <button class="btn ghost" data-a="installApp">Instalar a MOVA</button></div>`;
        return `${backBar("Configurações")}
 ${chipsRow(["dados", "privacidade", "seguranca", "notificacoes", "pagamentos", "ajuda"], tab, "setTab")}
 ${body}
 <button class="btn danger" data-a="logoutAsk">Sair da conta</button>
   <button class="btn ghost" data-a="resetLocal">Limpar dados locais</button>`;
      };

      /* ======== AÇÕES + ROTEADOR ======== */
      const NAV = [
        ["home", "home", "Início"],
        ["city", "pin", "Cidade"],
        ["create", "plus", "Criar"],
        ["organizer", "users", "Central"],
        ["tickets", "ticket", "Ingressos"],
      ];
      const NAV_CUR = {
        dash: "organizer",
        business: "organizer",
        explore: "city",
        tickets: "tickets",
        saved: "profile",
        settings: "profile",
        notifications: "profile",
        social: "home",
        post: "home",
      };
      const NONAV = ["splash", "createIntro", "create"];
      function render(dir = "fwd") {
        save();
        const PUBLIC = [
          "splash",
          "auth",
          "signup",
          "bizSignup",
          "recover",
          "recovery",
          "visitor",
          "waitlist",
          "claim",
          "event",
          "orgPublic",
          "explore",
          "city",
          "terms",
          "privacy",
        ];
        const route = S.logged ? S.route : PUBLIC.includes(S.route) ? S.route : "auth";
        const view = V[route] || V.home;
        $("#view").innerHTML =
          route === "splash"
            ? view()
            : `<div class="screen ${dir} ${NONAV.includes(route) ? "nonnav" : ""}">${apiStatusHTML()}${view()}</div>`;
        const nav = $("#nav");
        const phone = $("#phone");
        const cur = NAV_CUR[S.route] || (S.route === "visitor" || S.route === "splash" ? "home" : S.route);
        const item = ([r, ic, l]) =>
          `<button data-a="nav:${r}" aria-current="${cur === r ? "page" : "false"}">${I(ic)}<span>${l}</span></button>`;
        nav.innerHTML = `<div class="dock">${item(NAV[0])}${item(NAV[1])}<button class="plus" data-a="nav:create" aria-current="${S.route === "create" || S.route === "createIntro" ? "page" : "false"}" aria-label="Criar evento">${I("plus")}</button>${item(NAV[3])}${item(NAV[4])}</div>`;
        const hideNav = NONAV.includes(route);
        nav.hidden = hideNav;
        phone.classList.toggle("nav", !hideNav);
      }
      function go(route, params = {}) {
        if(route==="admin" && !canAdmin())return toast("Área exclusiva de administradores.");
        if (S.route !== route) S.hist.push(S.route);
        S.route = route;
        S.params = Object.assign({}, S.params, params);
        closeSheet();
        render("fwd");
        const sc = $(".screen");
        if (sc) sc.scrollTop = 0;
        if (route === "admin") history.replaceState(null, "", "#/admin");
        else if (location.hash === "#/admin") history.replaceState(null, "", location.pathname + location.search);
        loading();
      }
      function back() {
        const prev = S.hist.pop() || "home";
        S.route = prev;
        closeSheet();
        render("back");
        loading();
      }
      const toggleIn = (arr, v) => {
        const i = arr.indexOf(v);
        if (i >= 0) arr.splice(i, 1);
        else arr.push(v);
        return i < 0;
      };
      function readDraft() {
        const d = S.draft;
        if (!d) return;
        const get = (id, fn) => {
          const el = document.getElementById(id);
          if (el) fn(el.value);
        };
        get("dName", (v) => (d.name = v));
        get("dCat", (v) => (d.cat = v));
        get("dAbout", (v) => (d.about = v));
        get("dDate", (v) => (d.date = v));
        get("dCity", (v) => (d.city = v));
        get("dTime", (v) => (d.time = v));
        get("dEnd", (v) => (d.end = v));
        get("dPlace", (v) => (d.place = v));
        get("dAddr", (v) => (d.addr = v));
        get("dCap", (v) => (d.cap = v === "" ? 0 : +v));
        get("dPrice", (v) => {
          d.price = v === "" ? 0 : +v;
          if (d.lots && d.lots[0]) {
            d.lots[0].price = d.price;
            // Só o rascunho novo espelha nome e estoque no primeiro lote.
            // Na edição, o lote existente mantém nome e estoque.
            if (!d.editId) {
              d.lots[0].stock = d.cap;
              d.lots[0].name = d.price > 0 ? "Pista · 1º lote" : "Entrada gratuita";
            }
          }
          d.type = d.price > 0 ? "Pago" : "Gratuito";
        });
        get("dAge", (v) => (d.age = v));
        get("dOrg", (v) => (d.org = v));
        get("dRules", (v) => (d.rules = v));
        get("dAccess", (v) => (d.access = v));
        get("dContact", (v) => (d.contact = v));
        get("dCancel", (v) => (d.cancelPolicy = v));
        const rec = document.getElementById("dRec");
        if (rec) d.recurring = rec.checked;
        d.lots.forEach((l, i) => {
          get("lotName" + i, (v) => (l.name = v));
          get("lotPrice" + i, (v) => (l.price = +v || 0));
          get("lotStock" + i, (v) => (l.stock = v === "" ? 0 : +v));
          get("lotLimit" + i, (v) => (l.limit = v === "" ? 0 : +v));
          get("lotTo" + i, (v) => (l.to = v));
        });
      }
      // [SUPABASE] DB: festas.estacionamento boolean default false (atributo do organizador; filtro = where estacionamento). Hoje: e.parking derivado do perk.
      // [SUPABASE] DB: publicar/editar festa = insert/update festas (visibilidade, tipo, idade, regras) + lotes; slug único. Hoje: mutação em S.events.
      function publishDraftBase(status) {
        readDraft();
        const d = S.draft;
        if (!d.name) {
          toast("Dá um nome pra festa primeiro ");
          d.step = 1;
          render();
          return;
        }
        const base = {
          name: d.name,
          cat: d.cat,
          date: d.date,
          time: d.time,
          end: d.end,
          place: d.place || "A definir",
          addr: d.addr || d.place + ", " + d.city,
          city: d.city,
          online: d.online,
          cap: d.cap,
          age: d.age,
          about: d.about,
          rules: d.rules,
          access: d.access,
          contact: d.contact,
          visibility: d.visibility,
          type: d.type,
          em: d.em,
          styles: d.styles,
          perks: d.perks,
          parking: d.perks.includes("Estacionamento"),
          org: d.org,
          price: d.lots[0] ? d.lots[0].price : 0,
          lots: d.lots,
          cancelPolicy: d.cancelPolicy,
          coverUrl: d.coverUrl || "",
          coverSeed: d.img != null && d.img !== "" ? +d.img : null,
          status,
          mine: true,
          ownerId: S.user.id,
          verified: false,
          faq: [],
        };
        if (d.editId) {
          Object.assign(ev(d.editId), base);
          S.draft = null;
          go("dash", { id: d.editId });
          loading("Salvando", 1400);
          cheer(status === "Rascunho" ? "Rascunho salvo" : "Alterações salvas");
          return;
        }
        const id = uid();
        const event = Object.assign(
          {
            id,
            slug: slugify(d.name) + "-" + id.slice(0, 8),
            createdAt: todayStr(),
            createdBy: S.user.id,
            claimed: false,
            n: 0,
            views: 0,
            interest: 0,
            guests: [],
            team: [{ name: S.user.name, role: "Proprietário" }],
            expenses: [],
            budget: 0,
            waitlist: [],
            coupons: [],
          },
          base,
        );
        api.events.save(event);
        const created = [event];
        if (d.recurring) {
          const id2 = uid();
          const d2 = new Date(d.date + "T12:00");
          d2.setDate(d2.getDate() + 7);
          const next = Object.assign(JSON.parse(JSON.stringify(event)), {
            id: id2,
            slug: slugify(d.name + "-semana-seguinte") + "-" + id2.slice(0, 8),
            date: d2.toISOString().slice(0, 10),
            n: 0,
            guests: [],
          });
          api.events.save(next);
          created.push(next);
        }
        track("event_created");
        // A cota é um livro-caixa mensal: nunca diminui ao excluir; claim não entra neste registro.
        api.quota.add(S.user.id, created.length);
        notify(
          "Eventos",
          'Sua festa "' +
            d.name +
            '" foi ' +
            (status === "Rascunho" ? "salva como rascunho local" : "salva na prévia local; não foi publicada no servidor") +
            ".",
        );
        S.draft = null;
        go(status === "Rascunho" ? "organizer" : "event", { id });
        loading(status === "Rascunho" ? "Salvando rascunho local" : "Salvando evento local", 1400);
        cheer(status === "Rascunho" ? "Rascunho salvo neste aparelho." : "Evento disponível nesta prévia; não foi publicado.");
      }
      const A = {
        close: () => closeSheet(),
        shade: (arg, el, evnt) => {
          if (evnt.target.classList.contains("shade")) closeSheet();
        },
        back: () => back(),
        go: (r) => go(r),
        nav: (r) => {
          if (!S.logged) {
            if (r === "home") return go("visitor");
            if (r === "city") return go("city");
            return go(r === "create" ? "signup" : "auth");
          }
          if (r === "create") {
            go("createIntro");
            return;
          }
          go(r);
        },
        startCreate: () => {
          if (!S.draft || S.draft.editId) S.draft = blankDraft();
          S.draft.step = 1;
          go("create");
        },
        next: () => {
          readDraft();
          const d = S.draft;
          if (!d) return;
          d.step = d.step || 1;
          if (!draftStepValid(d)) {
            const msg = d.step === 1 ? "Dá um nome pra festa (mín. 3 letras)" : d.step === 2 ? "Confira data, horário e local" : d.step === 3 ? "Confira vagas e preço" : "Escolha pelo menos um estilo musical";
            return toast(msg);
          }
          if (d.step < 5) {
            d.step++;
            render("fwd");
            const sc = $(".screen");
            if (sc) sc.scrollTop = 0;
          } else {
            if(publishingParty)return;
            return publishDraft("Publicado");


          }
        },
        prev: () => {
          readDraft();
          const d = S.draft;
          if (d && d.step > 1) {
            d.step--;
            render("back");
            const sc = $(".screen");
            if (sc) sc.scrollTop = 0;
          } else back();
        },
        cancelDraft: () => {
          const editId = S.draft && S.draft.editId;
          S.draft = null;
          if (editId) return go("dash", { id: editId });
          S.hist = [];
          go("home");
        },
        pickCover: (i) => {
          if (!S.draft) return;
          readDraft();
          S.draft.img = +i || 5;
          S.draft.coverUrl = "";
          S.draft.usePhoto=false;
          render();
        },
        tour: () => tour(0),
        removePhoto:i=>{readDraft();const [p]=photos(S.draft).splice(+i,1);if(p)URL.revokeObjectURL(p.url);render("")},
        togglePhoto:()=>{readDraft();S.draft.usePhoto=!S.draft.usePhoto;render("")},
        openAdmin:async()=>{
          if(!canAdmin())return toast("Área exclusiva de administradores.");
          const id=S.user.id;
          try{
            const r=await sbNow().from("perfis").select("papel_interno").eq("id",id).single();
            if(r.error)throw r.error;
            if(!canAdmin()||S.user.id!==id)return;
            if(r.data?.papel_interno!=="admin"){S.user.role=null;closeSheet();return toast("Acesso restrito.")}
            go("admin");
          }catch{toast("Não foi possível confirmar seu acesso. Tente novamente.")}
        },
        menu: () =>
          sheet(
            "Menu",
            `<nav class="col" style="gap:0">${[
              ["home", "go:home", "Início · Tá rolando"],
              ...(canAdmin() ? [["users","openAdmin","MOVA Admin"]] : []),
              ["compass", "go:explore", "Explorar festas"],
              ["users", "go:social", "Social · Momentos"],
              ["spark", "nav:create", "Criar evento"],
              ["users", "go:organizer", "Central da Festa"],

              ["mark", "go:saved", "Salvos"],
              ["play", "tour", "Como funciona"],
            ]
              .map(
                (m) =>
                  `<button class="menurow" data-a="${m[1]}">${I(m[0] === "spark" ? "plus" : m[0])}<span class="grow"><b>${m[2]}</b></span></button>`,
              )
              .join("")}</nav>`,
          ),
        login: () => {
          if (!val("loginId")) return toast("Informe e-mail ou telefone");
          S.logged = true;
          S.route = "home";
          render();
          loading("Entrando", 900);
          cheer("Bem-vindo de volta, " + S.user.name.split(" ")[0] + "!");
        },
        socialLogin: (p) => {
          // [SUPABASE] AUTH: OAuth (Apple/Google) via supabase.auth.signInWithOAuth; hoje só orienta.
          sheet(
            "Entrar com " + p,
            `<p class="mute">O login com ${esc(p)} entra quando o Supabase Auth estiver conectado. Nesta prévia, use e-mail e senha.</p><button class="btn hot" data-a="close">Entendi</button>`,
          );
        },
        doBizSignup: () => {
          const name = val("bzName");
          if (name.length < 2) return toast("Informe o nome da organização");
          if (val("bzCnpj") && !validCNPJ(val("bzCnpj"))) return toast("CNPJ inválido — confere os dígitos");
          if (val("bzEmail") && !validEmail(val("bzEmail"))) return toast("E-mail comercial inválido");
          api.orgs.create({
            id: uid(),
            name,
            fantasia: val("bzFant") || name,
            cnpj: val("bzCnpj"),
            cat: document.getElementById("bzCat").value,
            email: val("bzEmail"),
            phone: val("bzPhone"),
            addr: val("bzAddr"),
            plan: "Starter",
            verified: false,
            members: [{ name: "Você", role: "Proprietário", perms: PERMS }],
          });
          save();
          toast("Organização criada: " + name + " ");
          go("orgs");
        },
        terms: () => go("terms"),
        privacy: () => go("privacy"),
        homeCat: (c) => {
          S.homeCat = c;
          render();
        },
        pickCity: () =>
          sheet(
            "Sua cidade",
            CITIES.map(
              (c) =>
                `<button class="menurow" data-a="setCity:${c}"><span class="grow"><b>${c}</b></span>${S.user.city === c ? '<span class="tag">Atual</span>' : ""}</button>`,
            ).join("") +
              `<button class="btn ghost" data-a="locate"> Usar minha localização</button>`,
          ),
        setCity: (c) => {
          S.user.city = c;
          S.explore.city = c;
          closeSheet();
          render();
          loading("Buscando festas em " + c);
        },
        openEvent: (id) => go("event", { id }),
        toggleSave: (id) => {
          const on = api.saved.toggle(id);
          render();
          if (on) cheer("Guardado pra não perder");
          else toast("Removido dos salvos");
        },
        toggleInterest: (id) => {
          const on = api.interest.toggle(id);
          render();
          if (on) cheer("Boa! Tá no seu radar.");
          else toast("Interesse removido");
        },
        // [SUPABASE] DB: seguir organizador = insert/delete follows (seguidor_id, organizacao_id) via api.follows.toggleOrg. Hoje: cache local.
        followOrg: (o) => {
          const on = api.follows.toggleOrg(o);
          toast(on ? "Seguindo " + o : "Deixou de seguir " + o);
          render();
        },
        followPerson: (u) => {
          const on = api.follows.togglePerson(u);
          toast(on ? "Seguindo @" + u : "Deixou de seguir @" + u);
          render();
        },
        safety: (id) => {
          const e = ev(id);
          sheet(
            "Central de segurança",
            `<p class="mute">Orientações para ${esc(e.name)}.</p>
  ${[
    ["pin", "Confira o local", "Confirme endereço, entrada e transporte antes de sair."],
    ["users", "Combine com a galera", "Compartilhe sua localização com alguém de confiança."],
    ["shield", "Precisa de ajuda?", "Procure a equipe do evento ou registre um relato abaixo."],
  ]
    .map(
      ([em, t, d]) =>
        `<div class="row">${IC(em)}<span><b>${t}</b><br><span class="small mute">${d}</span></span></div>`,
    )
    .join("")}
  <label class="fl">Relatar incidente<textarea id="incidentTxt" placeholder="Descreva o ocorrido"></textarea></label>
  <button class="btn ghost" data-a="reportIncident:${id}">Gerar protocolo local</button>`,
          );
        },
        reportIncident: (id) => {
          if (val("incidentTxt").length < 5) return toast("Descreva um pouco melhor o ocorrido.");
          closeSheet();
          toast("Relato registrado localmente. Procure a equipe do evento se precisar de ajuda imediata.");
        },
        // [SUPABASE] DB: denúncia de evento = insert denuncias + fila de moderação no Admin. Hoje: toast local.
        reportEvent: (id) =>
          sheet(
            "Denunciar evento",
            `<label class="fl">Motivo<select id="repReason"><option>Informação enganosa</option><option>Evento inexistente</option><option>Conteúdo impróprio</option><option>Outro</option></select></label><button class="btn danger" data-a="doReportEvent:${id}">Enviar denúncia</button>`,
          ),
        storyReplyBtn: () => {
          closeSheet();
          toast("Respostas a stories entram quando a mensageria do servidor for conectada.");
        },
        newStoryFor: (id) => {
          S.params.storyEv = id;
          A.newStory();
        },
        /* explorar */
        doSearch: () => {
          S.explore.q = val("exQ");
          render();
        },
        exView: (v) => {
          S.explore.view = v;
          render();
        },
        exCat: (c) => {
          S.explore.cat = c;
          render();
        },
        clearExplore: () => {
          S.explore = {
            q: "",
            city: "Todas",
            cat: "Todas",
            when: "Tudo",
            price: "Todos",
            max: 300,
            age: "Todas",
            avail: "Todos",
            sort: "Popularidade",
            view: "cards",
            dist: 0,
          };
          render();
        },
        exploreFilters: () => {
          const x = S.explore;
          sheet(
            "Filtros",
            `
  <label class="fl">Cidade<select id="fCity">${["Todas", ...CITIES].map((c) => `<option ${x.city === c ? "selected" : ""}>${c}</option>`).join("")}</select></label>
  <label class="fl">Quando<select id="fWhen">${["Tudo", "Hoje", "Esta semana", "Este mês"].map((c) => `<option ${x.when === c ? "selected" : ""}>${c}</option>`).join("")}</select></label>
  <label class="fl">Preço<select id="fPrice">${PRICE_RANGES.map((c) => `<option ${(x.price === c || (c === "Qualquer preço" && (x.price === "Todos" || !x.price))) ? "selected" : ""}>${c}</option>`).join("")}</select></label>
  <div class="grid2"><label class="fl">Classificação etária<select id="fAge">${["Todas", "Livre", "14+", "16+", "18+"].map((c) => `<option ${x.age === c ? "selected" : ""}>${c}</option>`).join("")}</select></label>
  <label class="fl">Disponibilidade<select id="fAvail">${["Todos", "Com vagas", "Esgotando"].map((c) => `<option ${x.avail === c ? "selected" : ""}>${c}</option>`).join("")}</select></label></div>
  <label class="fl">Distância<select id="fDist"><option value="0" ${x.dist === 0 ? "selected" : ""}>Qualquer distância</option><option value="2" ${x.dist === 2 ? "selected" : ""}>Até 2 km</option><option value="5" ${x.dist === 5 ? "selected" : ""}>Até 5 km</option><option value="10" ${x.dist === 10 ? "selected" : ""}>Até 10 km</option><option value="999" ${x.dist === 999 ? "selected" : ""}>10 km ou mais</option></select></label>
  <label class="fl">Ordenar por<select id="fSort">${["Popularidade", "Data", "Menor preço", "Distância"].map((c) => `<option ${x.sort === c ? "selected" : ""}>${c}</option>`).join("")}</select></label>
  <button class="btn hot" data-a="applyFilters">Aplicar filtros</button>
  <button class="btn ghost" data-a="clearExploreSheet">Limpar tudo</button>`,
          );
        },
        applyFilters: () => {
          const x = S.explore;
          x.city = document.getElementById("fCity").value;
          x.when = document.getElementById("fWhen").value;
          x.price = document.getElementById("fPrice").value;
          x.max = 10000;
          x.age = document.getElementById("fAge").value;
          x.avail = document.getElementById("fAvail").value;
          x.dist = +document.getElementById("fDist").value;
          x.sort = document.getElementById("fSort").value;
          closeSheet();
          render();
        },
        clearExploreSheet: () => {
          A.clearExplore();
          closeSheet();
          render();
        },
        /* social */
        socialTab: (t) => {
          S.socialTab = t;
          render();
        },
        openPost: (id) => go("post", { id }),
        likePost: (id) => {
          api.posts.toggleLike(id);
          render();
        },
        savePost: (id) => {
          const on = api.posts.toggleSave(id);
          toast(on ? "Publicação salva" : "Removida dos salvos");
          render();
        },
        sharePost: (id) =>
          sheet(
            "Compartilhar na MOVA",
            api
              .people
              .list()
              .slice(0, 5)
              .map(
                (p) =>
                  `<button class="menurow" data-a="sharePostTo:${esc(p.name)}">${av(p.name, "sm")}<span class="grow"><b>${esc(p.name)}</b><br><span class="small mute">@${esc(p.user)}</span></span>${I("send")}</button>`,
              )
              .join("") || '<p class="small mute">Nenhum perfil público carregado ainda.</p>',
          ),
        sharePostTo: (name) => {
          closeSheet();
          toast("Publicação compartilhada com " + name);
        },
        postMenu: (id) =>
          sheet(
            "Publicação",
            `<button class="menurow" data-a="savePost:${id}"><span class="grow"><b>Salvar publicação</b></span></button>
  <button class="menurow" data-a="sharePost:${id}"><span class="grow"><b>Compartilhar na MOVA</b></span></button>
  <button class="menurow" data-a="reportPost:${id}"><span class="grow bad-t"><b>Denunciar conteúdo</b></span></button>`,
          ),
        reportPost: (id) => {
          const report = api.reports.create({
            kind: "Publicação",
            target: "Post " + id,
            reason: "Denúncia do usuário",
          });
          save();
          sheet(
            "Denúncia registrada",
            `<p class="mute">Protocolo <b>${esc(report.id)}</b>.</p><p class="small mute">A denúncia entrou na fila local do Admin. O envio real à equipe de moderação entra com o backend; até lá nada sai deste aparelho.</p><button class="btn hot" data-a="close">Entendi</button>`,
          );
        },
        comment: (id) => {
          const txt = val("commentTxt");
          if (!txt) return toast("Escreva algo primeiro");
          if (!api.posts.addComment(id, { who: S.user.name, txt })) return toast("Publicação não encontrada");
          render();
          toast("Comentário publicado");
        },
        newPost: () =>
          sheet(
            "Nova publicação",
            `
  <div class="chips">${["party", "spark", "sun", "music", "star", "camera", "video"].map((em) => `<button class="chip" data-a="postEm:${em}" aria-label="Símbolo ${em}">${I(em)}</button>`).join("")}</div>
  <label class="fl">Legenda<textarea id="postCap" placeholder="Conta como foi…"></textarea></label>
  <label class="fl">Vincular a um evento (opcional)<select id="postEv"><option value="">Sem vínculo</option>${api.events
    .listPublic()
    .map((e) => `<option value="${e.id}">${esc(e.name)}</option>`)
    .join("")}</select></label>
  <label class="fl">Marcar organizador (opcional)<select id="postOrg"><option value="">Ninguém</option>${[...new Set(api.events.listPublic().map((e) => e.org))]
    .map((o) => `<option>${esc(o)}</option>`)
    .join("")}</select></label>
  <p class="small mute">Foto ou vídeo entram quando o Storage estiver conectado. Por enquanto a publicação usa um símbolo do app.</p>`,
          ),
        postEm: (em) => {
          const cap = val("postCap") || "Noite boa demais!";
          const evEl = document.getElementById("postEv");
          const evId = evEl ? evEl.value : "";
          api.posts.create({
            id: uid(),
            who: S.user.name,
            user: S.user.user,
            em,
            grad: Math.floor(Math.random() * 8),
            cap,
            ev: evId ? +evId : null,
            likes: 0,
            comments: [],
            ago: "agora",
            video: em === "video",
          });
          closeSheet();
          go("social");
          loading("Publicando momento", 1200);
          cheer("Publicação no ar");
        },
        /* perfil */
        profileTab: (t) => {
          S.profileTab = t;
          render();
        },
        editProfile: () => go("settings"),
        shareProfile: () => {
          // [BACKEND] perfil público por @usuario exige rota servida pelo servidor (/u/<usuario>).
          sheet(
            "Perfil público",
            `<p class="mute">O link público do perfil entra quando o servidor de perfis for conectado. Nenhum link foi copiado.</p><button class="btn hot" data-a="close">Entendi</button>`,
          );
        },
        /* ingressos e checkout */
        ticketTab: (t) => {
          S.ticketTab = t;
          render();
        },
        showTicket: (id) => {
          if (!busy) loading("Abrindo ingresso");
          const t = api.tickets.find(id);
          if (!t) return toast("Ingresso não encontrado");
          const e = ev(t.ev) || { name: t.evName || "Evento", date: t.evDate || t.date, time: t.evTime || "", place: t.evPlace || "" };
          sheet(
            "Seu ingresso",
            `<div class="ticket col" style="align-items:center;text-align:center">
  <b class="h3">${esc(e.name)}</b><p class="small mute">${fmtDate(e.date)} · ${e.time} · ${esc(e.place)}</p>
  <div class="qrbox">${qrSVG(t.code, 190)}</div>
  <p><b>${esc(t.code)}</b> · ${esc(t.lot)}<br><span class="small mute">Titular: ${esc(t.holder)} · ${esc(t.status)}</span></p>
  <span class="tag grey">${sbOn() ? "Ingresso MOVA" : "Ingresso local · prévia"}</span></div>
  <div class="grid2"><button class="btn ghost" data-a="wallet:Apple Wallet">Apple Wallet</button><button class="btn ghost" data-a="wallet:Google Wallet">Google Wallet</button></div>`,
          );
        },
        ticketMenu: (id) => {
          const t = api.tickets.find(id);
          if (!t) return toast("Ingresso não encontrado");
          sheet(
            "Opções do ingresso",
            `
  <button class="menurow" data-a="showTicket:${id}"><span class="grow"><b>Exibir QR Code</b></span></button>
  <button class="menurow" data-a="receipt:${id}"><span class="grow"><b>Comprovante de compra</b></span></button>
  <button class="menurow" data-a="transferTicket:${id}"><span class="grow"><b>Transferir ingresso</b></span></button>
  <button class="menurow" data-a="wallet:Apple Wallet"><span class="grow"><b>Adicionar à Apple Wallet</b></span></button>
  <button class="menurow" data-a="wallet:Google Wallet"><span class="grow"><b>Adicionar à Google Wallet</b></span></button>
  ${t.status === "Válido" ? `<button class="menurow" data-a="cancelTicketAsk:${id}"><span class="grow bad-t"><b>Cancelar / solicitar reembolso</b></span></button>` : ""}`,
          );
        },
        receipt: (id) => {
          const t = api.tickets.find(id);
          if (!t) return toast("Ingresso não encontrado");
          const e = ev(t.ev) || { name: t.evName || "Evento" };
          sheet(
            "Comprovante",
            `<p class="row between"><span>Evento</span><b>${esc(e.name)}</b></p>
  <p class="row between"><span>Categoria</span><b>${esc(t.lot)}</b></p>
  <p class="row between"><span>Titular</span><b>${esc(t.holder)}</b></p>
  <p class="row between"><span>Ingresso</span><b>${brl(t.price)}</b></p>
  <p class="row between"><span>Taxa MOVA</span><b>${brl(t.fee)}</b></p>
  <p class="row between"><span>Data da compra</span><b>${fmtDate(t.date)}</b></p>
  <p class="row between"><span>Código</span><b>${esc(t.code)}</b></p>
  <p class="small mute">${sbOn() ? "Ingresso gratuito emitido pelo servidor MOVA. Nenhum pagamento foi processado." : "Comprovante local de prévia. Nenhum pagamento foi processado."}</p>`,
          );
        },
        /* notificações */
        notifCat: (c) => {
          S.params.cat = c;
          render();
        },
        // [SUPABASE] DB: ler todas = update notificacoes set lida=true where usuario_id=auth.uid(). Hoje: flag local.
        readAllNotifs: () => {
          api.notifications.markAllRead();
          render();
        },
        pref: (key) => {
          S.prefs[key] = !S.prefs[key];
          toast("Preferência atualizada");
          render();
        },
        /* criar / organizador */
        newEvent: () => go("createIntro"),
        dNext: (s) => {
          readDraft();
          const d = S.draft,
            to = +s;
          if (to > d.step) {
            // avançar valida o passo atual; voltar é livre
            if (d.step === 1 && (!d.name || d.name.trim().length < 3))
              return toast("Dá um nome pra festa (mín. 3 letras)");
            if (d.step === 2) {
              if (!d.date || daysLeft(d.date) < 0) return toast("Escolha uma data de hoje pra frente");
              if (!d.online && (!d.place || d.place.trim().length < 2))
                return toast("Informe o local ou bairro");
              if (!(d.cap >= 1 && d.cap <= 100000)) return toast("Capacidade entre 1 e 100.000 pessoas");
              if (isMinor() && (parseInt(d.age) || 0) >= 18)
                return toast("Conta menor de 18 não organiza festa 18+");
            }
            if (
              d.step === 3 &&
              d.contact &&
              !validContact(d.contact) &&
              d.contact.replace(/\D/g, "").length < 10
            )
              return toast("Contato inválido: e-mail ou WhatsApp");
            if (d.step === 4) {
              if (d.lots.some((l) => !l.name || l.name.trim().length < 2)) return toast("Nomeie cada lote");
              if (d.lots.some((l) => !(l.price >= 0))) return toast("Preço não pode ser negativo");
              if (d.lots.some((l) => !(l.stock >= 1))) return toast("Estoque de cada lote: pelo menos 1");
              if (d.lots.some((l) => !(l.limit >= 1))) return toast("Limite por comprador: pelo menos 1");
              const stock = d.lots.reduce((a, l) => a + (+l.stock || 0), 0);
              if (stock > d.cap)
                return toast("Estoque dos lotes (" + stock + ") maior que a capacidade (" + d.cap + ")");
            }
          }
          S.draft.step = to;
          render();
        },
        dEm: (em) => {
          readDraft();
          S.draft.em = em;
          render();
        },
        dStyle: (s) => {
          readDraft();
          toggleIn(S.draft.styles, s);
          render();
        },
        dPerk: (s) => {
          readDraft();
          toggleIn(S.draft.perks, s);
          S.draft.parking = S.draft.perks.includes("Estacionamento");
          render();
        },
        dOnline: (v) => {
          readDraft();
          S.draft.online = v === "1";
          render();
        },
        dType: (t) => {
          readDraft();
          S.draft.type = t;
          render();
        },
        dVis: (t) => {
          readDraft();
          S.draft.visibility = t;
          render();
        },
        dAddLot: () => {
          readDraft();
          S.draft.lots.push({
            id: uid(),
            name: "Novo lote",
            price: 50,
            stock: 100,
            sold: 0,
            limit: 4,
            from: todayStr(),
            to: S.draft.date,
          });
          render();
        },
        dDelLot: (i) => {
          readDraft();
          S.draft.lots.splice(+i, 1);
          render();
        },
        dTemplate: () =>
          sheet(
            "Modelos de evento",
            [
              ["party", "Aniversário", "Privado, RSVP, lista de convidados"],
              ["users", "Festa universitária", "Público, lote promocional, cupom"],
              ["party", "Festival", "Vários lotes, VIP, equipe completa"],
            ]
              .map(
                ([em, t, d]) =>
                  `<button class="menurow" data-a="useTemplate:${t}">${IC(em)}<span class="grow"><b>${t}</b><br><span class="small mute">${d}</span></span></button>`,
              )
              .join(""),
          ),
        useTemplate: (t) => {
          const d = S.draft || (S.draft = blankDraft());
          if (t === "Aniversário") {
            Object.assign(d, {
              name: "Aniversário",
              type: "RSVP",
              visibility: "Privado",
              em: "party",
              cap: 60,
            });
          }
          if (t === "Festa universitária") {
            Object.assign(d, {
              name: "Festa Universitária",
              type: "Pago",
              visibility: "Público",
              em: "users",
              cat: "Universitário",
            });
          }
          if (t === "Festival") {
            Object.assign(d, {
              name: "Festival",
              type: "Pago",
              visibility: "Público",
              em: "party",
              cat: "Festivais",
              cap: 2000,
            });
          }
          closeSheet();
          toast("Modelo aplicado: " + t);
          go("create");
        },
        dPublish: () => publishDraft("Publicado"),
        dDraft: () => publishDraft("Rascunho"),
        editEvent: (id) => {
          const e = ev(id);
          if (!e) return toast("Evento não encontrado");
          const d = Object.assign(blankDraft(), JSON.parse(JSON.stringify(e)), { step: 1, editId: e.id });
          if (!Array.isArray(d.lots) || !d.lots.length) d.lots = blankDraft().lots;
          d.img = e.coverSeed != null ? +e.coverSeed : coverSeedOf(e);
          d.coverUrl = e.coverUrl || "";
          if (d.price == null && d.lots[0]) d.price = +d.lots[0].price || 0;
          S.draft = d;
          go("create");
        },
        openDash: (id) => {
          S.dashTab = "geral";
          go("dash", { id });
        },
        dashTab: (t) => {
          S.dashTab = t;
          render();
          if (t === "checkin") loading("Preparando leitor");
        },
        dashTabLabel: (l) => {
          const t = DASH_TABS.find((x) => x[1] === l);
          if (t) S.dashTab = t[0];
          render();
        },
        // [SUPABASE] DB: arquivar/cancelar/excluir = update festas.status com RLS do organizador + auditoria. Hoje: flag local.
        archiveEvent: (id) =>
          confirmBox(
            "Arquivar evento",
            "A festa sai da descoberta, mas os dados ficam guardados na Central. Dá pra republicar editando depois.",
            "doArchiveEvent:" + id,
            "Arquivar",
          ),
        doArchiveEvent: (id) => {
          api.events.setStatus(id, "Arquivado");
          closeSheet();
          toast("Evento arquivado");
          go("organizer");
        },
        cancelEventAsk: (id) =>
          confirmBox(
            "Cancelar evento",
            "Compradores serão avisados e reembolsados conforme a política do evento.",
            "cancelEvent:" + id,
            "Cancelar evento",
          ),
        cancelEvent: (id) => {
          api.events.setStatus(id, "Cancelado");
          notify("Eventos", "Evento cancelado: " + ev(id).name);
          closeSheet();
          toast("Evento cancelado");
          go("organizer");
        },
        deleteEventAsk: (id) => {
          const e = ev(id);
          if (!e || !(e.mine || S.user.role === "admin")) return toast("Sem permissão para excluir este evento.");
          return confirmBox("Excluir evento", "Essa ação não pode ser desfeita.", "deleteEvent:" + id, "Excluir");
        },
        deleteEvent: (id) => {
          api.events.remove(id);
          closeSheet();
          toast("Evento excluído");
          go("organizer");
        },
        addGuest: (id) => {
          const e = ev(id),
            n = val("guestName");
          if (!n) return toast("Informe o nome");
          if (api.guests.list(e).some((g) => norm(g.name) === norm(n))) return toast(n + " já está na lista");
          api.guests.add(e, {
            name: n,
            rsvp: "Aguardando",
            plus: 0,
            vip: false,
            inside: false,
            lot: e.lots[0].name,
          });
          render();
          cheer("Convidado na lista");
        },
        inviteMova: (id) =>
          sheet(
            "Convidar usuários MOVA",
            api
              .people
              .list()
              .slice(0, 6)
              .map(
                (p) =>
                  `<button class="menurow" data-a="invitePerson:${id}|${esc(p.name)}">${av(p.name, "sm")}<span class="grow"><b>${esc(p.name)}</b><br><span class="small mute">@${esc(p.user)}</span></span>${I("send")}</button>`,
              )
              .join("") || '<p class="small mute">Nenhum perfil público carregado ainda.</p>',
          ),
        invitePerson: (arg) => {
          const [id, name] = arg.split("|");
          const e = ev(id);
          if (api.guests.list(e).some((g) => norm(g.name) === norm(name))) {
            closeSheet();
            return toast(name + " já está na lista");
          }
          api.guests.add(e, {
            name,
            rsvp: "Aguardando",
            plus: 0,
            vip: false,
            inside: false,
            lot: e.lots[0].name,
          });
          closeSheet();
          toast("Convite registrado para " + name + " neste aparelho");
          render();
        },
        guestMenu: (arg) => {
          const [id, i] = arg.split("|");
          const g = api.guests.at(ev(id), i);
          if (!g) return;
          sheet(
            g.name,
            `<p class="small mute">RSVP atual: ${esc(g.rsvp)} · +${g.plus} acompanhante(s)${g.vip ? " · VIP" : ""}</p>
  ${["Confirmado", "Talvez", "Aguardando", "Recusado"].map((s) => `<button class="menurow" data-a="guestRsvp:${id}|${i}|${s}"><span class="grow"><b>Marcar como ${s}</b></span></button>`).join("")}
  <button class="menurow" data-a="guestVip:${id}|${i}"><span class="grow"><b>${g.vip ? "Remover da lista VIP" : "Adicionar à lista VIP"}</b></span></button>
  <button class="menurow" data-a="guestPlus:${id}|${i}"><span class="grow"><b>Adicionar acompanhante</b></span></button>
  <button class="menurow" data-a="guestRemove:${id}|${i}"><span class="grow bad-t"><b>Remover da lista</b></span></button>`,
          );
        },
        guestRsvp: (arg) => {
          const [id, i, s] = arg.split("|");
          api.guests.setRsvp(ev(id), i, s);
          closeSheet();
          render();
        },
        guestVip: (arg) => {
          const [id, i] = arg.split("|");
          api.guests.toggleVip(ev(id), i);
          closeSheet();
          render();
        },
        guestPlus: (arg) => {
          const [id, i] = arg.split("|");
          api.guests.addPlus(ev(id), i);
          closeSheet();
          render();
        },
        guestRemove: (arg) => {
          const [id, i] = arg.split("|");
          api.guests.removeAt(ev(id), i);
          closeSheet();
          toast("Convidado removido");
          render();
        },
        reuseGuests: () => toast("Reaproveitar a lista de convidados entra com o servidor."),
        createCoupon: (id) => {
          const code = val("newCoupon")
            .toUpperCase()
            .replace(/[^A-Z0-9]/g, "");
          const off = +val("newCouponOff");
          if (code.length < 4) return toast("Use pelo menos 4 caracteres");
          if (!(off > 0 && off <= 80)) return toast("Desconto entre 1% e 80%");
          api.events.addCoupon(ev(id), { code, off, kind: "%", uses: 0, limit: 100, until: ev(id).date });
          toast("Cupom " + code + " criado ");
          render();
        },
        delCoupon: (arg) => {
          const [id, code] = arg.split("|");
          api.events.removeCoupon(ev(id), code);
          render();
        },
        simWaitlist: () => toast("Fila de espera automática entra com o servidor."),
        // [SUPABASE] RPC+PUSH: oferecer vaga reserva por prazo e avisa o próximo da fila; expiração automática no banco. Hoje: status local.
        offerWaitlist: (arg) => {
          const [id, i] = arg.split("|");
          const w = ev(id).waitlist[+i];
          if (!w) return;
          w.status = "Vaga oferecida · registro local";
          toast("Vaga oferecida a " + w.name + " · registro local");
          render();
          setTimeout(() => {
            if (w.status.includes("oferecida")) {
              w.status = "Registro local expirado";
              save();
              if (S.route === "dash") render();
            }
          }, 8000);
        },
        scanNext: (id) => {
          const e = ev(id);
          const list = api.guests.list(e);
          const g = list.find((x) => !x.inside); // ordem da lista exibida, sem pular ninguém
          if (!g) return toast("Todo mundo já entrou");
          if (g.rsvp === "Recusado") return toast(g.name + " recusou o convite — entrada negada");
          api.guests.checkIn(e, list.indexOf(g));
          const next = api.guests.list(e).find((x) => !x.inside);
          render();
          cheer(esc(g.name) + " entrou." + (next ? " Próximo da fila: " + esc(next.name) + "." : " Fila zerada."));
        },
        scanInvalid: (id) =>
          sheet(
            "Ingresso inválido",
            `<div style="text-align:center;color:#fff"><span class="empty-ic" style="margin:0 auto">${I("ban")}</span></div><p class="mute" style="text-align:center">Este QR não pertence a este evento (ou já foi utilizado). Entrada negada e ocorrência registrada.</p><button class="btn ghost" data-a="close">Entendi</button>`,
          ),
        manualCheckin: (arg) => {
          const [id, i] = arg.split("|");
          const g = api.guests.checkIn(ev(id), +i);
          if (!g) return;
          render();
          cheer(esc(g.name) + " entrou. Check-in registrado neste aparelho.");
        },
        checkSearchBtn: (id) => {
          const q = val("checkSearch").toLowerCase();
          const e = ev(id);
          const found = api.guests
            .list(e)
            .map((g, i) => ({ g, i }))
            .filter((x) => x.g.name.toLowerCase().includes(q));
          const box = document.getElementById("checkList");
          if (box)
            box.innerHTML = found.length
              ? found
                  .map(
                    ({ g, i }) =>
                      `<div class="menurow">${av(g.name, "sm")}<span class="grow"><b>${esc(g.name)}</b><br><span class="small mute">${g.inside ? "Já entrou" : "Aguardando entrada"}</span></span>${g.inside ? '<span class="tag grey">Utilizado</span>' : `<button class="chip" data-a="manualCheckin:${id}|${i}">Check-in manual</button>`}</div>`,
                  )
                  .join("")
              : '<p class="mute" style="padding:14px">Ninguém com esse nome por aqui.</p>';
        },
        // Despesas e orçamento são registros locais de prévia, sem movimentação financeira.
        setBudget: (id) => {
          api.expenses.setBudget(ev(id), val("budgetVal"));
          render();
          cheer("Orçamento atualizado");
        },
        addExpense: (id) => {
          const cat = val("expCat"),
            v = +val("expVal"),
            desc = val("expDesc");
          if (!cat || !v) return toast("Informe categoria e valor");
          api.expenses.add(ev(id), { cat, desc: desc || cat, val: v });
          render();
          cheer("Anotado no caderninho. Olho no orçamento!");
        },
        delExpense: (arg) => {
          const [id, i] = arg.split("|");
          api.expenses.removeAt(ev(id), i);
          render();
        },
        addTeam: (id) => {
          const n = val("teamName");
          if (!n) return toast("Informe o nome");
          if (ev(id).team.some((m) => norm(m.name) === norm(n))) return toast(n + " já está na equipe");
          const role = document.getElementById("teamRole").value;
          ev(id).team.push({ name: n, role });
          render();
          cheer("Reforço na equipe!");
        },
        teamMenu: (arg) => {
          const [id, i] = arg.split("|");
          const m = ev(id).team[+i];
          sheet(
            m.name,
            `<p class="small mute">Papel atual: ${esc(m.role)}</p>
  ${ROLES.slice(1)
    .map(
      (r) =>
        `<button class="menurow" data-a="teamRole:${id}|${i}|${r}"><span class="grow"><b>Tornar ${r}</b></span></button>`,
    )
    .join("")}
  <button class="menurow" data-a="teamRemove:${id}|${i}"><span class="grow bad-t"><b>Remover da equipe</b></span></button>`,
          );
        },
        teamRole: (arg) => {
          const [id, i, r] = arg.split("|");
          ev(id).team[+i].role = r;
          closeSheet();
          render();
        },
        teamRemove: (arg) => {
          const [id, i] = arg.split("|");
          ev(id).team.splice(+i, 1);
          closeSheet();
          render();
        },
        postReport: (id) => {
          const e = ev(id);
          const rev = e.lots.reduce((a, l) => a + l.sold * l.price, 0);
          sheet(
            "Relatório pós-festa",
            `<p class="row between"><span>Presença</span><b>${api.guests.list(e).filter((g) => g.inside).length} check-ins</b></p>
  <p class="row between"><span>Confirmados</span><b>${e.n}</b></p>
  <p class="row between"><span>Receita bruta</span><b>${brl(rev)}</b></p>
  <p class="row between"><span>Despesas</span><b>${brl(api.expenses.total(e))}</b></p>
  <p class="small mute">Valores locais de prévia, sem movimentação financeira.</p>`,
          );
        },
        editOrg: (id) => {
          const o = S.orgs.find((x) => x.id === id);
          sheet(
            "Editar organização",
            `<label class="fl">Nome<input type="text" id="orgName" value="${esc(o.name)}"></label>
  <label class="fl">E-mail comercial<input type="email" id="orgEmail" value="${esc(o.email)}"></label>
  <label class="fl">Endereço<input type="text" id="orgAddr" value="${esc(o.addr)}"></label>
  <button class="btn ghost" data-a="uploadOrgLogo:${id}">Enviar logo da organização</button>
  <button class="btn hot" data-a="saveOrg:${id}">Salvar</button>`,
          );
        },
        saveOrg: (id) => {
          const o = S.orgs.find((x) => x.id === id);
          if (!o) return toast("Organização não encontrada");
          api.orgs.update(id, {
            name: val("orgName") || o.name,
            email: val("orgEmail"),
            addr: val("orgAddr"),
          });
          save();
          closeSheet();
          toast("Organização atualizada");
          render();
        },
        /* configurações / planos */
        setTab: (t) => {
          S.setTab = t;
          render();
        },
        saveSettings: () => {
          const name = val("setName"),
            user = val("setUser").replace("@", ""),
            email = val("setEmail"),
            phone = val("setPhone");
          if (name.length < 2) return toast("Nome muito curto");
          if (!/^[a-z0-9._]{3,30}$/i.test(user)) return toast("Usuário: 3–30 letras, números, ponto ou _");
          if (api.people.list().some((p) => norm(p.user) === norm(user))) return toast("@" + user + " já está em uso");
          if (!validEmail(email)) return toast("E-mail inválido — nada foi salvo");
          if (phone && !validPhone(phone)) return toast("Telefone inválido — nada foi salvo");
          const birth = val("setBirth");
          if (birth && ageOf(birth) < 13) return toast("A MOVA é para maiores de 13 anos — nada foi salvo");
          api.profile.update({
            name,
            user,
            email,
            phone,
            birth,
            city: document.getElementById("setCity").value,
            bio: val("setBio"),
          });
          save();
          toast("Dados salvos");
          render();
        },
        changePw: () => {
          if (val("newPw").length < 4) return toast("Senha muito curta");
          // [SUPABASE] AUTH: supabase.auth.updateUser({ password }); hoje nada é alterado.
          toast("Alteração de senha entra quando o Supabase Auth for conectado. Nada foi alterado.");
        },
        killSession: (i) => {
          S.sessions.splice(+i, 1);
          toast("Sessão encerrada");
          render();
        },
        logoutAsk: () =>
          confirmBox(
            "Sair da conta",
            "Você volta pra tela de login. Os dados locais deste aparelho continuam guardados.",
            "logout",
            "Sair",
          ),
        // [SUPABASE] AUTH: supabase.auth.signOut() encerra a sessão; hoje limpa só a sessão de prévia.
        logout: () => {
          api.auth.signOut();
          S.logged = false;
          S.route = "splash";
          S.hist = [];
          closeSheet();
          render();
          loading();
        },
        resetLocal: () =>
          confirmBox(
            "Limpar dados locais",
            "Rascunhos e preferências guardados neste aparelho serão removidos.",
            "doReset",
            "Limpar",
          ),
        doReset: () => {
          localStorage.removeItem("movaBetaStateV4");
          S = emptyState();
          closeSheet();
          S.route = "splash";
          render();
          toast("Dados locais removidos.");
        },
      };
      document.addEventListener("click", (e) => {
        const el = e.target.closest("[data-a]");
        if (!el || el.disabled) return;
        const raw = el.dataset.a;
        const idx = raw.indexOf(":");
        const name = idx < 0 ? raw : raw.slice(0, idx);
        if(["adminTabLabel","loadAdminMetrics","admReport","supportReply","supportSend","supportResolve","conciergeCreate","conciergeSend","copyClaim","openClaimLink","exportWaitlist"].includes(name) && !canAdmin())return toast("Área exclusiva de administradores.");
        const arg = idx < 0 ? "" : raw.slice(idx + 1);
        // Visitante vê festa/agenda; agir pede conta e volta pro mesmo lugar.
        const NEED_LOGIN = [
          "toggleSave",
          "toggleInterest",
          "toggleGoing",
          "startCheckout",
          "followOrg",
          "followPerson",
          "newStory",
          "postStory",
          "postStoryPhoto",
          "joinWaitlist",
          "reportEvent",
          "openDash",
          "startCreate",
        ];
        const NEED_ROUTE = [
          "profile",
          "tickets",
          "saved",
          "organizer",
          "business",
          "social",
          "notifications",
          "settings",
          "plans",
          "createIntro",
          "dash",
          "checkout",
          "orgs",
          "admin",
        ];
        if (
          !S.logged &&
          (NEED_LOGIN.includes(name) ||
            (name === "go" && NEED_ROUTE.includes(arg)) ||
            (name === "nav" && arg === "create"))
        ) {
          S.pendingHash =
            S.route === "event" && ev(S.params.id) ? "#/festa/" + eventSlug(ev(S.params.id)) : location.hash;
          S.route = "auth";
          render();
          toast("Entre pra continuar — a gente te leva direto pra festa");
          return;
        }
        // Trava anti-duplo-clique nas ações que emitem/movem algo.
        const CRITICAL = [
          "ckConfirm",
          "toggleGoing",
          "dPublish",
          "dDraft",
          "doClaim",
          "withdraw",
          "doTransfer",
          "scanNext",
          "manualCheckin",
          "joinWaitlist",
          "conciergeCreate",
          "doSignup",
          "login",
          "socialLogin",
          "choosePlan",
          "boxSell",
          "doCourtesy",
        ];
        if (CRITICAL.includes(name)) {
          if (el.dataset.busy) return;
          el.dataset.busy = "1";
          el.disabled = true;
          el.setAttribute("aria-busy", "true");
          setTimeout(
            () => {
              delete el.dataset.busy;
              el.disabled = false;
              el.removeAttribute("aria-busy");
            },
            ["doSignup", "login", "socialLogin"].includes(name) ? 700 : 1800,
          );
        }
        if (A[name]) A[name](arg, el, e);
      });
      document.addEventListener("keydown", (e) => {
        if(e.key==="Enter" && !e.isComposing && ["loginId","loginPw"].includes(e.target.id)){
          e.preventDefault();document.querySelector('[data-a="login"]')?.click();return;
        }
        if (e.key === "Escape") closeSheet();
        if (e.key === "Enter" && document.activeElement && document.activeElement.id === "exQ") A.doSearch();
      });

      /* ===== trailer guiado (tour) original, adaptado às rotas novas ===== */
      let T = null;
      const SCENES = [
        [
          "Tá rolando: ache a próxima festa",
          () => {
            S.logged = true;
            S.route = "home";
            render();
          },
        ],
        [
          "Recomendações e sua galera",
          () => {
            S.route = "explore";
            render();
          },
        ],
        [
          "Stories e momentos da festa",
          () => {
            S.route = "social";
            render();
          },
        ],
        [
          "Crie sua festa em poucos passos",
          () => {
            S.route = "createIntro";
            render();
          },
        ],
        [
          "Central da Festa: tudo num lugar",
          () => {
            const e = S.events.find((x) => x.mine) || S.events[0];
            S.params.id = e.id;
            S.dashTab = "geral";
            S.route = "dash";
            render();
          },
        ],
        [
          "Dinheiro sob controle",
          () => {
            S.dashTab = "financeiro";
            render();
          },
        ],
        [
          "Convidados e check-in",
          () => {
            S.dashTab = "checkin";
            render();
            loading("Preparando leitor");
          },
        ],
        [
          "Seus ingressos na carteira",
          () => {
            S.route = "tickets";
            render();
          },
        ],
      ];
      function tour(i) {
        clearTimeout(T && T.t);
        if (i >= SCENES.length) {
          stopTour();
          S.hist = [];
          go(S.logged ? "home" : "splash");
          return;
        }
        T = { i };
        $("#phone").classList.add("touring");
        $("#note").innerHTML = "";
        SCENES[i][1]();
        $("#tour").innerHTML =
          `<div class="cap">${SCENES[i][0]}</div><div class="tbar"><div class="bar"><i style="width:${((i + 1) / SCENES.length) * 100}%"></i></div><button data-t="pause">Pausar</button><button data-t="next">Avançar</button><button data-t="stop">Explorar</button></div>`;
        T.t = setTimeout(() => tour(i + 1), 4200);
      }
      function stopTour() {
        if (T) clearTimeout(T.t);
        T = null;
        $("#tour").innerHTML = "";
        $("#phone").classList.remove("touring");
      }
      document.addEventListener("click", (e) => {
        const b = e.target.closest("[data-t]");
        if (!b || !T) return;
        const k = b.dataset.t;
        if (k === "stop") {
          stopTour();
          go("home");
        } else if (k === "next") tour(T.i + 1);
        else if (T.p) {
          tour(T.i);
        } else {
          clearTimeout(T.t);
          T.p = true;
          b.textContent = "Retomar";
        }
      });
      /* ===== pull-to-refresh com a gota (original) ===== */
      const PTR_ON = () => (S.logged || S.route === "visitor") && (S.route === "visitor" || !NONAV.includes(S.route)) && !$("#layer").firstChild && !T;
      let refreshing = false;
      const rubber = (d) => (d * 120) / (d + 160);
      function pullTo(px, anim) {
        const sc = $(".screen"),
          p = $("#ptr");
        if (!sc || !p) return;
        sc.style.transition = anim ? "transform .45s cubic-bezier(.2,.9,.25,1.15)" : "none";
        sc.style.transform = px ? `translateY(${px}px)` : "";
        p.style.opacity = Math.min(1, Math.max(0, px) / 56);
        p.style.scale = 0.5 + Math.min(1, Math.max(0, px) / 70) * 0.5;
        p.style.rotate = refreshing ? "0deg" : px * 3 + "deg";
      }
      async function refresh() {
        if (refreshing) return;
        refreshing = true;
        const route = S.route, city=S.user.city, user=S.user.id;
        $("#ptr").classList.add("spin");
        pullTo(72, true);
        try {
          const [ok] = await Promise.all([
            sbOn() && S.logged ? hydrateRemote() : Promise.resolve(true),
            new Promise(resolve => setTimeout(resolve, 900))
          ]);
          if (!ok || S.offline) throw Error();
          if(user===S.user.id && S.logged && city) S.user.city=city;
          if (route === S.route && PTR_ON()) { render(""); pullTo(72,false); $(".screen").getBoundingClientRect(); }
        } catch { toast("Não foi possível atualizar agora."); }
        finally {
          $("#ptr").classList.remove("spin");
          refreshing=false; pullTo(0,true);
        }
      }

      function releasePtr(px) {
        if (px >= 58 && PTR_ON()) refresh();
        else pullTo(0, true);
      }
      let t0 = null,
        tp = 0;
      $("#view").addEventListener(
        "touchstart",
        (e) => {
          const sc = $(".screen");
          t0 =
            e.touches.length === 1 && !e.target.closest(".chips,.stories,.gallery,.photoStrip,#cityGoogle") && PTR_ON() && !refreshing && sc && sc.scrollTop <= 0
              ? [e.touches[0].clientX, e.touches[0].clientY]
              : null;
          tp = 0;
        },
        { passive: true },
      );
      $("#view").addEventListener(
        "touchmove",
        (e) => {
          if (!t0) return;
          if (e.touches.length !== 1) { t0=null; pullTo(0,true); return; }
          const dx = e.touches[0].clientX - t0[0],
            dy = e.touches[0].clientY - t0[1];
          if (dy <= 0 || Math.abs(dx) > dy) {
            if (tp) pullTo((tp = 0));
            return;
          }
          e.preventDefault();
          pullTo((tp = rubber(dy)));
        },
        { passive: false },
      );
      $("#view").addEventListener("touchend", () => {
        if (t0) releasePtr(tp);
        t0 = null;
      });
      $("#view").addEventListener("touchcancel",()=>{if(t0)pullTo(0,true);t0=null;});
      let mousePull;
      $("#view").addEventListener("pointerdown",e=>{
        if(e.pointerType==="mouse" && !e.button && !refreshing && PTR_ON() && $(".screen")?.scrollTop===0 &&
           !e.target.closest(".chips,.gallery,.stories,.photoStrip,#cityGoogle,input,select,textarea,a,button,[contenteditable]")) mousePull={y:e.clientY,px:0};
      });
      window.addEventListener("pointermove",e=>{
        if(!mousePull)return;
        if(!e.buttons){mousePull=null;pullTo(0,true);return;}
        const dy=Math.max(0,e.clientY-mousePull.y);
        if(dy>5)window.getSelection()?.removeAllRanges();
        pullTo(mousePull.px=rubber(dy));
      });
      window.addEventListener("pointerup",()=>{if(mousePull)releasePtr(mousePull.px);mousePull=null;});
      window.addEventListener("blur",()=>{if(mousePull)pullTo(0,true);mousePull=null;});
      document.addEventListener("change", (e) => {
        if (e.target.id !== "citysel") return;
        if(S.user.city!==e.target.value){S.user.bairro="";S.user.lat=S.user.lng=null;}
        S.user.city = e.target.value;
        S.explore.city = e.target.value;
        render();
        loading("Buscando festas em " + S.user.city);
      });
      $("#nav").addEventListener("click", (e) => {
        const b = e.target.closest('[aria-current="page"]');
        if (!b || b.dataset.a !== "nav:"+S.route || !S.logged) return; e.stopPropagation();
        const sc = $(".screen");
        if (sc && sc.scrollTop > 4) sc.scrollTo({ top: 0, behavior: "smooth" });
        else if (PTR_ON()) refresh();
      });

      // Touchscreens use native scrolling. Mouse and pen capture only after dragging.
      const strips=".chips,.stories,.gallery,.photoStrip";
      let dragList=null,ignoreClick=null;
      document.addEventListener("dragstart",e=>{if(e.target.closest(strips))e.preventDefault()});
      document.addEventListener("pointerdown",e=>{
        ignoreClick=null;
        const el=e.target.closest(strips);
        if(!el || e.pointerType==="touch" || e.button || el.scrollWidth<=el.clientWidth)return;
        dragList={el,id:e.pointerId,x:e.clientX,y:e.clientY,left:el.scrollLeft};
      },true);
      document.addEventListener("pointermove",e=>{
        const d=dragList;
        if(!d || e.pointerId!==d.id)return;
        const dx=e.clientX-d.x;
        if(!d.active){
          if(Math.abs(dx)<5)return;
          if(Math.abs(dx)<Math.abs(e.clientY-d.y)){dragList=null;return}
          d.active=true; d.el.setPointerCapture(d.id);d.el.classList.add("dragList");
        }
        d.el.scrollLeft=d.left-dx;
      });
      function stopStrip(){
        if(dragList?.active){ignoreClick=dragList.el;ignoreClick.classList.remove("dragList")}
        dragList=null;
      }
      for(const type of ["pointerup","pointercancel","blur"])window.addEventListener(type,stopStrip,true);
      document.addEventListener("click",e=>{
        if(e.detail && ignoreClick?.contains(e.target)){e.preventDefault();e.stopImmediatePropagation()}
        ignoreClick=null;
      },true);

      /* ======== FASE 1 / MVP — correções da auditoria (24/12/2026) ========
   Decisões do Gustavo: anúncio cai no Login; concierge+claim no MOVA Admin;
   URL por festa/organizador; agenda viva; demais pontos da auditoria. */
      const slugify = (s) =>
        String(s || "")
          .toLowerCase()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "") || "festa";
      const norm = (s) =>
        String(s || "")
          .toLowerCase()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "");
      const addDays = (base, n) => {
        const d = new Date(base + "T12:00");
        d.setDate(d.getDate() + n);
        return d.toISOString().slice(0, 10);
      };
      const PLACE_COORDS = {
        "Rio Vermelho": [-12.989, -38.487],
        Barra: [-13.01, -38.532],
        "Farol da Barra": [-13.01, -38.532],
        Pituba: [-12.999, -38.457],
        Ondina: [-13.006, -38.507],
        Pelourinho: [-12.971, -38.508],
        Itapuã: [-12.954, -38.358],
        Itaigara: [-12.991, -38.459],
        Centro: [-12.982, -38.515],
        UFBA: [-13.0, -38.508],
        "Boa Viagem": [-8.127, -34.895],
        Bixiga: [-23.556, -46.645],
        "Santa Mônica": [-12.266, -38.967],
      };
      const CITY_COORDS = {
        Salvador: [-12.991, -38.49],
        "Feira de Santana": [-12.266, -38.967],
        Recife: [-8.054, -34.881],
        "São Paulo": [-23.551, -46.633],
        Aracaju: [-10.947, -37.073],
      };
      const BAIRROS = [
        "Rio Vermelho",
        "Barra",
        "Pituba",
        "Ondina",
        "Pelourinho",
        "Itapuã",
        "Itaigara",
        "Centro",
        "UFBA",
      ];
      function coordsOf(e) {
        if (e.lat && e.lng) return [e.lat, e.lng];
        return PLACE_COORDS[e.place] || CITY_COORDS[e.city] || CITY_COORDS["Salvador"];
      }
      function userCoords() {
        if (Number.isFinite(S.user.lat) && Number.isFinite(S.user.lng)) return [S.user.lat, S.user.lng];
        return PLACE_COORDS[S.user.bairro] || CITY_COORDS[S.user.city] || CITY_COORDS["Salvador"];
      }
      function distKm(e) {
        const [a, b] = userCoords(),
          [c, d] = coordsOf(e);
        const R = 6371,
          t = (x) => (x * Math.PI) / 180;
        const h = Math.sin(t(c - a) / 2) ** 2 + Math.cos(t(a)) * Math.cos(t(c)) * Math.sin(t(d - b) / 2) ** 2;
        return Math.max(0.3, 2 * R * Math.asin(Math.sqrt(h)));
      }
      function distReferenceText() {
        if (Number.isFinite(S.user.lat) && Number.isFinite(S.user.lng)) return "distância a partir da sua localização (≈ estimativa)";
        if (S.user && S.user.bairro) return "distância a partir do seu bairro (≈ estimativa)";
        return "distância a partir do centro da cidade (≈ estimativa)";
      }
      const minPrice = (e) => (e.lots && e.lots.length ? Math.min(...e.lots.map((l) => l.price)) : e.price);
      // Menor lote ativo com estoque (quando a festa tem lotes). Sem lote: usa o preço base.
      function activeMinPrice(e) {
        const lots = Array.isArray(e.lots) ? e.lots : [];
        const ativos = lots.filter((l) => l.active !== false && (!(l.stock >= 0) || l.stock - (l.sold || 0) > 0));
        const base = ativos.length ? ativos : lots;
        return base.length ? Math.min(...base.map((l) => +l.price || 0)) : +e.price || 0;
      }
      const PRICE_RANGES = ["Qualquer preço", "Grátis", "Até R$ 30", "Até R$ 50", "Até R$ 100"];
      const bairroDe = (e) => String((e && (e.bairro || e.place)) || "").trim();
      function bairrosDaCidade() {
        const x = S.explore || {};
        const lista = publicEvents().filter((e) => !x.city || x.city === "Todas" || e.city === x.city);
        return [...new Set(lista.map(bairroDe).filter((b) => b && !/^a definir$/i.test(b)))].sort((a, b) => a.localeCompare(b, "pt-BR"));
      }
      // Link de rota do Google Maps (não precisa de chave). Sem endereço utilizável, não há botão.
      function directionsURL(e) {
        if (!e || e.online) return "";
        const addr = String(e.addr || "").trim();
        const place = String(e.place || "").trim();
        const city = String(e.city || "").trim();
        if (addr.length < 5) return "";
        if (/^(a definir|local a definir|online|em breve)/i.test(addr)) return "";
        if (/^[,\s-]+/.test(addr)) return "";
        if (addr.replace(/[^0-9a-zA-ZÀ-ÿ]/g, "").length < 5) return "";
        if (addr.toLowerCase() === city.toLowerCase() || addr.toLowerCase() === place.toLowerCase()) return "";
        const partes = [addr];
        if (place && !addr.toLowerCase().includes(place.toLowerCase()) && place.toLowerCase() !== addr.toLowerCase()) partes.push(place);
        if (city && !addr.toLowerCase().includes(city.toLowerCase())) partes.push(city);
        return "https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(partes.join(", "));
      }
      function wlExpiraLabel(iso) {
        if (!iso) return "";
        const d = new Date(iso);
        return isNaN(d.getTime()) ? "" : d.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Bahia" });
      }
      const isFuture = (e) => daysLeft(e.date) >= 0;
      const publicEvents = () => api.events.listPublic();
      function agendaGroups(list) {
        const dow = new Date(todayStr() + "T12:00").getDay(); // 0 dom
        const toFri = (5 - dow + 7) % 7,
          toSun = (7 - dow) % 7;
        const g = { Hoje: [], Amanhã: [], "Fim de semana": [], "Mais pra frente": [] };
        [...list]
          .sort((a, b) => daysLeft(a.date) - daysLeft(b.date))
          .forEach((e) => {
            const n = daysLeft(e.date);
            if (n === 0) g["Hoje"].push(e);
            else if (n === 1) g["Amanhã"].push(e);
            else if (n >= toFri && n <= toSun + (toSun < toFri ? 7 : 0)) g["Fim de semana"].push(e);
            else g["Mais pra frente"].push(e);
          });
        return g;
      }
      const agendaHTML = (list) => {
        const g = agendaGroups(list);
        return Object.entries(g)
          .filter(([, l]) => l.length)
          .map(
            ([t, l]) =>
              `<div class="col"><h2 class="h2">${t === "Hoje" ? "Hoje" : t === "Amanhã" ? "Amanhã" : t === "Fim de semana" ? "Fim de semana" : " Mais pra frente"}</h2>${l.map(eventRow).join("")}</div>`,
          )
          .join("");
      };
      const eventSlug = (e) => e.slug || slugify(e.name);
      // Domínio público preparado: defina window.MOVA_PUBLIC_BASE = "https://partymova.app" no domínio final.
      function publicBaseURL() {
        const forced = String(window.MOVA_PUBLIC_BASE || "").trim();
        if (forced) return forced.replace(/\/+$/, "") + "/";
        if (/(^|\.)partymova\.app$/i.test(location.hostname)) return location.origin + "/";
        return location.href.split("#")[0].split("?")[0];
      }
      const eventURL = (e) => publicBaseURL() + "#/festa/" + eventSlug(e);
      const orgURL = (name) => publicBaseURL() + "#/org/" + slugify(name);
      const claimURL = (code) => publicBaseURL() + "#/claim/" + code;
      window.MOVA = Object.assign(window.MOVA || {}, { directionsURL, eventURL, orgURL, publicBaseURL });
      /* [BACKEND] Preview de link (OG/Twitter): WhatsApp, Instagram, Facebook e X
         NÃO executam o JavaScript do app. Para o cartão aparecer por festa, o
         servidor precisa responder à URL pública /festa/<slug> (SSR, prerender
         ou Edge Function) com estas mesmas tags no HTML inicial. A função pura
         buildShareMeta(evento, { baseUrl }) monta título, descrição e imagem e
         deve ser reaproveitada no servidor (mesmo formato de entrada/saída). */
      function buildShareMeta(event, opts = {}) {
        if (!event) return null;
        const base =
          opts.baseUrl || location.origin + location.pathname.replace(/[^/]*$/, "");
        const dateLabel = opts.dateLabel || (event.date ? fmtDate(event.date) : "");
        const priceLabel = opts.priceLabel || (event.price > 0 ? "a partir de " + brl(event.price) : "Grátis");
        const place = [event.place, event.city].filter(Boolean).join(", ");
        const slug = opts.slug || event.slug || slugify(event.name || "festa");
        const cover = event.image || event.coverUrl || "";
        const image = /^https?:\/\//.test(cover) ? cover : base + "mova-icon-512.png";
        const url = /^https?:\/\//.test(event.url || "") ? event.url : base + "#/festa/" + slug;
        return {
          title: (opts.title || (event.name || "MOVA") + " · MOVA").slice(0, 70),
          description: (opts.description || [dateLabel, place, priceLabel].filter(Boolean).join(" · ")).slice(0, 200),
          image,
          imageAlt: event.name || "MOVA",
          url,
          type: "website",
          siteName: "MOVA · move your night",
        };
      }
      // Reaproveite no servidor: eventShareMeta(evento) devolve { title, description, image, url }.
      const eventShareMeta = (event) => buildShareMeta(event);
      window.MOVA = Object.assign(window.MOVA || {}, { buildShareMeta, eventShareMeta });
      function setMeta(title, desc, extra = {}) {
        document.title = title;
        const set = (p, v) => {
          let m = document.querySelector(`meta[property="${p}"]`);
          if (!m) {
            m = document.createElement("meta");
            m.setAttribute("property", p);
            document.head.appendChild(m);
          }
          m.setAttribute("content", v);
        };
        set("og:title", title);
        set("og:description", desc);
        set("og:type", extra.type || "website");
        set("og:url", extra.url || location.href);
        set("og:site_name", "MOVA · move your night");
        set("og:image", extra.image || new URL("./mova-icon-512.png", location.href).href);
        set("og:image:width", "512");
        set("og:image:height", "512");
        const setName = (name, value) => {
          let meta = document.querySelector(`meta[name="${name}"]`);
          if (!meta) {
            meta = document.createElement("meta");
            meta.setAttribute("name", name);
            document.head.appendChild(meta);
          }
          meta.setAttribute("content", value);
        };
        setName("twitter:card", "summary_large_image");
        setName("twitter:title", title);
        setName("twitter:description", desc);
        setName("twitter:image", extra.image || new URL("./mova-icon-512.png", location.href).href);
      }
      function migrate() {
        if (!Array.isArray(S.events)) S.events = [];
        if (!Array.isArray(S.tickets)) S.tickets = [];
        ensureFields();
      }
      function ensureFields() {
        S.waitlistUsers = S.waitlistUsers || [];
        S.quotaUsage = S.quotaUsage || {};
        S.pendingHash = S.pendingHash || null;
        S.user.bairro = S.user.bairro || "";
        S.user.accountType = S.user.accountType || "usuario";
        S.signupType = S.signupType || S.user.accountType;
        S.user.styles = S.user.styles || [];
        S.user.onboarded = S.user.onboarded !== false;
        S.prefs = S.prefs || {};
        S.explore = S.explore || {};
        S.stories = Array.isArray(S.stories) ? S.stories : [];
        S.notifs = Array.isArray(S.notifs) ? S.notifs : [];
        S.prefs.consentTerms = !!S.prefs.consentTerms;
        S.explore.bairro = S.explore.bairro || "Todos";
        S.explore.tonight = !!S.explore.tonight;
        if (!["Qualquer preço", "Grátis", "Até R$ 30", "Até R$ 50", "Até R$ 100", "Pago"].includes(S.explore.price)) S.explore.price = "Qualquer preço";
        S.friendsGoing = S.friendsGoing && typeof S.friendsGoing === "object" ? S.friendsGoing : {};
        S.recoveryError = S.recoveryError || "";
        S.events.forEach((e) => {
          e.slug = e.slug || slugify(e.name);
          const c = coordsOf(e);
          e.lat = e.lat || c[0];
          e.lng = e.lng || c[1];
          e.lineup = e.lineup || "";
          e.concierge = e.concierge || null;
          e.source = e.source || null;
          // Estacionamento é atributo do organizador, nunca padrão: deriva do perk e limpa FAQ indevida.
          e.parking = !!(e.perks && e.perks.includes("Estacionamento"));
          if (!e.parking && e.faq) e.faq = e.faq.filter(([q]) => !/estacionamento/i.test(q));
        });
        S.stories.forEach((st, i) => {
          st.ts = st.ts || Date.now() - (i + 1) * 3600e3;
          st.photo = st.photo || null;
        });
        S.notifs.forEach((n) => {
          if (!n.target) {
            const e = S.events.find((x) => n.txt && x.name && n.txt.includes(x.name));
            if (e) n.target = { route: "event", id: e.id };
            else if (/ingresso|carteira/i.test(n.txt)) n.target = { route: "tickets" };
            else if (/publica/i.test(n.txt)) n.target = { route: "social" };
          }
        });
      }
      migrate();
      const notifyTo = (cat, txt, target) => api.notifications.push(cat, txt, target);
      const ageOf = (birth) => {
        if (!birth) return 0;
        const b = new Date(birth + "T12:00"),
          n = new Date();
        let a = n.getFullYear() - b.getFullYear();
        if (n < new Date(n.getFullYear(), b.getMonth(), b.getDate())) a--;
        return a;
      };
      // Festa livre não pede nascimento. Festa com classificação pede a data num sheet rápido, sem sair da tela.
      const ageGate = (e, retry) => {
        if (!S.logged) return requireLogin();
        const need = parseInt(e.age) || 0;
        if (!need) return true;
        if (!S.user.birth) {
          A._ageRetry = typeof retry === "function" ? retry : null;
          sheet(
            "Confirme sua idade",
            `<p class="mute">Esta festa é <b>${esc(e.age)}</b>. Informe sua data de nascimento para continuar.</p>
 <label class="fl">Data de nascimento<input type="date" id="ageBirth" max="${todayStr()}"></label>
 <button class="btn hot" data-a="saveAgeGate:${e.id}">Confirmar</button>
 <p class="small mute">${sbOn() ? "A data fica salva no seu perfil." : "A data fica salva só no seu perfil neste aparelho."}</p>`,
          );
          return false;
        }
        if (ageOf(S.user.birth) < need) {
          toast(" Esta festa é " + e.age + ". Sua conta não atinge a idade mínima.");
          return false;
        }
        return true;
      };
      A.saveAgeGate = (id) => {
        const birth = val("ageBirth");
        if (!birth) return toast("Informe sua data de nascimento");
        if (ageOf(birth) < 13) return toast("A MOVA é para maiores de 13 anos");
        const e = ev(id);
        const need = (e && parseInt(e.age)) || 0;
        api.profile.update({ birth });
        const retry = A._ageRetry;
        A._ageRetry = null;
        save();
        if (need && ageOf(birth) < need) {
          closeSheet();
          render();
          return toast("Esta festa é " + e.age + ". Sua conta não atinge a idade mínima.");
        }
        closeSheet();
        render();
        if (typeof retry === "function") retry();
        else toast("Idade confirmada");
      };
      const validContact = (v) =>
        /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) || v.replace(/\D/g, "").length >= 10;
      const validEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v || "").trim());
      const validPhone = (v) => {
        const d = String(v || "").replace(/\D/g, "");
        return d.length >= 10 && d.length <= 13 && !/^(\d)\1+$/.test(d);
      };
      // CNPJ: 14 dígitos, sem repetidos, com dígitos verificadores de verdade.
      function validCNPJ(v) {
        const d = String(v || "").replace(/\D/g, "");
        if (d.length !== 14 || /^(\d)\1{13}$/.test(d)) return false;
        const calc = (n) => {
          let sum = 0,
            pos = n - 7;
          for (let i = 0; i < n; i++) {
            sum += +d[i] * pos--;
            if (pos < 2) pos = 9;
          }
          const r = sum % 11;
          return r < 2 ? 0 : 11 - r;
        };
        return calc(12) === +d[12] && calc(13) === +d[13];
      }
      // Trava anti-duplo-clique: ações críticas rodam uma vez só por janela curta.
      // [BACKEND] Idempotência de verdade é no servidor (chave por pedido); aqui é a trava de front.
      const _locks = new Map();
      function once(key, ms = 1800) {
        const now = Date.now();
        if ((_locks.get(key) || 0) > now) return false;
        _locks.set(key, now + ms);
        return true;
      }
      // Libera a trava visual do botão quando a validação falha, pra pessoa corrigir e tentar de novo na hora.
      const releaseBtn = (el) => {
        if (!el) return;
        delete el.dataset.busy;
        el.disabled = false;
        el.removeAttribute("aria-busy");
      };
      // Sem data de nascimento não dá pra afirmar que é menor; o ageGate pede a data antes de festa 18+.
      const isMinor = () => !!S.user.birth && ageOf(S.user.birth) < 18;
      const requireLogin = (hash) => {
        if (S.logged) return true;
        S.pendingHash = hash || location.hash;
        S.route = "auth";
        render();
        toast("Entre pra continuar — a gente te leva direto pra festa");
        return false;
      };

      /* navegação sem loading artificial; gota só nos momentos originais */
      const _render = render;
      render = function (dir = "fwd") {
        api.stories.prune();
        _render(dir);
        if (S.route === "event") {
          const e = ev(S.params.id);
          if (e) {
            const meta = buildShareMeta(e);
            setMeta(meta.title, meta.description, meta);
          }
        } else if (S.route === "orgPublic")
          setMeta((S.params.org || "Organizador") + " · MOVA", "Próximas festas e histórico do organizador.");
        else setMeta("MOVA · move your night", "Todas as festas perto de você, num mapa só.");
      };
      go = function (route, params = {}) {
        if(route==="admin" && !canAdmin())return toast("Área exclusiva de administradores.");
        if (S.route !== route) S.hist.push(S.route);
        S.route = route;
        S.params = Object.assign({}, S.params, params);
        closeSheet();
        render("fwd");
        const sc = $(".screen");
        if (sc) sc.scrollTop = 0;
        syncHash();
      };
      back = function () {
        const prev = S.hist.pop() || "home";
        S.route = prev;
        closeSheet();
        render("back");
        syncHash();
      };
      function syncHash() {
        let h = null;
        if (S.route === "event") {
          const e = ev(S.params.id);
          if (e) h = "#/festa/" + eventSlug(e);
        } else if (S.route === "orgPublic") h = "#/org/" + slugify(S.params.org || "");
        else if (S.route === "city") h = "#/cidade/" + slugify(S.user.city);
        else if (S.route === "auth") h = "#/login";
        else if (S.route === "waitlist") h = "#/lista-espera";
        else if (S.route === "claim") h = "#/claim/" + (S.params.code || "");
        else if (S.route === "explore") h = "#/explorar";
        else if (S.route === "admin") h = "#/admin";
        if (h && location.hash !== h) history.replaceState(null, "", h);
        else if (!h && location.hash === "#/admin") history.replaceState(null, "", location.pathname + location.search);
      }
      function recoveryHashInfo() {
        const raw = String(location.hash || "").replace(/^#/, "");
        if (!raw) return null;
        const p = new URLSearchParams(raw);
        if (p.get("error_description") || p.get("error_code") || p.get("error")) {
          return { error: "O link de recuperação expirou ou não é válido. Peça um novo e-mail." };
        }
        if (p.get("type") === "recovery" || (p.get("access_token") && /recovery/i.test(raw))) return { ok: true };
        return null;
      }
      function recoveryURLPresent() {
        return /[?&]recovery=1/.test(location.search) || /type=recovery/.test(location.hash);
      }
      function applyHash() {
        const rh = recoveryHashInfo();
        if (rh && rh.error) {
          S.recoveryError = rh.error;
          S.route = "recovery";
          render();
          return true;
        }
        const h = location.hash.replace(/^#\/?/, "");
        if (!h) return false;
        const [seg, arg] = h.split("/");
        const needLogin = () => {
          S.pendingHash = location.hash;
          S.route = "auth";
          render();
          toast("Entre pra continuar — a gente te leva direto pra festa ");
          return true;
        };
        if (seg === "login") {
          if(S.logged){S.route="home";render();return true;}
          S.route = "auth";
          render();
          return true;
        }
        if (seg === "lista-espera") {
          S.route = "waitlist";
          render();
          return true;
        }
        if (seg === "admin") {
          if (!S.logged) return needLogin();
          S.route = "admin";
          render();
          return true;
        }
        if (seg === "claim") {
          S.params.code = arg || "";
          S.route = "claim";
          render();
          return true;
        }
        if (seg === "festa") {
          const e = S.events.find((x) => eventSlug(x) === arg);
          if (!e) {
            S.route = S.logged ? "explore" : "visitor";
            render();
            toast("Essa festa não existe mais — te levei pra agenda");
            return true;
          }
          if (!S.logged) return needLogin();
          S.route = "event";
          S.params.id = e.id;
          render();
          return true;
        }
        if (seg === "org") {
          const name = [...new Set(S.events.map((e) => e.org))].find((o) => slugify(o) === arg);
          if (!name) {
            S.route = S.logged ? "explore" : "visitor";
            render();
            toast("Organizador não encontrado — te levei pra agenda");
            return true;
          }
          S.route = "orgPublic";
          S.params.org = name;
          render();
          return true;
        }
        if (seg === "cidade") {
          const c = CITIES.find((x) => slugify(x) === arg);
          if (c) S.user.city = c;
          S.route = "city";
          render();
          return true;
        }
        if (seg === "explorar") {
          S.route = "explore";
          render();
          return true;
        }
        if (seg) {
          S.route = S.logged ? "home" : "visitor";
          render();
          toast("Link não reconhecido — te levei pra agenda");
          return true;
        }
        return false;
      }
      window.addEventListener("hashchange", applyHash);
      function afterLogin() {
        const p = /^#\/?login$/.test(S.pendingHash || "") ? null : S.pendingHash;
        S.pendingHash = null;
        if (!S.user.onboarded) {
          S.route = "onboarding";
          render();
          return;
        }
        if (p) {
          location.hash = p;
          if (applyHash()) return;
        }
        S.route = "home";
        render();
      }

      /* entrada pública: anúncio cai no Login; vitrine e lista de espera a partir dele */
      V.auth = () => {
        if (!S.analyticsViews.login) {
          track("login_viewed");
          S.analyticsViews.login = true;
        }
        return authBase() +
          `<p class="small mute" style="text-align:center"><button class="hot-t" data-a="go:visitor">Ver eventos</button> · <button class="hot-t" data-a="go:waitlist">Lista de espera</button></p>`;
      };
      V.visitor = () => {
        if (sectionPending("visitor"))
          return `<div class="col" style="align-items:center;text-align:center;padding-top:20px">${mascot(84)}
 <div class="logo" style="font-size:44px">MOVA<i>.</i></div>
 <h1 class="h1">Eventos perto de você.</h1>
 <p class="mute">Descubra o que acontece na sua cidade.</p></div>${skeletonHTML("Carregando eventos")}`;
        const list = publicEvents().filter((e) => e.city === S.user.city);
        return `<div class="col" style="align-items:center;text-align:center;padding-top:20px">${mascot(84)}
 <div class="logo" style="font-size:44px">MOVA<i>.</i></div>
 <h1 class="h1">Eventos perto de você.</h1>
 <p class="mute">Descubra o que acontece na sua cidade.</p></div>
 ${agendaHTML(list.slice(0, 8)) || emptyBox("party", "Nenhuma festa pública em " + esc(S.user.city) + " ainda. Volte em breve ou entre na lista de espera.")}
 <button class="btn hot" data-a="go:auth">Entrar na MOVA</button>
 <button class="btn" data-a="go:signup">Criar conta grátis</button>
 <button class="btn ghost" data-a="go:waitlist">Só quero entrar na lista de espera</button>
 <p class="small mute" style="text-align:center">${sbOn() ? "Festas públicas cadastradas na MOVA aparecem aqui." : "Prévia local: as festas aparecem quando forem cadastradas ou quando a fonte de dados for conectada."}</p>`;
      };
      // [SUPABASE] DB: lista de espera de usuários = insert lista_espera_usuarios (nome, contato, cidade, consentimento LGPD) via api.waitlist.joinUser. Hoje: cache local neste aparelho.
      V.waitlist =
        () => `${backBar("Lista de espera")}<div class="col" style="align-items:center;text-align:center">${mascot(84)}
 <h1 class="h1">Entra na lista</h1><p class="mute">A gente avisa quando a MOVA abrir na sua cidade — e você entra antes da galera.</p></div>
 <div class="col"><label class="fl">Nome<input type="text" id="wlName" placeholder="Seu nome" autocomplete="name"></label>
 <label class="fl">E-mail ou WhatsApp<input type="text" id="wlContact" placeholder="voce@email.com ou (71) 99999-0000"></label>
 <label class="fl">Cidade<select id="wlCity">${CITIES.map((c) => `<option>${c}</option>`).join("")}</select></label>
 <label class="row small"><input type="checkbox" id="wlConsent" style="width:auto"> Aceito receber o aviso de lançamento (LGPD)</label>
 <button class="btn hot" data-a="joinUserWaitlist">Entrar na lista</button>
 <p class="small mute" style="text-align:center">${sbOn() ? "Ao entrar, seu contato fica registrado na lista de espera da MOVA. Avisaremos quando abrir na sua cidade." : api.waitlist.users().length + " pessoa(s) já na lista neste aparelho. O aviso real entra quando o backend de mensagens for conectado."}</p></div>`;
      /* ===== tipos de conta: Usuário (pessoa física) x Empresa (pessoa jurídica) =====
   Administração NÃO é tipo de cadastro: é o painel interno da MOVA (Admin),
   acessível só para conta interna autorizada. Conta única: Usuário pode criar
   organização depois; Empresa também participa como pessoa. */
      // [SUPABASE] AUTH: supabase.auth.signUp({email,password,options:{data:{tipo_conta,nome}}}); trigger auth.users cria public.perfis.
      V.signup = () => {
        const t = S.signupType || "usuario",
          d = S.signupDraft || {};
        const card = (id, em, title, desc) =>
          `<button class="card tap col" data-a="signupType:${id}" aria-pressed="${t === id}" style="text-align:left;${t === id ? "border-color:var(--hot);box-shadow:0 0 0 1px var(--hot) inset" : ""}">${IC(em)}<b>${title} ${t === id ? I("check") : ""}</b><span class="small mute">${desc}</span></button>`;
        return `${backBar("Criar conta")}<p class="mute">Quem é você na MOVA? Dá pra mudar depois: conta única, sem trocar de app.</p>
 <div class="grid2">${card("usuario", "hand", "Usuário", "Sou uma pessoa física e quero participar de festas ou até criar e divulgar minhas festas privadas.")}
 ${card("empresa", "building", "Empresa", "Sou pessoa jurídica, produtora ou organizadora de eventos.")}</div>
 <div class="col">
 <div class="grid2"><label class="fl">Nome<input type="text" id="suName" placeholder="Seu nome" value="${esc(d.suName || "")}"></label><label class="fl">Sobrenome<input type="text" id="suLast" placeholder="Seu sobrenome" value="${esc(d.suLast || "")}"></label></div>
  <label class="fl">Nome de usuário<input type="text" id="suUser" placeholder="@seu.usuario" value="${esc(d.suUser || "")}"></label>
 <label class="fl">E-mail<input type="email" id="suEmail" placeholder="voce@email.com" value="${esc(d.suEmail || "")}"></label>
 <label class="fl">Telefone<input type="tel" id="suPhone" placeholder="(71) 99999-0000" value="${esc(d.suPhone || "")}"></label>
 <div class="grid2"><label class="fl">Senha<input type="password" id="suPw" placeholder="••••••••"></label><label class="fl">Nascimento<input type="date" id="suBirth" value="${esc(d.suBirth || "")}"></label></div>
 <label class="fl">Cidade<select id="suCity">${CITIES.map((c) => `<option ${c === d.suCity ? "selected" : ""}>${c}</option>`).join("")}</select></label>
 <p class="small mute">Foto de perfil: em breve.</p>
 ${
   t === "empresa"
     ? `<div class="card col"><h3 class="h3">Dados da empresa</h3>
  <label class="fl">Nome da organização<input type="text" id="bzName" placeholder="Ex.: Laje Produções" value="${esc(d.bzName || "")}"></label>
  <div class="grid2"><label class="fl">CNPJ<input type="text" id="bzCnpj" placeholder="00.000.000/0001-00" value="${esc(d.bzCnpj || "")}"></label><label class="fl">Nome fantasia<input type="text" id="bzFant" placeholder="Laje" value="${esc(d.bzFant || "")}"></label></div>
  <label class="fl">Categoria de atuação<select id="bzCat">${["Produtora de festas", "Casa de eventos", "Atlética universitária", "Bar / balada", "Festival"].map((c) => `<option ${c === d.bzCat ? "selected" : ""}>${c}</option>`).join("")}</select></label>
  <div class="grid2"><label class="fl">E-mail comercial<input type="email" id="bzEmail" value="${esc(d.bzEmail || "")}"></label><label class="fl">Telefone comercial<input type="tel" id="bzPhone" value="${esc(d.bzPhone || "")}"></label></div>
  <label class="fl">Endereço<input type="text" id="bzAddr" value="${esc(d.bzAddr || "")}"></label>
  <label class="fl">Responsável<input type="text" id="bzResp" placeholder="Nome do responsável" value="${esc(d.bzResp || "")}"></label>
  <p class="small mute">Logo e recursos empresariais: em breve. Sua conta continua podendo participar como pessoa.</p></div>`
     : `<p class="small mute">Pessoa física: participe, crie e divulgue suas festas privadas ou públicas e use a Central da Festa. Se um dia virar produtora, crie uma organização no perfil — sem nova conta.</p>`
 }
 <label class="row small"><input type="checkbox" id="suTerms" style="width:auto"> Aceito os Termos de Uso e a Política de Privacidade</label>
 <label class="row small"><input type="checkbox" id="suMarketing" style="width:auto"> Quero receber novidades e festas (opcional, LGPD)</label>
 <p class="small mute">${sbOn() ? "Sua conta é criada no servidor da MOVA com senha protegida. Você confirma o e-mail antes do primeiro login." : "Prévia local: a senha não será salva e a conta ainda não será criada no servidor."}</p>
 <button class="btn hot" data-a="doSignup">${t === "empresa" ? "Continuar como Empresa" : "Continuar como Usuário"}</button>
 <p class="small mute" style="text-align:center">Já tem conta? <button class="hot-t" data-a="go:auth">Entrar</button></p></div>`;
      };
      A.signupType = (t) => {
        S.signupDraft = {};
        [
          "suName",
          "suLast",
          "suUser",
          "suEmail",
          "suPhone",
          "suBirth",
          "bzName",
          "bzCnpj",
          "bzFant",
          "bzEmail",
          "bzPhone",
          "bzAddr",
          "bzResp",
        ].forEach((id) => {
          const el = document.getElementById(id);
          if (el) S.signupDraft[id] = el.value;
        });
        ["suCity", "bzCat"].forEach((id) => {
          const el = document.getElementById(id);
          if (el) S.signupDraft[id] = el.value;
        });
        S.signupType = t;
        save();
        render();
      };
      A.doSignup = (arg, el) => {
        const fail = (msg) => {
          releaseBtn(el);
          return toast(msg);
        };
        const t = S.signupType || "usuario",
          n = val("suName"),
          em = val("suEmail"),
          ph = val("suPhone"),
          pw = val("suPw"),
          birth = val("suBirth");
        if (n.length < 2) return fail("Informe seu nome");
        if (!validContact(em)) return fail("E-mail inválido");
        if (ph && ph.replace(/\D/g, "").length < 10) return fail("Telefone inválido");
        if (pw.length < 6) return fail("Crie uma senha com pelo menos 6 caracteres");
        if (!birth) return fail("Informe sua data de nascimento");
        if (ageOf(birth) < 13) return fail("A MOVA é para maiores de 13 anos");
        if (!document.getElementById("suTerms").checked) return fail("Aceite os Termos pra continuar");
        let org = null;
        if (t === "empresa") {
          const name = val("bzName"),
            cnpj = val("bzCnpj");
          if (name.length < 2) return fail("Informe o nome da organização");
          if (!validCNPJ(cnpj)) return fail("CNPJ inválido — confere os dígitos");
          if (!validEmail(val("bzEmail"))) return fail("E-mail comercial inválido");
          if (!validPhone(val("bzPhone"))) return fail("Telefone comercial inválido");
          if (val("bzAddr").length < 5) return fail("Informe o endereço da empresa");
          if (val("bzResp").length < 2) return fail("Informe o responsável pela empresa");
          // [SUPABASE] STORAGE: upload do logotipo no bucket 'organizacoes' entra com o Storage conectado.
          org = {
            id: uid(),
            name,
            cat: document.getElementById("bzCat").value,
            plan: "Starter",
            verified: false,
            cnpj,
            fantasy: val("bzFant"),
            email: val("bzEmail"),
            phone: val("bzPhone"),
            addr: val("bzAddr"),
            resp: val("bzResp") || n,
            members: [{ name: n + " " + val("suLast"), role: "Proprietário" }],
          };
        }
        // Conta nova nasce LIMPA: sem herança de seguidores, bio, festas, ingressos ou Central de outra conta.
        // O catálogo público de festas continua; o que é "meu" zera.
        const fullName = (n + " " + val("suLast")).trim();
        api.auth.resetCollections();
        if (org) api.orgs.create(org);
        S.draft = null;
        S.checkout = null;
        S.hist = [];
        S.params = {};
        api.auth.signUp({
          id: uid(),
          accountType: t,
          name: fullName,
          user: val("suUser").replace("@", "") || norm(fullName).replace(/[^a-z0-9]+/g, "."),
          email: em,
          phone: ph,
          birth,
          city: document.getElementById("suCity").value,
          bairro: "",
          bio: "",
          plan: "Starter",
          followers: 0,
          following: 0,
          styles: [],
          onboarded: false,
          role: null,
        });
        S.prefs.consentTerms = true;
        S.prefs.marketing = document.getElementById("suMarketing").checked;
        S.user.onboarded = false;
        S.logged = true;
        S.signupDraft = {};
        track("signup_completed");
        notify(
          "Sistema",
          t === "empresa"
            ? "Perfil empresarial criado nesta prévia local; não foi registrado no servidor."
            : "Perfil local criado nesta prévia; não foi registrado no servidor.",
        );
        save();
        loading("Criando sua conta", 1000);
        afterLogin();
        cheer(t === "empresa" ? "Perfil empresarial pronto nesta prévia." : "Perfil pronto para explorar.");
      };
      // [SUPABASE] DB: onboarding grava perfis.cidade/bairro/estilos p/ recomendação. Hoje: S.user local.
      V.onboarding =
        () => `${topBar()}<div class="col" style="align-items:center;text-align:center">${mascot(80)}
 <h1 class="h1">Onde você curte?</h1><p class="mute">Cidade, bairros e estilos pra recomendação nascer certa.</p></div>
 <label class="fl">Cidade<select id="obCity">${CITIES.map((c) => `<option ${c === S.user.city ? "selected" : ""}>${c}</option>`).join("")}</select></label>
 ${baseButton()}
 <div class="col"><b>Estilos que você curte</b><div class="chips">${STYLES.map((s) => `<button class="chip" aria-pressed="${S.user.styles.includes(s)}" data-a="obStyle:${s}">${s}</button>`).join("")}</div></div>
 <button class="btn hot" data-a="obDone">Ver festas perto de mim</button>
 <button class="btn ghost" data-a="obSkip">Pular por agora</button>`;
      function baseButton(){
        return `<button class="card tap row" style="text-align:left;padding:15px;width:100%" data-a="basePicker">${I("pin")}<span class="grow"><b>Seu bairro base</b><br><span class="small mute">${esc(S.user.bairro||"Marcar no mapa ou buscar endereço")}</span></span>${I("compass")}</button>`;
      }
      let baseMapsReady;
      function loadBaseMaps(){
        if(window.google?.maps?.Geocoder)return Promise.resolve(google.maps);
        if(!baseMapsReady)baseMapsReady=new Promise((ok,fail)=>{
          const tag=document.createElement("script");
          window.initMovaBase=()=>ok(google.maps);
          window.gm_authFailure=()=>{fail();document.getElementById("citySurface")?.dispatchEvent(new Event("maperror"));document.getElementById("baseEditor")?.dispatchEvent(new Event("maperror"))};
          tag.onerror=()=>{baseMapsReady=null;fail()};
          tag.src="https://maps.googleapis.com/maps/api/js?"+new URLSearchParams({key:window.MOVA_GOOGLE_MAPS_KEY,language:"pt-BR",region:"BR",loading:"async",callback:"initMovaBase"});
          document.head.append(tag);
        });
        return baseMapsReady;
      }
      A.basePicker=()=>pickMapPoint(false);
      A.venuePicker=()=>{readDraft();pickMapPoint(true)};
      async function pickMapPoint(venue){
        const onboarding=S.route==="onboarding",city=venue?S.draft.city:$("#obCity")?.value||S.user.city;
        const configured=!!window.MOVA_GOOGLE_MAPS_KEY?.trim();
        const source=venue?S.draft:S.user;
        const hasPoint=venue?Number.isFinite(source.lat)&&Number.isFinite(source.lng):city===S.user.city&&Number.isFinite(S.user.lat)&&Number.isFinite(S.user.lng);
        let point=hasPoint?{lat:source.lat,lng:source.lng}:null;
        let map,geo,serial=0;
        const arrow=(d)=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
        sheet(venue?"Local da festa":"Bairro base",`<div class="col" id="baseEditor">
          <div class="geoField" id="geoSearch" hidden>${I("search")}<input aria-label="Buscar endereço" id="baseAddress" enterkeyhint="search" placeholder="Rua, número ou bairro" maxlength="180"><button id="findBase">Buscar</button></div>
          <div id="pinFrame" hidden><div id="baseMap"></div><i aria-hidden="true"></i></div>
          <label class="geoField">${I("pin")}<input id="baseName" aria-label="${venue?"Nome do local":"Nome do bairro"}" autocomplete="off" maxlength="${venue?40:70}" placeholder="${venue?"Nome ou endereço do local":"Digite seu bairro"}" value="${esc(venue?S.draft.place:city===S.user.city?S.user.bairro||"":"")}"></label>
          <div class="geoActions">
            <button id="baseGPS">${I("send")}Usar localização atual${arrow("m9 5 7 7-7 7")}</button>
            <button id="baseExternal">${I("compass")}Abrir no Google Maps${arrow("M6 18 18 6M7 6h11v11")}</button>
          </div>
          <p id="baseHint" role="status" aria-live="polite"></p>
          <div class="geoPrivacy">${I(venue?"pin":"lock")}<span>${venue?"O local ficará visível na página da festa.":"Só você vê o ponto exato no MOVA."}</span></div>
          <button class="btn hot" id="applyBase">${venue?"Confirmar local":onboarding?"Confirmar bairro":"Salvar bairro"}</button>
          <button id="clearBase" hidden>Remover localização</button>
        </div>`);
        const panel=$("#baseEditor").closest(".sheet");
        panel.classList.add("addressSheet");
        panel.querySelector(".h2").insertAdjacentHTML("beforeend",`<small>${esc(city)}</small>`);
        const viewport=window.visualViewport;
        if(viewport){
          const resize=()=>{
            if(!panel.isConnected)return;
            const room=Math.max(180,viewport.height+viewport.offsetTop-12);
            panel.style.setProperty("--keyboardRoom",room+"px");
            const gap=Math.max(0,panel.parentElement.getBoundingClientRect().bottom-viewport.height-viewport.offsetTop);
            panel.style.marginBottom=gap+"px";
          };
          resize();viewport.addEventListener("resize",resize);
          const watch=new MutationObserver(()=>{if(!panel.isConnected){viewport.removeEventListener("resize",resize);watch.disconnect()}});
          watch.observe($("#layer"),{childList:true});
        }
        const el=$("#baseEditor"),hint=$("#baseHint"),name=$("#baseName"),address=$("#baseAddress"),frame=$("#pinFrame"),apply=$("#applyBase");
        const say=t=>{hint.textContent=t;$("#clearBase").hidden=!point};
        const search=$("#geoSearch");
        name.oninput=()=>{if(!map && point && point.lat===source.lat && point.lng===source.lng){point=null;say("Local alterado. Use a localização atual para marcar um novo ponto.")}};
        const openMaps=()=>window.open("https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(address.value.trim()?address.value.trim()+", "+city+", Brasil":name.value+", "+city+", Brasil"),"_blank","noopener,noreferrer");
        $("#baseExternal").onclick=openMaps;
        function fallback(){
          serial++;apply.disabled=false;map=geo=null;frame.hidden=true;
          search.hidden=true;address.value="";say("");
        }
        el.addEventListener("maperror",fallback);
        async function lookup(request,center){
          const seq=++serial;
          const prev=name.value;
          say("Localizando…");apply.disabled=true;
          try{
            const {results}=await geo.geocode(request);
            if(seq!==serial||!el.isConnected)return;
            const result=results[0];
            if(!result)throw Error();
            const parts=result.address_components;
            const get=t=>parts.find(p=>p.types.includes(t))?.long_name;
            const district=get("neighborhood")||get("sublocality_level_1")||get("sublocality");
            if(center){point=result.geometry.location.toJSON();map.setCenter(point);map.setZoom(16)}
            if(venue){if(!name.value)name.value=result.formatted_address.slice(0,40)}else if(name.value===prev)name.value=district||"";
            say(result.formatted_address+" · Confira o local e ajuste o ponto.");
          }catch{if(seq===serial)say(center?"Endereço não encontrado. Confira a busca ou marque no mapa.":"Ponto marcado. Confira o nome do bairro.")}
          finally{if(seq===serial)apply.disabled=false}
        }
        function mark(p){
          point=p;
          if(map){map.setCenter(p);lookup({location:p},false)}
          else say("Ponto marcado. Confira o local antes de confirmar.");
        }
        $("#findBase").onclick=()=>{
          if(!geo)return openMaps();
          if(!address.value.trim())return address.focus();
          lookup({address:address.value.trim()+", "+city,componentRestrictions:{country:"BR"}},true);
        };
        address.onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();$("#findBase").click()}};
        $("#baseGPS").onclick=()=>{
          if(!navigator.geolocation)return say("Localização indisponível. Use a busca.");
          say("Buscando sua localização…");
          const seq=++serial;apply.disabled=false;
          navigator.geolocation.getCurrentPosition(p=>{if(el.isConnected&&seq===serial)mark({lat:p.coords.latitude,lng:p.coords.longitude})},()=>{if(seq===serial)say("Localização indisponível. Digite o endereço.")},{timeout:10000});
        };
        $("#clearBase").onclick=()=>{serial++;point=null;address.value="";apply.disabled=false;say("Confirme para remover o ponto exato.")};
        apply.onclick=async()=>{
          const patch={city,bairro:name.value.trim(),lat:point?.lat??null,lng:point?.lng??null};
          if(!patch.bairro&&(point||venue||!source.bairro)){name.focus();return say(venue?"Digite o nome do local.":"Digite o nome do bairro.")}
          
          apply.disabled=true;
          try{
            if(venue){
              Object.assign(S.draft,{lat:patch.lat,lng:patch.lng,place:patch.bairro,markedPlace:patch.bairro,markedCity:city});
              closeSheet();render("");return;
            }
            if(onboarding)Object.assign(S.user,patch);
            else{
              if(!sbOn())throw Error();
              const r=await api.profile.update(patch);
              if(!r.ok)throw Error();
            }
            if(!el.isConnected)return;
            closeSheet();render("");if(!venue&&!onboarding)toast("Bairro atualizado.");
          }catch{say("Não foi possível salvar. Tente novamente.");apply.disabled=false}
        };
        if(venue)address.value=S.draft.place||"";
        if(!configured)return fallback();
        say("Carregando Google Maps…");
        const timeout=setTimeout(()=>{if(el.isConnected&&!map)fallback()},12000);
        try{
          const gm=await loadBaseMaps();
          if(!el.isConnected)return;
          const [lat,lng]=CITY_COORDS[city]||CITY_COORDS.Salvador;
          search.hidden=false;frame.hidden=false;
          map=new gm.Map($("#baseMap"),{center:point||{lat,lng},zoom:point?16:12,disableDefaultUI:true,zoomControl:true,gestureHandling:"greedy",clickableIcons:false});
          geo=new gm.Geocoder();
          map.addListener("click",e=>{if(e.latLng)mark(e.latLng.toJSON())});
          map.addListener("dragend",()=>mark(map.getCenter().toJSON()));
          say("Toque ou arraste o mapa para marcar o local.");
        }catch{fallback()}finally{clearTimeout(timeout)}
      };
      document.addEventListener("change",e=>{
        if(e.target.id==="obCity" && e.target.value!==S.user.city){
          Object.assign(S.user,{city:e.target.value,bairro:"",lat:null,lng:null});render("");
        }
      });
      function citySpots(list){
        const groups=new Map();
        for(const e of list){
          if(e.online)continue;
          const [lat,lng]=coordsOf(e);
          if(!Number.isFinite(lat)||!Number.isFinite(lng))continue;
          const key=lat.toFixed(5)+","+lng.toFixed(5);
          const approximate=!Number.isFinite(e.lat)||!Number.isFinite(e.lng)||[...Object.values(PLACE_COORDS),...Object.values(CITY_COORDS)].some(p=>p[0]===lat&&p[1]===lng);
          if(!groups.has(key))groups.set(key,{lat,lng,events:[],approximate});
          groups.get(key).events.push(e);
        }
        return [...groups.values()];
      }
      function cityViewMap(list){
        const spots=citySpots(list);
        const fallback=spots.length?mapHTML(spots.map(g=>g.events[0]),"Mapa de "+S.user.city):"";
        return `<div id="citySurface" class="col"><div id="cityGoogle" hidden aria-label="Mapa de eventos"></div><div id="simpleCity">${fallback}</div>
          <p class="small mute" id="spotInfo" hidden></p></div>`;
      }
      async function attachCityMap(){
        const surface=$("#citySurface");
        if(!surface)return;
        const city=S.user.city;
        const groups=citySpots(publicEvents().filter(e=>e.city===city));
        const box=$("#cityGoogle"),simple=$("#simpleCity"),info=$("#spotInfo");
        function showGroup(g){
          if(g.events.length===1)return A.openEvent(g.events[0].id);
          sheet("Festas neste ponto",`<div class="col">${g.events.map(e=>`<button class="card tap col" style="padding:14px;text-align:left" data-a="openEvent:${e.id}"><b>${esc(e.name)}</b><span class="small mute">${fmtDate(e.date)} · ${esc(e.place)}</span></button>`).join("")}</div>`);
        }
        simple.querySelectorAll(".pin").forEach((pin,i)=>{
          const g=groups[i];
          if(g.events.length>1){pin.removeAttribute("data-a");pin.textContent=g.events.length+" festas";pin.onclick=()=>showGroup(g)}
        });
        if(!window.MOVA_GOOGLE_MAPS_KEY?.trim())return;
        const fallback=()=>{box.hidden=true;simple.hidden=false;info.hidden=false;info.textContent="Google Maps indisponível. Consulte a agenda abaixo."};
        surface.addEventListener("maperror",fallback);
        try{
          const gm=await loadBaseMaps();
          if(!surface.isConnected)return;
          const [lat,lng]=CITY_COORDS[city]||CITY_COORDS.Salvador;
          box.hidden=false;simple.hidden=true;
          const map=new gm.Map(box,{center:{lat,lng},zoom:12,disableDefaultUI:true,zoomControl:true,gestureHandling:"cooperative",clickableIcons:false});
          const bounds=new gm.LatLngBounds();
          class Spot extends gm.OverlayView{
            constructor(group){
              super();this.pos=new gm.LatLng(group.lat,group.lng);
              const b=this.b=document.createElement("button");
              b.className="partySpot"+(group.approximate?" approx":"");
              b.textContent=group.events.length===1?"●":String(group.events.length);
              b.title=group.events.map(e=>e.name).join(" · ")+(group.approximate?" (aproximado)":"");
              b.setAttribute("aria-label",b.title);
              b.onclick=()=>showGroup(group);
              gm.OverlayView.preventMapHitsAndGesturesFrom(b);
              this.setMap(map);
            }
            onAdd(){this.getPanes().overlayMouseTarget.append(this.b)}
            draw(){const p=this.getProjection().fromLatLngToDivPixel(this.pos);if(p){this.b.style.left=p.x+"px";this.b.style.top=p.y+"px"}}
            onRemove(){this.b.remove()}
          }
          for(const g of groups){bounds.extend({lat:g.lat,lng:g.lng});new Spot(g)}
          if(groups.length===1)map.setCenter(bounds.getCenter());
          if(groups.length>1)map.fitBounds(bounds,46);
          info.hidden=false;info.textContent=groups.length?"Toque em um ponto para ver as festas."+(groups.some(g=>g.approximate)?" Contorno tracejado indica local aproximado.":""):"Nenhuma festa presencial nesta cidade.";
        }catch{fallback()}
      }




      A.obStyle = (s) => {
        toggleIn(S.user.styles, s);
        render();
      };
      A.obSkip = () => {
        S.user.onboarded = true;
        S.explore.city = S.user.city;
        go("home");
        toast("Sem problema — dá pra ajustar cidade e estilos no perfil depois");
      };
      A.obDone = () => {
        S.user.city = document.getElementById("obCity").value;
        S.explore.city = S.user.city;
        S.user.onboarded = true;
        const p = S.pendingHash;
        S.pendingHash = null;
        if (p) {
          location.hash = p;
          if (applyHash()) return;
        }
        go("home");
        cheer("Pronto! Festas de " + S.user.city + " pra você ");
      };

      /* agenda viva + mapa com geografia coerente */
      const mapHTML = (list, label) => {
        if (!list.length) return "";
        const pts = list.map((e) => coordsOf(e));
        const lats = pts.map((p) => p[0]),
          lngs = pts.map((p) => p[1]);
        const mnA = Math.min(...lats),
          mxA = Math.max(...lats),
          mnO = Math.min(...lngs),
          mxO = Math.max(...lngs);
        const pos = (e) => {
          const [la, lo] = coordsOf(e);
          const x = mxO === mnO ? 50 : 12 + (88 * (lo - mnO)) / (mxO - mnO);
          const y = mxA === mnA ? 45 : 82 - (64 * (la - mnA)) / (mxA - mnA);
          return `left:${x}%;top:${y}%`;
        };
        return `<div class="mapbox">${list.map((e) => `<button class="pin" style="${pos(e)}" data-a="openEvent:${e.id}" aria-label="${esc(e.name)}, ${esc(e.place)}, a ${distKm(e).toFixed(1)} km">${I("pin")} ${esc(e.place)} · ${distKm(e).toFixed(1)}km</button>`).join("")}
 <span class="tag grey" style="position:absolute;left:12px;bottom:12px">${esc(label)} · posições aproximadas por bairro</span></div>`;
      };
      function sectionError(msg){
        return `<div class="api-state" role="alert"><b>${esc(msg)}</b><button class="btn ghost sm" data-a="retryData">Tentar de novo</button></div>`;
      }
      V.home = () => {
        if (sectionPending("home")) return `${topBar()}${skeletonHTML("Carregando festas")}`;
        const pub = publicEvents();
        const byCat = S.homeCat === "Todas" ? pub : pub.filter((e) => e.cat === S.homeCat);
        const pop = [...byCat].sort((a, b) => b.n - a.n);
        const rec = byCat.filter((e) => e.styles.some((s) => S.user.styles.includes(s)));
        const near = [...byCat].sort((a, b) => distKm(a) - distKm(b));
        const ending = byCat.filter((e) => e.lots.some((l) => l.stock - l.sold < l.stock * 0.15));
        const free = byCat.filter((e) => minPrice(e) === 0);
        const followed = byCat.filter((e) => api.follows.isOrg(e.org));
        const stories = api.stories.list();
        const storyGroups = [];
        const seenStoryUsers = new Set();
        stories.forEach((st, i) => {
          const key = st.user || st.who;
          if (seenStoryUsers.has(key)) return;
          seenStoryUsers.add(key);
          storyGroups.push({ st, i });
        });
        return `${topBar()}
 <button class="card tap row" data-a="go:explore" style="padding:14px 16px">${I("search")}<span class="mute grow">Buscar festa, artista, local, cidade…</span>${I("compass")}</button>


 <div class="stories">${storyGroups.map(({ st, i }) => `<button class="story-b" data-a="story:${i}"><span class="ring-s"><img ${movaMediaAttrs(st.photo || scene(i + 4, 160, 160))} alt="Story de ${esc(st.who)}"></span>${esc(st.who.split(" ")[0])}</button>`).join("")}
 <button class="story-b" data-a="newStory"><span class="ring-s mine"><img src="${scene(21, 160, 160)}" alt=""><i>+</i></span>Seu story</button></div>


 ${chipsRow(["Todas", ...CATS], S.homeCat, "homeCat")}
 ${S.eventsUnavailable ? sectionError("A agenda não carregou.") : byCat.length ? agendaHTML(byCat) : emptyBox("party", "A agenda de " + esc(S.user.city) + " está sendo montada. Veja as próximas da semana ou seja quem começa.", `<button class="btn hot sm" data-a="nav:create">Criar evento</button>`)}
 ${pop.length ? `<div class="col"><h2 class="h2">Em destaque</h2>${eventCard(pop[0])}</div>` : ""}
 ${rec.length ? `<div class="col"><h2 class="h2">Pra você</h2><p class="small mute">Porque você curte ${esc(S.user.styles.join(" e ").toLowerCase())}.</p>${rec.slice(0, 3).map(eventRow).join("")}</div>` : ""}
 ${
   near.length
     ? `<div class="col"><h2 class="h2">Perto de ${esc(S.user.bairro || S.user.city)}</h2>${near
         .slice(0, 3)
         .map((e) => eventRow(e))
         .join("")}</div>`
     : ""
 }
 ${followed.length ? `<div class="col"><h2 class="h2">De quem você segue</h2>${followed.map(eventRow).join("")}</div>` : ""}
 ${ending.length ? `<div class="col"><h2 class="h2"> Ingressos acabando</h2>${ending.map(eventRow).join("")}</div>` : ""}
 ${free.length ? `<div class="col"><h2 class="h2">Grátis pra ir</h2>${free.map(eventRow).join("")}</div>` : ""}
 <button class="plan-cta" data-a="go:plans">${IC("spark")}<span><b>Organiza festa?</b><small>Veja limites mensais e planos</small></span><span class="go">→</span></button>`;
      };
      V.city = () => {
        const l = publicEvents().filter((e) => e.city === S.user.city);
        return `${topBar("Cidade")}<h1 class="h1">Na sua cidade</h1>
 <label class="fl">Cidade<select id="citysel">${CITIES.map((c) => `<option ${c === S.user.city ? "selected" : ""}>${c}</option>`).join("")}</select></label>
 ${baseButton()}
 <button class="card tap row" data-a="go:explore" style="padding:14px 16px">${I("search")}<span class="mute grow">Explorar com busca e filtros em ${esc(S.user.city)}…</span>${I("compass")}</button>
 ${sectionPending("city") ? skeletonHTML("Carregando festas em " + S.user.city) : ""}
 ${
   sectionPending("city")
     ? ""
     : l.length
     ? cityViewMap(l) +
       `<p class="small mute">${l.length} festa(s) futura(s) em ${esc(S.user.city)} · distância a partir de ${esc(S.user.bairro || "centro")}</p>` +
       agendaHTML(l)
     : cityViewMap(l) + emptyBox(
         "party",
         "Cidade quietinha: nenhuma festa hoje ou futura em " + esc(S.user.city) + ". Que tal ser quem começa?",
         `<button class="btn hot sm" data-a="nav:create">Criar evento</button>`,
       )
 }`;
      };
      V.explore = () => {
        if (sectionPending("explore")) return `${topBar("Explorar")}${skeletonHTML("Carregando festas")}`;
        const x = S.explore;
        let list = publicEvents();
        if (x.q) {
          const q = norm(x.q);
          list = list.filter((e) =>
            norm(
              [e.name, e.org, e.place, e.city, e.cat, e.lineup, e.styles.join(" "), e.about].join(" "),
            ).includes(q),
          );
        }
        if (x.city !== "Todas") list = list.filter((e) => e.city === x.city);
        if (x.cat !== "Todas") list = list.filter((e) => e.cat === x.cat);
        if (x.tonight || x.when === "Hoje") list = list.filter((e) => daysLeft(e.date) === 0);
        if (x.when === "Esta semana") list = list.filter((e) => daysLeft(e.date) <= 7);
        if (x.when === "Este mês") list = list.filter((e) => daysLeft(e.date) <= 31);
        if (x.price === "Grátis") list = list.filter((e) => activeMinPrice(e) === 0);
        else if (x.price === "Até R$ 30") list = list.filter((e) => activeMinPrice(e) <= 30);
        else if (x.price === "Até R$ 50") list = list.filter((e) => activeMinPrice(e) <= 50);
        else if (x.price === "Até R$ 100") list = list.filter((e) => activeMinPrice(e) <= 100);
        else if (x.price === "Pago") list = list.filter((e) => activeMinPrice(e) > 0);
        if (x.age !== "Todas") list = list.filter((e) => e.age === x.age);
        if (x.avail === "Com vagas") list = list.filter((e) => e.n < e.cap);
        if (x.avail === "Esgotando") list = list.filter((e) => e.n / e.cap > 0.8);
        if (x.parking) list = list.filter((e) => e.parking); // só quem o organizador marcou
        if (x.dist === 999) list = list.filter((e) => distKm(e) >= 10);
        else if (x.dist && x.dist > 0) list = list.filter((e) => distKm(e) <= x.dist);
        if (x.sort === "Popularidade") list.sort((a, b) => b.n - a.n);
        if (x.sort === "Data") list.sort((a, b) => daysLeft(a.date) - daysLeft(b.date));
        if (x.sort === "Menor preço") list.sort((a, b) => activeMinPrice(a) - activeMinPrice(b));
        if (x.sort === "Distância") list.sort((a, b) => distKm(a) - distKm(b));
        const body = !list.length
          ? emptyBox(
              "search",
              "Nenhuma festa com esses filtros. Limpe os filtros ou veja festas próximas na cidade.",
              `<button class="btn hot sm" data-a="clearExplore">Limpar filtros</button>`,
            )
          : x.view === "lista"
            ? agendaHTML(list)
            : x.view === "mapa"
              ? mapHTML(list, "Mapa · " + x.city) + agendaHTML(list.slice(0, 6))
              : list.map(eventCard).join("");
        return `${topBar("Explorar")}
 <div class="row"><span class="grow"><input type="text" id="exQ" placeholder="Evento, artista, organizador, local…" value="${esc(x.q)}" aria-label="Buscar festas"></span><button class="ic" data-a="doSearch" aria-label="Buscar">${I("search")}</button></div>
 <div class="seg">${[
   ["cards", "Cards"],
   ["lista", "Lista"],
   ["mapa", "Mapa"],
 ]
   .map(([v, l]) => `<button aria-pressed="${x.view === v}" data-a="exView:${v}">${l}</button>`)
   .join("")}</div>
 <button class="btn ghost" data-a="exploreFilters">${I("gear")}Filtros · ${esc(x.city)} · ${esc(x.when)} · ${esc(x.price || "Qualquer preço")} · ${x.dist === 999 ? "10 km ou mais" : (x.dist ? "até " + x.dist + " km" : "qualquer distância")}${x.parking ? " · estacionamento" : ""}</button>
 ${chipsRow(["Todas", ...CATS], x.cat, "exCat")}
 <p class="small mute">${list.length} festa(s) futura(s) · ordenado por ${esc(x.sort.toLowerCase())} · ${distReferenceText()}</p>${body}`;
      };
      const _filters = A.exploreFilters;
            A.exploreFilters = () => {
        _filters();
        const sh = $(".sheet");
        if (sh)
          sh.insertAdjacentHTML(
            "beforeend",
            `<label class="row small"><input type="checkbox" id="fTonight" style="width:auto" ${S.explore.tonight ? "checked" : ""}> Só hoje à noite</label>
  <label class="row small"><input type="checkbox" id="fParking" style="width:auto" ${S.explore.parking ? "checked" : ""}> Só com estacionamento (marcado pelo organizador)</label>`,
          );
      };
      const _applyFilters = A.applyFilters;
      A.applyFilters = () => {
        const t = document.getElementById("fTonight");
        if (t) S.explore.tonight = t.checked;
        const pk = document.getElementById("fParking");
        if (pk) S.explore.parking = pk.checked;
        _applyFilters();
      };
      A.clearExplore = () => {
        S.explore = {
          q: "",
          city: S.user.city,
          cat: "Todas",
          when: "Tudo",
          price: "Qualquer preço",
          max: 10000,
          age: "Todas",
          avail: "Todos",
          sort: "Popularidade",
          view: "cards",
          dist: 0,
          tonight: false,
          parking: false,
        };
        closeSheet();
        render();
      };
      let searchT;
      document.addEventListener("input", (e) => {
        if (e.target.id !== "exQ") return;
        clearTimeout(searchT);
        searchT = setTimeout(() => {
          S.explore.q = e.target.value;
          render();
          const i = document.getElementById("exQ");
          if (i) {
            i.focus();
            i.setSelectionRange(i.value.length, i.value.length);
          }
        }, 260);
      });
      // Wizard: habilita/desabilita o Continuar conforme o passo fica válido.
      document.addEventListener("input", (e) => {
        if (!S.draft || S.route !== "create" || !e.target.closest || !e.target.closest(".wiz")) return;
        readDraft();
        const btn = document.querySelector('.wiz [data-a="next"]');
        if (btn) {
          const step = Math.min(5, Math.max(1, S.draft.step || 1));
          btn.disabled = !draftStepValid(Object.assign({}, S.draft, { step }));
        }
      });

      /* "Quem vai" entre amigos: só contas que a pessoa segue e confirmaram. */
      function friendsGoingHTML(e) {
        if (!S.logged || !sbOn()) return "";
        const st = (S.friendsGoing || {})[e.id];
        if (!st || !st.loaded || !st.list || !st.list.length) return "";
        const n = st.list.length;
        const nomes = st.list
          .map((p) => `<span class="row" style="gap:6px">${av(p.name, "sm")}<span class="small"><b>${esc(p.name)}</b>${p.user ? ` <span class="mute">@${esc(p.user)}</span>` : ""}</span></span>`)
          .join("");
        return `<div class="card col"><h3 class="h3">${n} ${n === 1 ? "amigo vai" : "amigos vão"}</h3><div class="row wrap">${nomes}</div><p class="small mute">Você só vê amigos mútuos confirmados. A lista completa de confirmados continua privada.</p></div>`;
      }
      function ensureFriendsGoing(id) {
        if (!sbOn() || !S.logged || !S.user.id) return;
        if (!S.friendsGoing) S.friendsGoing = {};
        const st = S.friendsGoing[id];
        if (st && (st.loading || st.loaded)) return;
        S.friendsGoing[id] = { loading: true, loaded: false, list: [] };
        (async () => {
          try {
            const c = sbNow();
            const r = await safeQ(c.rpc("confirmados_que_sigo", { p_festa_id: id }), null);
            if (r.error) {
              S.friendsGoing[id] = { loading: false, loaded: true, list: [], unavailable: true };
            } else {
              const rows = Array.isArray(r.data) ? r.data : [];
              S.friendsGoing[id] = {
                loading: false, loaded: true,
                list: rows.map((p) => ({ id: p.usuario_id || p.id, name: p.nome || p.name || "Pessoa", user: p.username || p.user || "", photo: p.foto_url || "" })),
              };
            }
          } catch (err) {
            S.friendsGoing[id] = { loading: false, loaded: true, list: [], unavailable: true };
          }
          if (S.route === "event" && String(S.params.id) === String(id)) {
            try { render(); } catch (err) {}
          }
        })();
      }
      /* página do evento: concierge, fonte, link, organizador público */
      V.event = () => {
        const e = ev(S.params.id);
        if (!e) return emptyBox("", "Evento não encontrado.");
        let html = eventBase();
        if (typeof daysLeft === "function" && daysLeft(e.date) < 0) {
          html = `<div class="card col"><span class="tag grey">Já aconteceu</span><p class="small mute">Este evento já passou, mas a página continua disponível.</p></div>` + html;
        }
        ensureFriendsGoing(e.id);
        const banner = e.concierge
          ? `<div class="card col" style="border:1px dashed var(--hot)"><b>Cadastrado pela MOVA</b>
  <p class="small mute">Página criada pela equipe MOVA a partir de informação pública${e.source ? ` · fonte: <a href="${esc(e.source)}" target="_blank" rel="noopener" class="hot-t">${esc(e.source)}</a>` : ""}. Ainda não é o canal oficial da festa — sem parceria implícita.</p>
   ${e.source ? `<button class="btn ghost sm" data-a="openExternal:${esc(e.source)}">${I("link")} Ver no site oficial</button>` : ""}
  <p class="small"><span class="tag ${e.concierge.status === "transferida" ? "" : "warn"}">${esc(e.concierge.status)}</span></p>
  ${e.concierge.status !== "transferida" ? `<button class="btn ghost" data-a="claimInfo:${e.id}">É sua festa? Assuma esta página</button>` : ""}</div>`
          : "";
        const extra = `<div class="card col"><h3 class="h3">Compartilhar esta festa</h3>
  <p class="small mute" style="word-break:break-all">${esc(eventURL(e))}</p>
  <div class="grid2"><button class="btn ghost" data-a="copyEventLink:${e.id}">${I("link")}Copiar link</button>
  <button class="btn ghost" data-a="shareEvent:${e.id}">${I("share")}Compartilhar</button></div>
  ${e.lineup ? `<p><b>Line-up:</b> <span class="mute">${esc(e.lineup)}</span></p>` : ""}
  <p><b>Distância:</b> <span class="mute">≈ ${distKm(e).toFixed(1)} km · estimativa por bairro</span></p>
  <button class="btn ghost" data-a="openOrgPublic:${esc(e.org)}">Ver página de ${esc(e.org)}</button></div>`;
        return html.replace('</div>\n <div class="row wrap">', "</div>" + banner + '<div class="row wrap">') + friendsGoingHTML(e) + extra;
      };
      A.copyEventLink = (id) => {
        const e = ev(id);
        if (!e) return;
        const u = eventURL(e);
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(u).then(() => toast("Link copiado"), () => showShareSheet(e, u));
        } else showShareSheet(e, u);
      };
      function showShareSheet(e, u) {
        sheet(
          "Compartilhar festa",
          `<p class="small mute" style="word-break:break-all">${esc(u)}</p><button class="btn hot" data-a="copyEventLink:${e.id}">${I("link")}Copiar link</button><button class="btn ghost" data-a="close">Fechar</button>`,
        );
      }
      A.shareEvent = async (id) => {
        const e = ev(id);
        if (!e) return;
        const u = eventURL(e);
        const txt = "Vem comigo para " + e.name + "! " + fmtDate(e.date) + " · " + e.place + ", " + e.city + ".";
        if (navigator.share) {
          try {
            await navigator.share({ title: "MOVA · " + e.name, text: txt, url: u });
            return;
          } catch (err) {
            if (err && err.name === "AbortError") return;
          }
        }
        // Reserva: copiar o link. Sem clipboard, mostra o link para copiar à mão.
        if (navigator.clipboard && navigator.clipboard.writeText) {
          try {
            await navigator.clipboard.writeText(u);
            toast("Link copiado. Cole na conversa!");
            return;
          } catch (err) {}
        }
        showShareSheet(e, u);
      };
      A.openDirections = (id) => {
        const e = ev(id);
        const u = directionsURL(e);
        if (!u) return toast("Esta festa ainda não tem endereço para rota.");
        window.open(u, "_blank", "noopener");
      };
      V.orgPublic = () => {
        const name = S.params.org;
        const evs = S.events.filter((e) => e.org === name);
        const future = evs.filter((e) => e.status === "Publicado" && isFuture(e));
        const past = evs.filter((e) => !isFuture(e));
        const following = api.follows.isOrg(name);
        const org = S.orgs.find((o) => o.name === name);
        const ref = evs[0] || {};
        const logo = (org && org.logo) || ref.orgLogo || "";
        const cover = (org && org.capa) || ref.orgCover || "";
        const about = (org && (org.descricao || org.about)) || ref.orgAbout || ref.orgAboutText || "";
        const cat = (org && org.cat) || ref.orgCat || "";
        const city = (org && (org.city || "")) || ref.orgCity || ref.city || "";
        const verified = !!((org && org.verified) || evs.some((e) => e.orgVerified || e.verified));
        const publicContact = (evs.find((e) => e.contact) || {}).contact || "";
        const coverHTML = `<div class="cover" style="min-height:150px;background:radial-gradient(circle at 80% 20%,#123524,transparent 45%),linear-gradient(145deg,#101a14,#050806)">${cover ? `<img class="ph" src="${esc(cover)}" alt="">` : `<span class="em" aria-hidden="true">${I("party")}</span>`}</div>`;
        const avatar = logo
          ? `<span class="av lg" style="background:#0c1310;overflow:hidden"><img src="${esc(logo)}" alt="Logo de ${esc(name)}" style="width:100%;height:100%;object-fit:cover"></span>`
          : av(name, "lg");
        return `${backBar("Organizador", `<button class="ic" data-a="shareOrg:${esc(name)}" aria-label="Compartilhar página do organizador">${I("share")}</button>`)}
 <div class="card col" style="padding:0;overflow:hidden;gap:0">${coverHTML}
 <div class="col" style="padding:16px;align-items:center;text-align:center;gap:8px;margin-top:-34px">${avatar}
 <div><h1 class="h2">${esc(name)}</h1>
 <p style="margin-top:6px">${verified ? `<span class="tag">${I("check")} Empresa verificada</span>` : `<span class="tag grey">Organização</span>`}</p>
 <p class="small mute">${[cat, city].filter(Boolean).map(esc).join(" · ")}${cat || city ? " · " : ""}${future.length} festa(s) futura(s)</p></div>
 ${about ? `<p class="mute">${esc(about)}</p>` : ""}
 <p class="small mute" style="word-break:break-all">${esc(orgURL(name))}</p>
 <div class="grid2" style="width:100%"><button class="btn ${following ? "ghost" : "hot"}" data-a="followOrg:${esc(name)}">${following ? "Seguindo" : "Seguir"}</button>
 <button class="btn ghost" data-a="shareOrg:${esc(name)}">${I("share")}Compartilhar</button></div></div></div>
 <div class="col"><h2 class="h2">Próximas festas</h2>${future.length ? agendaHTML(future) : emptyBox("party", "Nenhuma festa futura anunciada.")}</div>
 ${past.length ? `<div class="col"><h2 class="h2">Festas passadas</h2>${past.map(eventRow).join("")}</div>` : ""}
 ${publicContact ? `<div class="card col"><h3 class="h3">Contato público</h3><p class="mute">${esc(publicContact)}</p></div>` : ""}`;
      };
      A.openOrgPublic = (name) => go("orgPublic", { org: name });
      A.copyOrgLink = (name) => {
        const u = orgURL(name);
        if (navigator.clipboard && navigator.clipboard.writeText)
          navigator.clipboard.writeText(u).then(() => toast("Link do organizador copiado"), () => sheet("Compartilhar organizador", `<p class="small mute" style="word-break:break-all">${esc(u)}</p><button class="btn ghost" data-a="close">Fechar</button>`));
        else sheet("Compartilhar organizador", `<p class="small mute" style="word-break:break-all">${esc(u)}</p><button class="btn ghost" data-a="close">Fechar</button>`);
      };
      A.shareOrg = async (name) => {
        const u = orgURL(name);
        if (navigator.share) {
          try {
            await navigator.share({ title: name + " · MOVA", text: "Veja as festas de " + name + " na MOVA.", url: u });
            return;
          } catch (err) {
            if (err && err.name === "AbortError") return;
          }
        }
        if (navigator.clipboard && navigator.clipboard.writeText) {
          try {
            await navigator.clipboard.writeText(u);
            toast("Link do organizador copiado");
            return;
          } catch (err) {}
        }
        sheet("Compartilhar organizador", `<p class="small mute" style="word-break:break-all">${esc(u)}</p><button class="btn ghost" data-a="close">Fechar</button>`);
      };

      /* RSVP chega ao organizador + ingresso QR + lembrete */
      // [SUPABASE] DB: RSVP = insert/delete confirmados (usuario_id, festa_id) — lista só p/ pessoa e organizador (RLS do schema); público vê só a contagem. Hoje: contador + convidado + ingresso gratuito local na carteira.
      A.toggleGoing = (id) => {
        const e = ev(id);
        if (!e) return;
        // [PAGAMENTO] RSVP gratuito não passa por pagamento; festa com classificação etária pede a data no sheet.
        if (!ageGate(e, () => A.toggleGoing(id))) return;
        if (!once("rsvp:" + id)) return;
        if (api.rsvp.has(id)) {
          api.rsvp.cancel(e, S.user.name);
          save();
          render();
          toast("Presença cancelada e ingresso removido da carteira");
          return;
        }
        api.rsvp.confirm(e, {
          name: S.user.name,
          rsvp: "Confirmado",
          plus: 0,
          vip: false,
          inside: false,
          lot: "RSVP gratuito",
          via: "MOVA",
        });
        const issued = api.tickets.issueRsvp(e, S.user.name);
        track("rsvp_confirmed");
        notifyTo(
          "Eventos",
          "Presença confirmada nesta prévia local em " + e.name + ". Seu ingresso gratuito com QR está na carteira.",
          { route: "event", id: e.id },
        );
        save();
        render();
        loading("Gerando ingresso", 1100);
        cheer("Presença confirmada! Ingresso " + (issued.ticket ? issued.ticket.code : "") + " na carteira.");
      };
      // A.startCheckout (compra) exige idade e confirmação do servidor; ver bloco de recursos que dependem do servidor no fim do script.

      /* [SUPABASE] STORAGE+DB: comprimir imagem e enviar ao bucket stories; inserir story com expira_em de 24h imposto pelo banco. */
      A.newStory = () => {
        sheet(
          "Novo story",
          `<p class="mute">Stories com fotos e expiração automática de 24 horas estarão disponíveis quando o armazenamento seguro for conectado.</p>
 <button class="btn hot" data-a="mediaSoon">Entendi</button>`,
        );
      };
      A.postStoryPhoto = A.postStory = () => A.openStoryComposer();
      A.storyAdvance = (i) => {
        i = +i;
        if (window.__storyTimer) { clearTimeout(window.__storyTimer); window.__storyTimer = null; }
        const list = api.stories.list();
        if (i + 1 < list.length) A.story(i + 1);
        else closeSheet();
      };
      A.story = (i) => {
        i = +i;
        const st = api.stories.list()[+i];
        if (!st) return toast("Este story já expirou");
        const e = st.ev ? ev(st.ev) : null;
        const left = Math.max(0, Math.round((24 * 3600e3 - (Date.now() - (st.ts || Date.now()))) / 3600e3));
        if (window.__storyTimer) { clearTimeout(window.__storyTimer); window.__storyTimer = null; }
        $("#layer").innerHTML = `<div class="shade" data-a="shade"><div class="story-fullscreen" role="dialog" aria-label="Story de ${esc(st.who)}">
          <button class="story-close" data-a="close" aria-label="Fechar">${I("x")}</button>
          <div class="story-progress"><span></span></div>
          ${st.photo ? `<img class="story-media" data-a="storyAdvance:${i}" ${movaMediaAttrs(st.photo)} alt="Story de ${esc(st.who)}">` : `<div class="story-media" data-a="storyAdvance:${i}" style="display:flex;align-items:center;justify-content:center">${I(st.em)}</div>`}
          <div class="story-meta">
            <div class="row" style="color:#fff"><b>${esc(st.who)}</b><span class="small" style="margin-left:8px;opacity:.8">some em ~${left}h</span></div>
            ${st.cap ? `<p class="small" style="color:#fff;opacity:.9;margin:4px 0">${esc(st.cap)}</p>` : ""}
            ${e ? `<button class="btn hot" data-a="openEvent:${e.id}" style="margin-top:8px">Ver ${esc(e.name)}</button>` : ""}
          </div>
                 </div></div>`;
        window.__storyTimer = setTimeout(() => { closeSheet(); window.__storyTimer = null; }, 5000);
      };


      /* notificação navegável */
      // [SUPABASE] DB: marcar notificação lida = update notificacoes.lida; navegação usa alvo salvo. Hoje: flag local.
              A.openNotif = (id) => {
        const n = S.notifs.find((x) => x.id === id);
        if (!n) return;
        api.notifications.markRead(id);
        if (n.target && n.target.route) {
          go(n.target.route, n.target.id ? { id: n.target.id } : {});
        } else render();
      };

      /* validações de evento */
      /* Publicar: valida tudo, respeita limite do plano e só então grava. */
      function publishDraft(status) {
        readDraft();
        const d = S.draft;
        if (status === "Publicado") {
          if (!d.name || d.name.trim().length < 3) {
            toast("Dá um nome pra festa ");
            d.step = 1;
            render();
            return;
          }
          if (!d.place || d.place.trim().length < 2) {
            toast("Informe o local/bairro da festa");
            d.step = 2;
            render();
            return;
          }
          if (!d.date || daysLeft(d.date) < 0) {
            toast("Data no passado não rola ");
            d.step = 2;
            render();
            return;
          }
          if (!(d.cap >= 1 && d.cap <= 100000)) {
            toast("Capacidade fora do razoável");
            d.step = 2;
            render();
            return;
          }
          if (isMinor() && (parseInt(d.age) || 0) >= 18) {
            toast("Conta menor de 18 não organiza festa 18+");
            d.step = 2;
            render();
            return;
          }
          if (!d.editId) {
            const stock = d.lots.reduce((a, l) => a + (+l.stock || 0), 0);
            if (stock > d.cap) {
              toast("Estoque dos lotes (" + stock + ") maior que a capacidade (" + d.cap + ")");
              d.step = 4;
              render();
              return;
            }
            if (d.lots.some((l) => l.price < 0 || l.limit < 1)) {
              toast("Confira preço e limite por pessoa dos lotes");
              d.step = 4;
              render();
              return;
            }
          }
        }
        if (!d.editId && !planLimitCheck(d.recurring ? 2 : 1)) return;
        publishDraftBase(status);
        const e = S.events.find((x) => x.name === d.name);
        if (e && !e.slug) e.slug = slugify(e.name);
      }
      function blankDraft() {
        const d = addDays(todayStr(), 14);
        return {
          step: 1,
          name: "",
          cat: "Festas",
          date: d,
          time: "22:00",
          end: "04:00",
          place: "",
          addr: "",
          city: S.user.city,
          online: false,
          cap: 200,
          age: "18+",
          about: "",
          rules: "",
          access: "",
          contact: "",
          visibility: "Público",
          type: "Pago",
          em: "party",
          styles: ["Pop"],
          perks: [],
          img: 5,
          parking: false,
          price: 30,
          lots: [
            {
              id: uid(),
              name: "Pista · 1º lote",
              price: 30,
              stock: 200,
              sold: 0,
              limit: 4,
              from: todayStr(),
              to: d,
            },
          ],
          cancelPolicy: "Reembolso total até 7 dias antes.",
          org: "Você",
          editId: null,
          recurring: false,
        };
      };

      /* LGPD: exportar / excluir conta */
      V.settings = () =>
        settingsBase() + baseButton() +
        `<div class="card col"><h3 class="h3">Seus dados</h3>
 <p class="small mute">Consentimento de termos: ${S.prefs.consentTerms ? "aceito" : "não registrado"} · marketing: ${S.prefs.marketing ? "aceito" : "não"}.</p>
 ${switchRow("consentAnalytics", "Compartilhar métricas de uso", sbOn() ? "Com o seu consentimento, eventos de uso são registrados no servidor para melhorar o app. Sem consentimento, nada é enviado." : "Métricas só ficam neste aparelho nesta prévia; nenhum serviço de analytics está conectado.")}
 <div class="grid2"><button class="btn ghost" data-a="exportMyData"> Exportar meus dados</button>
 <button class="btn danger" data-a="deleteAccount">Excluir minha conta</button></div></div>`;
      // [SUPABASE] EDGE FUNCTION: exportar/excluir dados (LGPD) roda no servidor com service_role e apaga auth+storage. Hoje: baixa JSON local / limpa localStorage.
      A.exportMyData = () =>
        download(
          "meus-dados-mova.json",
          JSON.stringify(
            { user: S.user, prefs: S.prefs, tickets: S.tickets, going: S.going, saved: S.saved },
            null,
            2,
          ),
          "application/json",
        );
      A.deleteAccount = () =>
        confirmBox(
          "Excluir conta",
          sbOn() ? "A exclusão de conta no servidor será liberada em breve. Nada será apagado agora." : "Isso apaga os dados guardados neste aparelho e volta ao início.",
          "doDeleteAccount",
          "Excluir",
        );
      A.doDeleteAccount = () => {
        localStorage.removeItem("movaBetaStateV4");
        S = emptyState();
        migrate();
        closeSheet();
        S.route = "splash";
        render();
        toast("Dados locais removidos.");
      };

      /* tour não loga visitante */
      const _tour = tour;
      tour = function (i) {
        if (i === 0 && !S.logged) {
          S._tourVisitor = true;
        }
        _tour(i);
        if (S._tourVisitor && i >= SCENES.length) {
          S._tourVisitor = false;
          S.logged = false;
          S.route = "splash";
          render();
        }
      };

      /* =====================================================================
   MÓDULO: CAPA ARRASTÁVEL + GALERIA DA FESTA + LIMITE POR PLANO
   ---------------------------------------------------------------------
   Para o dev de backend (Gustavo): tudo aqui roda local, sem servidor conectado.
   - coverPos {x,y} em % = enquadramento da capa (object-position).
   - media[] = fotos/vídeos da festa (dataURL local ou cena gerada).
   - PLAN_LIMITS = teto mensal de festas criadas por plano.
   [SUPABASE] STORAGE: capa no bucket `capas`, galeria no bucket
     `festas-media` (policies: só organizador escreve na pasta da festa).
   [SUPABASE] DB: festas.capa_posicao_x/y + tabela festa_midias
     (festa_id, tipo foto|video, url, ordem). Hoje: e.coverPos/e.media.
   [BACKEND] Vídeo real pede transcodificação/streaming (ex.: Mux ou
     Cloudflare Stream) — não servir MP4 cru do Storage em produção.
   [SUPABASE] DB: trigger/RPC ao inserir public.festas conta a cota mensal do dono.
     Regra: criar conta festa (rascunho incluso); excluir não devolve cota;
     cada ocorrência recorrente consome uma; festa transferida por claim não consome.
     Hoje: livro-caixa local, sem decremento em exclusão; o trigger será a trava definitiva.
   ===================================================================== */
      const PLAN_LIMITS = { Starter: 2, Pro: 8, Business: 25, Enterprise: Infinity };
      // O ledger mensal é independente da lista de eventos, por isso exclusão não estorna cota.
      const monthlyMine = () => {
        const key = S.user.id + ":" + todayStr().slice(0, 7);
        const created = S.events.filter(
          (event) => event.ownerId === S.user.id && event.createdBy === S.user.id && !event.claimed && event.createdAt && event.createdAt.slice(0, 7) === todayStr().slice(0, 7),
        ).length;
        return Array.from({ length: api.quota.ensure(S.user.id, created) });
      };
      const planLimit = () => PLAN_LIMITS[S.user.plan] ?? 2;
      function planLimitCheck(extra = 1) {
        const lim = planLimit(),
          used = monthlyMine().length;
        if (used + extra <= lim) return true;
        // [PAGAMENTO] Upgrade real = checkout de assinatura (Mercado Pago/Stripe) + webhook atualiza assinaturas.plano.
        sheet(
          "Limite do plano " + S.user.plan,
          `<div class="col" style="align-items:center;text-align:center">${mascot(72)}
   <p class="mute">Você já criou <b>${used} de ${lim}</b> festas neste mês no plano <b>${esc(S.user.plan)}</b>. Pra criar outra, aguarde o próximo mês ou suba de plano.</p></div>
   <div class="limitbar"><i style="width:${Math.min(100, (used / lim) * 100)}%"></i></div>
   <button class="plan-cta" data-a="closeGoPlans">${IC("spark")}<span><b>Ver planos</b><small>Outros limites e assinaturas em breve</small></span><span class="go">→</span></button>
   <button class="btn ghost" data-a="close">Agora não</button>`,
        );
        return false;
      }
      A.exploreParking = () => {
        S.explore.parking = !S.explore.parking;
        render();
      };
      A.closeGoPlans = () => {
        closeSheet();
        go("plans");
      };
      // Barra de uso do plano na Central (organizer)
      V.organizer = () => {
        if (sectionPending("organizer")) return `${topBar("Central")}${skeletonHTML("Carregando Central")}`;
        const used = monthlyMine().length,
          lim = planLimit();
        const usage = `<div class="card col"><div class="row between"><b>Plano ${esc(S.user.plan)}</b><span class="small mute">${used} de ${lim === Infinity ? "∞" : lim} festas neste mês</span></div>
   <div class="limitbar"><i style="width:${lim === Infinity ? 8 : Math.min(100, (used / lim) * 100)}%"></i></div>
   ${lim !== Infinity && used >= lim ? `<button class="plan-cta" data-a="go:plans">${IC("spark")}<span><b>Limite atingido</b><small>Sobe de plano pra publicar mais festas</small></span><span class="go">→</span></button>` : ""}</div>`;
        return organizerBase().replace(/(<h1[^>]*>.*?<\/h1>)/, "$1" + usage);
      };
      // Trava na criação e na publicação (rascunho também conta: é festa ativa em preparo)
      const _startCreate = A.startCreate;
      A.startCreate = () => {
        if ((!S.draft || S.draft.editId) && !planLimitCheck(1)) return;
        _startCreate();
      };

      // --- Galeria: só exibe mídia enviada; uploads usam Storage quando conectado ---
      function ensureMedia(e) {
        e.coverPos = e.coverPos || { x: 50, y: 50 };
        if (!Array.isArray(e.media)) e.media = [];
        return e.media;
      }
      const mediaSrc = (m) => m.src || "";
      function galleryHTML(e) {
        const media = ensureMedia(e);
        return `<div class="card col" id="galCard"><div class="row between"><h3 class="h3">Fotos e vídeos</h3><span class="small mute">${media.length} mídia(s)</span></div>
   <div class="gal">${media.map((m, i) => `<button class="gitem" data-a="galOpen:${e.id}|${i}" aria-label="Abrir mídia ${i + 1}">${m.src ? m.kind === "video" ? `<video ${movaMediaAttrs(m.src)} muted playsinline preload="metadata"></video>` : `<img ${movaMediaAttrs(m.src)} alt="" loading="lazy">` : I("image")}${m.kind === "video" ? '<span class="vtag">vídeo</span>' : ""}</button>`).join("")}
   ${e.mine ? `<button class="gitem gadd" data-a="uploadEventMedia:${e.id}" aria-label="Adicionar foto ou vídeo">${I("plus")}<span class="small">Adicionar</span></button>` : ""}</div>
   <p class="small mute">${media.length ? "Mídia enviada pelo organizador." : "O organizador ainda não adicionou fotos ou vídeos."} ${e.mine ? "Upload para Storage em breve." : ""}</p></div>`;
      }
      A.galOpen = (raw) => {
        const [id, i] = raw.split("|");
        const e = ev(id);
        const media = ensureMedia(e);
        const m = media[+i];
        if (!m) return;
        // [SUPABASE] STORAGE: URL do bucket festas-media; upload deve comprimir imagens antes de enviar.
        const body =
          m.kind === "video"
            ? m.src
              ? `<video class="lightbox-media" ${movaMediaAttrs(m.src)} controls playsinline></video>`
              : `<div class="postimg" style="background:var(--card);min-height:260px">${I("play")}<span class="tag" style="position:absolute;bottom:12px;left:12px">Mídia indisponível</span></div>`
            : m.src
              ? `<img class="lightbox-media" ${movaMediaAttrs(mediaSrc(m))} alt="Foto da festa ${esc(e.name)}">`
              : `<div class="postimg" style="background:var(--card);min-height:260px">${I("image")}<span class="tag" style="position:absolute;bottom:12px;left:12px">Mídia indisponível</span></div>`;
        sheet(
          "Mídia " + (+i + 1) + " de " + media.length,
          `${body}
   <div class="grid2"><button class="btn ghost" data-a="galOpen:${id}|${(+i - 1 + media.length) % media.length}">Anterior</button>
   <button class="btn ghost" data-a="galOpen:${id}|${(+i + 1) % media.length}">Próxima</button></div>
   ${e.mine ? `<button class="btn danger" data-a="galDel:${id}|${i}">Remover esta mídia</button>` : ""}`,
        );
      };
      A.mediaSoon = () => toast("Upload e armazenamento seguro de mídia: em breve.");
      A.galDel = (raw) => {
        const [id, i] = raw.split("|");
        const e = ev(id);
        ensureMedia(e).splice(+i, 1);
        save();
        closeSheet();
        render();
        toast("Mídia removida");
      };

      // --- Depois de renderizar a página da festa: capa arrastável + galeria ---
      const _render2 = render;
      render = function (dir = "fwd") {
        _render2(dir);
        if (S.route !== "event") return;
        const e = ev(S.params.id);
        if (!e) return;
        ensureMedia(e);
        const cover = document.querySelector(".screen .cover");
        if (cover && !cover.dataset.drag) {
          cover.dataset.drag = "1";
          cover.classList.add("coverwrap");
          const img = cover.querySelector("img.coverimg");
          if (img) {
            img.style.objectPosition = e.coverPos.x + "% " + e.coverPos.y + "%";
          }
          const hint = document.createElement("span");
          hint.className = "coverhint";
          hint.innerHTML = I("move") + "Arraste pra enquadrar";
          cover.appendChild(hint);
          // Arrastar com mouse ou toque (Pointer Events cobrem os dois).
          let drag = null;
          cover.addEventListener("pointerdown", (evnt) => {
            drag = { x: evnt.clientX, y: evnt.clientY, cx: e.coverPos.x, cy: e.coverPos.y };
            cover.setPointerCapture(evnt.pointerId);
          });
          cover.addEventListener("pointermove", (evnt) => {
            if (!drag) return;
            const r = cover.getBoundingClientRect();
            e.coverPos.x = Math.max(0, Math.min(100, drag.cx - ((evnt.clientX - drag.x) / r.width) * 100));
            e.coverPos.y = Math.max(0, Math.min(100, drag.cy - ((evnt.clientY - drag.y) / r.height) * 100));
            if (img) img.style.objectPosition = e.coverPos.x + "% " + e.coverPos.y + "%";
          });
          const end = () => {
            if (!drag) return;
            drag = null;
            save();
            toast("Enquadramento da capa salvo");
          };
          cover.addEventListener("pointerup", end);
          cover.addEventListener("pointercancel", end);
          // Galeria logo abaixo da capa
          const gal = document.createElement("div");
          gal.innerHTML = galleryHTML(e);
          cover.after(gal.firstElementChild);
        }
      };

      /* ===== Telas futuras: uma tela "em breve" única e limpa, sem número falso ===== */
      const soonScreen = (title, text, backLabel = "Voltar", backAction = "back") =>
        `${backBar(title)}<div class="card col"><span class="tag grey">Em breve</span><h2 class="h2">${esc(title)}</h2><p class="mute">${esc(text)}</p><button class="btn ghost" data-a="${backAction}">${esc(backLabel)}</button></div>`;

      V.business = () =>
        soonScreen(
          "MOVA Business",
          "Bilheteria, CRM, relatórios e gestão empresarial serão habilitados depois da integração segura do servidor.",
          "Voltar",
          "back",
        );
      V.plans = () => {
        const cur = S.user.plan || "Starter",
          fee = S.platform.fee,
          price = (v) => brl(v).replace(",00", "");
        const plans = [
          {
            id: "Starter",
            tagline: "Para a sua própria festa ou eventos gratuitos.",
            price: "Grátis",
            note: "R$ 0, sem assinatura",
            limit: "Até 2 festas por mês",
            feats: [
              "Página da festa com capa, galeria e link compartilhável",
              "Ingressos gratuitos, RSVP e convite por link",
              "Lista de participantes com check-in por QR Code",
              `Taxa de ${fee}% sobre ingressos vendidos`,
            ],
          },
          {
            id: "Pro",
            tagline: "Para quem organiza festas todo mês.",
            price: price(S.platform.plans.Pro) + "/mês",
            note: "Assinatura mensal",
            featured: true,
            limit: "Até 8 festas por mês",
            feats: [
              "Tudo do Starter",
              "Lotes pagos, cupons, cortesias e pré-venda",
              "Divulgação com stories e contagem de visualizações",
              "Equipe de coorganizadores com papéis e permissões",
              "Orçamento e despesas por festa",
            ],
          },
          {
            id: "Business",
            tagline: "Para produtoras com várias festas.",
            price: price(S.platform.plans.Business) + "/mês",
            note: "Assinatura mensal",
            limit: "Até 25 festas por mês",
            feats: [
              "Tudo do Pro",
              "Organizações com membros e papéis",
              "Reutilizar a lista de convidados em outra festa",
              "Relatório pós-festa com presença, receita e despesas",
              "MOVA Business: bilheteria, CRM e relatórios — em breve",
            ],
          },
          {
            id: "Enterprise",
            tagline: "Para operações de grande porte.",
            price: "Sob consulta",
            note: "Condições combinadas com o time MOVA",
            limit: "Festas sem limite mensal",
            feats: [
              "Tudo do Business",
              "Taxa negociada para grande volume",
              "Atendimento direto com o time MOVA",
            ],
          },
        ];
        const card = (p) => `<div class="plan-card ${p.featured ? "featured" : ""}">
 <div class="row between"><span class="tag ${p.id === cur ? "" : "grey"}">${p.id === cur ? "Seu plano atual" : esc(p.name)}</span>${p.featured && p.id !== cur ? '<span class="tag hot-t">Recomendado</span>' : ""}</div>
 <h2 class="h2" style="margin-top:10px">${esc(p.name)}</h2>
 <p class="small mute">${esc(p.tagline)}</p>
 <div class="plan-price">${esc(p.price)}</div>
 <p class="small mute">${esc(p.note)}</p>
 <p style="margin:10px 0 12px"><b>${esc(p.limit)}</b></p>
 <ul class="plan-feats">${p.feats.map((f) => `<li>${I("check")}<span>${esc(f)}</span></li>`).join("")}</ul>
 ${
   p.id === cur
     ? '<p class="small mute">Você já está neste plano.</p>'
     : p.id === "Enterprise"
       ? '<button class="btn ghost" data-a="supportNew">Falar com o time</button>'
       : `<button class="btn ghost" data-a="planAsk:${p.id}">Escolher ${esc(p.name)}</button>`
 }
</div>`;
        return `${backBar("Planos e taxas")}
 <h1 class="h1">Planos e taxas</h1>
 <p class="mute">Comece grátis e suba de plano só se precisar de mais festas por mês. Seu plano atual é <b>${esc(cur)}</b>.</p>
 ${plans.map(card).join("")}
 <div class="card col"><h3 class="h3">Como funciona a taxa</h3>
 <p class="small mute">A taxa MOVA é de <b>${fee}%</b> sobre o valor de cada ingresso vendido. Festas gratuitas, RSVP e convites por link não pagam taxa.</p>
 <p class="small mute">Cada festa criada conta na cota do mês, inclusive rascunho. Excluir uma festa não devolve a cota.</p></div>
 <div class="card col"><span class="tag grey">Prévia</span><p class="small mute">Valores de referência para quando o pagamento for conectado. Nesta prévia nenhuma cobrança é feita e o plano não muda até o servidor financeiro confirmar.</p></div>`;
      };
      // [PAGAMENTO] Assinatura real = checkout (Mercado Pago/Stripe) + webhook que atualiza assinaturas.plano. Hoje: só aviso honesto, sem cobrança e sem trocar o plano.
      A.planAsk = (id) => {
        const p = S.platform.plans[id] || 0;
        sheet(
          "Mudar para " + id,
          `<div class="col" style="align-items:center;text-align:center">${mascot(72)}
 <p class="mute">O plano <b>${esc(id)}</b> custa <b>${p ? brl(p) + "/mês" : "sob consulta"}</b> quando a assinatura estiver ativa.</p>
 <p class="small mute">O pagamento ainda não está conectado. Nenhuma cobrança foi feita e seu plano continua <b>${esc(S.user.plan)}</b>.</p></div>
 <button class="btn ghost" data-a="supportNew">Abrir protocolo de atendimento</button>
 <button class="btn ghost" data-a="close">Fechar</button>`,
        );
      };
      V.checkout = () =>
        soonScreen(
          "Ingressos",
          "Pagamentos, disponibilidade de lotes e emissão de ingressos precisam ser confirmados pelo servidor.",
          "Voltar à festa",
          "back",
        );
      V.bizSignup = () =>
        sbOn()
          ? `${backBar("Criar organização")}<div class="col" style="align-items:center;text-align:center">${mascot(84)}
 <h1 class="h1">Criar organização</h1><p class="mute">Sua organização fica ligada à sua conta e você entra como proprietário. Verificação e logo entram depois.</p></div>
 <div class="card col"><label class="fl">Nome da organização<input type="text" id="bzName" placeholder="Ex.: Laje Produções"></label>
 <div class="grid2"><label class="fl">CNPJ<input type="text" id="bzCnpj" placeholder="00.000.000/0001-00"></label><label class="fl">Nome fantasia<input type="text" id="bzFant" placeholder="Laje"></label></div>
 <label class="fl">Categoria de atuação<select id="bzCat">${["Produtora de festas", "Casa de eventos", "Atlética universitária", "Bar / balada", "Festival"].map((c) => `<option>${c}</option>`).join("")}</select></label>
 <div class="grid2"><label class="fl">E-mail comercial<input type="email" id="bzEmail"></label><label class="fl">Telefone comercial<input type="tel" id="bzPhone"></label></div>
 <label class="fl">Endereço<input type="text" id="bzAddr"></label>
 <button class="btn hot" data-a="doBizSignup">Criar organização</button></div>`
          : soonScreen(
              "Cadastro empresarial",
              "A conta Empresa já pode ser criada no cadastro. A criação e verificação de organizações ficará disponível quando o servidor estiver conectado.",
              "Voltar ao perfil",
              "go:profile",
            );
      V.claim = () =>
        soonScreen(
          "Assumir uma festa",
          "Não foi possível verificar este código sem o servidor. Nenhuma transferência foi feita.",
          "Voltar",
          "go:auth",
        );

      /* ===== Admin interno: fila de denúncias, suporte, concierge/claim e auditoria =====
         [SUPABASE] AUTH+DB: Admin exige papel interno (perfis.papel_interno / claim no JWT) e policies próprias; nunca é tipo de cadastro. */
      const ADMIN_TABS = [
        ["denuncias", "Denúncias"],
        ["suporte", "Suporte"],
        ["concierge", "Concierge e claim"],
        ["metricas", "Métricas"],
        ["auditoria", "Auditoria"],
      ];
      const adminBase = () => {
        const tab = ADMIN_TABS.some((t) => t[0] === S.adminTab) ? S.adminTab : "denuncias";
        let body = "";
        if (tab === "denuncias") {
          // [SUPABASE] DB: denuncias + acoes_moderacao (fila de moderação com protocolo). Hoje: fila local neste aparelho.
          const reports = api.reports.list();
          body = `<div class="col"><h3 class="h3">Fila de denúncias</h3>
 ${
   reports.length
     ? reports
         .map(
           (r, i) => `<div class="card col"><p><span class="tag warn">${esc(r.kind)}</span> <b>${esc(r.id)}</b></p>
 <p><b>${esc(r.target)}</b></p><p class="small mute">Motivo: ${esc(r.reason)} · ${esc(r.status)}</p>
 ${r.status === "Pendente" ? `<div class="grid2"><button class="btn ghost" data-a="admReport:${i}|manter">Manter conteúdo</button><button class="btn danger" data-a="admReport:${i}|remover">Remover e registrar</button></div>` : ""}</div>`,
         )
         .join("")
     : emptyBox("shield", "Nenhuma denúncia na fila. Relatos de eventos e publicações aparecem aqui com protocolo.")
 }</div>`;
        }
        if (tab === "suporte") {
          // [SUPABASE] DB: suporte_tickets + mensagens (atendimento interno). Hoje: fila local neste aparelho.
          const tickets = api.support.list();
          body = `<div class="col">${
            tickets.length
              ? tickets
                  .map(
                    (t, i) => `<div class="card col"><p class="row between"><span><b>${esc(t.id)}</b> · ${esc(t.subj)}</span><span class="tag ${t.status === "Resolvido" ? "grey" : t.status === "Aberto" ? "warn" : ""}">${esc(t.status)}</span></p>
 <p class="small mute">${esc(t.who || "Usuário")} · ${esc(t.cat || "Geral")}</p>${t.message ? `<p class="small">${esc(t.message)}</p>` : ""}
 <div class="grid2"><button class="btn ghost" data-a="supportReply:${i}">Responder</button><button class="btn ghost" data-a="supportResolve:${i}">Resolver</button></div></div>`,
                  )
                  .join("")
              : emptyBox("chat", "Nenhum protocolo de suporte na fila.")
          }</div>`;
        }
        if (tab === "concierge") {
          // [SUPABASE] DB: festas(origem='concierge', fonte_url, status_claim) + RPC claim_festa com verificação. Hoje: registro local nesta prévia.
          const list = S.events.filter((e) => e.concierge);
          const wl = api.waitlist.users();
          body = `<div class="card col"><h3 class="h3">Cadastrar festa pública (concierge)</h3>
 <p class="small mute">A MOVA cadastra as maiores festas a partir de informação pública, com fonte, sem fingir parceria. Depois envia o link pra organização assumir e transferir a administração.</p>
 <label class="fl">Nome da festa<input type="text" id="ccName" placeholder="Ex.: Baile da Atlética"></label>
 <div class="grid2"><label class="fl">Data<input type="date" id="ccDate" value="${addDays(todayStr(), 7)}"></label>
 <label class="fl">Horário<input type="time" id="ccTime" value="22:00"></label></div>
 <div class="grid2"><label class="fl">Bairro/local<input type="text" id="ccPlace" placeholder="Rio Vermelho"></label>
 <label class="fl">Cidade<select id="ccCity">${CITIES.map((c) => `<option>${c}</option>`).join("")}</select></label></div>
 <div class="grid2"><label class="fl">Organizador (nome público)<input type="text" id="ccOrg" placeholder="Atlética Central"></label>
 <label class="fl">Preço (R$, 0=grátis)<input type="number" id="ccPrice" value="0" min="0"></label></div>
 <label class="fl">Fonte / link público<input type="url" id="ccSource" placeholder="https://instagram.com/..."></label>
 <label class="fl">Contato do organizador (p/ enviar claim)<input type="text" id="ccContact" placeholder="@instagram ou WhatsApp"></label>
 <label class="fl">Descrição curta<textarea id="ccAbout" placeholder="O que vai rolar, segundo a fonte pública"></textarea></label>
 <button class="btn hot" data-a="conciergeCreate">Cadastrar festa concierge</button></div>
 <div class="col"><h3 class="h3">Festas concierge (${list.length})</h3>
 ${
   list.length
     ? list
         .map(
           (e) => `<div class="card col"><div class="row"><span class="mini-cover"><img src="${scene((+e.id || 1) + 2, 240, 240)}" alt=""></span>
 <span class="grow"><b>${esc(e.name)}</b><br><span class="small mute">${fmtDate(e.date)} · ${esc(e.place)}, ${esc(e.city)} · ${esc(e.org)}</span><br>
 <span class="tag ${e.concierge.status === "transferida" ? "" : "warn"}">${esc(e.concierge.status)}</span>
 <span class="small mute">fonte: ${esc(e.source || "—")}</span></span></div>
 <p class="small mute" style="word-break:break-all">Festa: ${esc(eventURL(e))}<br>${sbOn() ? "O código de claim aparece uma única vez ao gerar o convite (botão Enviar p/ organização)." : "Claim: " + esc(claimURL(e.concierge.code)) + " · código <b>" + esc(e.concierge.code) + "</b>"}</p>
 <div class="grid2">
   <button class="btn ghost" data-a="conciergeSend:${e.id}">${I("send")}Enviar p/ organização</button>
   <button class="btn ghost" data-a="copyClaim:${e.id}">${I("link")}Copiar link de claim</button>
   <button class="btn ghost" data-a="openEvent:${e.id}">Ver página pública</button>
   <button class="btn ghost" data-a="openClaimLink:${e.id}">Abrir link de claim</button>
 </div></div>`,
         )
         .join("")
     : emptyBox("pin", "Nenhuma festa concierge ainda. Cadastre a primeira acima.")
 }</div>
 <div class="card col"><h3 class="h3">Lista de espera de usuários (${wl.length})</h3>
 ${wl.length ? wl.map((u) => `<p class="row between"><span><b>${esc(u.name)}</b> · ${esc(u.city)}</span><span class="small mute">${esc(u.contact)} · ${fmtDate(u.at)}</span></p>`).join("") : '<p class="small mute">Ninguém entrou ainda. O destino do anúncio é o login, com a lista a um toque.</p>'}
 <button class="btn ghost" data-a="exportWaitlist">Exportar lista (CSV)</button></div>
 <p class="small mute">${sbOn() ? "A transferência de administração acontece pela função claim_festa no servidor, com registro em auditoria." : "A transferência de administração no claim exige conta verificada e RPC no servidor; aqui o registro é local."}</p>`;
        }
        if (tab === "metricas") {
          const m = S.adminMetrics || {};
          body = `<div class="card col"><h3 class="h3">Últimos 7 dias</h3>
            <p class="row between"><span>Cadastros concluídos</span><b>${m.cadastros || 0}</b></p>
            <p class="row between"><span>Presenças confirmadas</span><b>${m.presencas || 0}</b></p>
            <p class="row between"><span>Festas ativas</span><b>${m.festas || 0}</b></p>
            <p class="row between"><span>Claims concluídos</span><b>${m.claims || 0}</b></p>
            <button class="btn ghost" data-a="loadAdminMetrics">Atualizar</button></div>`;
        }
        if (tab === "auditoria") {
          // [SUPABASE] DB: audit_log (quem, quando, ação, objeto, justificativa). Hoje: trilha local neste aparelho.
          body = `<div class="card col" style="gap:0">${
            S.audit.length
              ? S.audit
                  .map(
                    (a) => `<div class="menurow"><span class="grow"><b>${esc(a.action)}</b> · ${esc(a.obj)}<br><span class="small mute">${esc(a.who)} · ${esc(a.when)}${a.why ? " · " + esc(a.why) : ""}</span></span></div>`,
                  )
                  .join("")
              : '<p class="small mute" style="padding:12px 0">Nenhuma ação registrada ainda.</p>'
          }</div>
 <p class="small mute">Privilégio mínimo e segregação de funções. Toda ação relevante registra responsável, data, objeto e justificativa.</p>`;
        }
        return `${backBar("MOVA Admin")}<p class="small mute">Área interna da equipe MOVA. Concierge: cadastrar → enviar → claim → transferir.</p>
 ${chipsRow(
   ADMIN_TABS.map((t) => t[1]),
   (ADMIN_TABS.find((t) => t[0] === tab) || [])[1],
   "adminTabLabel",
 )}
 ${body}`;
      };
      function canAdmin(){
        return S.logged && sbOn() && __remoteReady && __authUser?.id===S.user.id && S.user.role==="admin";
      }
      V.admin = () =>
        canAdmin()
          ? adminBase()
          : `${backBar("Área interna")}<div class="card col"><h2 class="h2">Acesso restrito</h2><p class="mute">A administração da MOVA é liberada somente por papel interno verificado no servidor.</p><button class="btn ghost" data-a="go:home">Voltar ao início</button></div>`;
      const _dashView = V.dash;
      V.dash = () => {
        const event = ev(S.params.id);
        if (!event) return emptyBox("", "Evento não encontrado.");
        if (sectionPending("dash")) return `${backBar("Central da Festa")}${skeletonHTML("Carregando Central")}`;

        if(S.dashTab==="financeiro"){
          if(!event.mine)return backBar("Gastos")+emptyBox("","Acesso restrito à equipe da festa.");
          return backBar("Gastos")+`<button class="link" data-a="dashTab:geral">Voltar à Central</button>
          <div class="card col"><span class="mute small">Total de gastos</span><h1 class="h1">${brl(api.expenses.total(event))}</h1>
          <label class="fl">Valor em reais<input inputmode="decimal" id="expVal" placeholder="0,00" maxlength="16"></label>
          <label class="fl">Categoria<select id="expCat">${["Estrutura","Bebidas","Alimentação","Equipe","Atrações","Divulgação","Outros"].map(x=>"<option>"+x+"</option>").join("")}</select></label>
          <label class="fl">Descrição<input id="expDesc" maxlength="120" placeholder="Opcional"></label>
          <button class="btn hot" data-a="addExpense:${event.id}">Registrar gasto</button></div>
          ${event.expenses.map((x,i)=>`<div class="row"><span class="grow">${esc(x.desc)}<br><small class="mute">${esc(x.cat)}</small></span><b>${brl(x.val)}</b><button class="ic" aria-label="Excluir gasto" data-a="askExpense:${event.id}|${i}">${I("x")}</button></div>`).reverse().join("")}`;
        }


        if (S.dashTab === "stats")
          return `${backBar("Central da Festa")}<div class="card col"><span class="tag grey">Em breve</span><h2 class="h2">Métricas</h2><p class="mute">Relatórios de público e previsões serão exibidos quando houver dados reais do servidor.</p><button class="btn ghost" data-a="dashTab:geral">Voltar ao resumo</button></div>`;
        return _dashView();
      };

      /* ===== Login de prévia local =====
         [SUPABASE] ponto exato: auth.signIn (api.auth.signIn) chama supabase.auth.signInWithPassword({ email, password }).
         Hoje: valida e-mail/senha, abre sessão temporária em memória sem guardar a senha e volta ao destino pendente. */
            A.login = (arg, el) => {
        const email = val("loginId"),
          pw = val("loginPw");
        if (!validEmail(email)) {
          releaseBtn(el);
          return toast("Informe um e-mail válido");
        }
        if (pw.length < 6) {
          releaseBtn(el);
          return toast("Informe sua senha (mínimo 6 caracteres)");
        }
        if (!once("login", 1500)) return;

        const res = api.auth.signIn(email, pw);
        if (!res || !res.ok) {
          releaseBtn(el);
          return toast(apiErrorText(res && res.code));
        }
        S.logged = true;
        loading("Entrando", 600);
        afterLogin();
        toast("Sessão de prévia iniciada neste aparelho. A autenticação real entra com o servidor.");
      };
      A.doRecover = () => {
        const id = val("recId");
        if (!validContact(id)) return toast("Informe um e-mail ou telefone válido");
        if (!once("recover", 2500)) return;
        const res = api.auth.resetPassword(id);
        sheet(
          "Recuperação de senha",
          `<p class="mute">${
            res.ok ? "Pedido registrado para <b>" + esc(id) + "</b>." : "Não foi possível registrar o pedido."
          }</p><p class="small mute">A recuperação real (envio de link por e-mail ou código por SMS/WhatsApp) entra quando o serviço de autenticação e mensagens do servidor for conectado. Nenhuma mensagem real foi enviada ainda.</p><button class="btn hot" data-a="go:auth">Voltar ao login</button>`,
        );
        track("password_recovery_requested");
      };
      A.joinUserWaitlist = () => {
        const name = val("wlName"),
          contact = val("wlContact"),
          consent = document.getElementById("wlConsent");
        if (name.length < 2) return toast("Informe seu nome (mínimo 2 letras)");
        if (!validContact(contact)) return toast("Informe um e-mail ou WhatsApp válido");
        if (!consent || !consent.checked) return toast("Marque o consentimento para podermos avisar");
        if (!once("waitlist", 2000)) return;
        const res = api.waitlist.joinUser({
          name,
          contact,
          city: document.getElementById("wlCity").value,
          at: todayStr(),
          consent: true,
        });
        if (!res.ok) return toast("Você já está na lista de espera");
        auditLog(
          "Lista de espera de usuários",
          name + " · " + document.getElementById("wlCity").value,
          "Captura via login/vitrine",
        );
        save();
        sheet(
          "Você entrou na lista",
          `<p class="mute"><b>${esc(name)}</b>, seu pedido foi registrado neste aparelho. O aviso real para <b>${esc(contact)}</b> será enviado por e-mail/WhatsApp quando o serviço de cadastro e avisos for conectado ao servidor.</p>
 <button class="btn hot" data-a="go:signup">Criar conta agora</button><button class="btn ghost" data-a="go:auth">Voltar ao login</button>`,
        );
        render();
      };

      /* ===== Admin interno: ações ===== */
      A.adminTabLabel = (l) => {
        const t = ADMIN_TABS.find((x) => x[1] === l);
        if (t) S.adminTab = t[0];
        render();
      };
      A.loadAdminMetrics = async () => {
        if (!sbOn()) { toast("Métricas exigem servidor."); return; }
        const c = sbNow();
        const since = new Date(Date.now() - 7 * 86400000).toISOString();
        const ev = await safeQ(c.from("analytics_eventos").select("nome").gte("criado_em", since), []);
        const festas = await safeQ(c.from("festas").select("id", { count: "exact", head: true }).eq("status", "publicado"), []);
        const rows = (ev && ev.data) || [];
        S.adminMetrics = {
          cadastros: rows.filter((r) => r.nome === "cadastro_concluido").length,
          presencas: rows.filter((r) => r.nome === "presenca_confirmada").length,
          festas: (festas && festas.count) || 0,
          claims: rows.filter((r) => r.nome === "claim_concluido").length,
        };
        render();
        toast("Métricas atualizadas.");
      };
      A.admReport = (arg) => {
        const [i, act] = arg.split("|");
        const r = api.reports.resolve(+i, act);
        if (r) auditLog("Admin: " + (act === "remover" ? "removeu" : "manteve") + " conteúdo denunciado", r.target, r.reason);
        toast("Denúncia " + (act === "remover" ? "removida" : "mantida") + " e registrada");
        render();
      };
      A.supportReply = (i) => {
        const t = api.support.at(+i);
        if (!t) return;
        sheet(
          "Responder protocolo",
          `<p class="small mute">${esc(t.id)} · ${esc(t.subj)}</p>
 <label class="fl">Resposta<textarea id="supTxt" placeholder="Olá! Já estamos cuidando disso…"></textarea></label>
 <button class="btn hot" data-a="supportSend:${i}">Salvar resposta</button>`,
        );
      };
      A.supportSend = (i) => {
        api.support.updateStatus(+i, "Em atendimento", val("supTxt"));
        closeSheet();
        toast("Resposta salva neste aparelho. O envio real entra com o backend de atendimento.");
        render();
      };
      A.supportResolve = (i) => {
        const t = api.support.updateStatus(+i, "Resolvido");
        if (t) auditLog("Resolveu protocolo", t.id);
        toast("Protocolo marcado como resolvido");
        render();
      };
      // [SUPABASE] DB: festa concierge = insert festas (origem='concierge', fonte obrigatória, organizador provisório MOVA). Hoje: registro local.
      A.conciergeCreate = () => {
        const name = val("ccName"),
          org = val("ccOrg"),
          source = val("ccSource"),
          date = val("ccDate");
        if (name.length < 3) return toast("Nome da festa obrigatório");
        if (org.length < 2) return toast("Nome público do organizador obrigatório");
        if (!/^https?:\/\/.+\..+/.test(source)) return toast("Fonte precisa ser um link público válido");
        if (!date || daysLeft(date) < 0) return toast("Data futura obrigatória");
        if (!once("concierge", 1500)) return;
        const price = Math.max(0, +val("ccPrice") || 0),
          place = val("ccPlace") || "Salvador",
          city = document.getElementById("ccCity").value;
        const id = uid();
        const code = "MOVA-" + uid().toUpperCase().slice(0, 5);
        const event = {
          id,
          name,
          slug: slugify(name) + "-" + id.slice(0, 8),
          date,
          time: val("ccTime") || "22:00",
          end: "04:00",
          place,
          city,
          price,
          cap: 500,
          n: 0,
          em: "pin",
          cat: "Festas",
          styles: [],
          perks: [],
          org,
          about: val("ccAbout") || "Festa cadastrada pela MOVA a partir de fonte pública.",
          addr: place + ", " + city,
          age: "18+",
          visibility: "Público",
          type: price > 0 ? "Pago" : "Gratuito",
          online: false,
          status: "Publicado",
          verified: false,
          mine: false,
          ownerId: null,
          createdBy: null,
          createdAt: todayStr(),
          lineup: "",
          rules: "Informações da fonte pública; confirme com o organizador.",
          access: "Consultar organizador.",
          contact: val("ccContact") || "Contato não informado.",
          cancelPolicy: "Consultar organizador.",
          faq: [
            [
              "Quem cadastrou esta página?",
              "A equipe MOVA, a partir de informação pública. A organização pode assumir a página.",
            ],
          ],
          lots: [
            {
              id: uid(),
              name: price > 0 ? "Ingresso (a confirmar)" : "Entrada gratuita (RSVP)",
              price,
              stock: 500,
              sold: 0,
              limit: 4,
              from: todayStr(),
              to: date,
            },
          ],
          coupons: [],
          guests: [],
          team: [{ name: "Equipe MOVA", role: "Administrador" }],
          expenses: [],
          budget: 0,
          waitlist: [],
          views: 0,
          interest: 0,
          source,
          concierge: { status: "cadastrada", code, contact: val("ccContact"), createdAt: todayStr() },
        };
        const c = coordsOf(event);
        event.lat = c[0];
        event.lng = c[1];
        api.events.save(event);
        auditLog("Cadastrou festa concierge", name, "Fonte: " + source);
        render();
        cheer("Festa concierge registrada. Agora envie o claim pra organização.");
      };
      A.conciergeSend = (id) => {
        const e = ev(id);
        if (!e || !e.concierge) return;
        if (e.concierge.status === "transferida") return toast("Já transferida");
        api.events.setConciergeStatus(e, "convite enviado");
        auditLog("Enviou convite de claim", e.name, "Para: " + (e.concierge.contact || "organização"));
        sheet(
          "Convite de claim",
          `<p class="mute">Mensagem pronta pra enviar a <b>${esc(e.concierge.contact || e.org)}</b>:</p>
 <div class="card"><p>Oi! A MOVA cadastrou a página da <b>${esc(e.name)}</b> pra galera achar a festa no mapa. Quer assumir a administração dela no app? É só abrir: ${esc(claimURL(e.concierge.code))} (código ${esc(e.concierge.code)}). Se preferir, a gente ajusta ou remove.</p></div>
 <button class="btn hot" data-a="copyClaim:${e.id}">Copiar link de claim</button>
 <button class="btn ghost" data-a="close">Fechar</button>`,
        );
        render();
      };
      A.copyClaim = (id) => {
        const e = ev(id);
        if (!e || !e.concierge) return;
        const u = claimURL(e.concierge.code);
        if (navigator.clipboard) navigator.clipboard.writeText(u).then(() => toast("Link de claim copiado"));
        else toast(u);
      };
      A.openClaimLink = (id) => {
        const e = ev(id);
        if (!e || !e.concierge) return;
        location.hash = "#/claim/" + e.concierge.code;
        applyHash();
      };
      A.exportWaitlist = () =>
        download(
          "lista-espera-mova.csv",
          "nome,contato,cidade,data\n" +
            api.waitlist
              .users()
              .map((u) => [u.name, u.contact, u.city, u.at].join(","))
              .join("\n"),
        );

      /* ===== Denúncia, suporte e utilidades ===== */
      A.supportNew = () =>
        sheet(
          "Ajuda e suporte",
          `<label class="fl">Assunto<input type="text" id="supSubj" placeholder="Como podemos ajudar?"></label><label class="fl">Mensagem<textarea id="supMsg" placeholder="Conte o que aconteceu"></textarea></label><button class="btn hot" data-a="supportCreate">Abrir protocolo</button><p class="small mute">O protocolo fica salvo neste aparelho e entra na fila de atendimento quando o serviço de suporte for conectado ao servidor.</p>`,
        );
      A.supportCreate = () => {
        const subj = val("supSubj"),
          msg = val("supMsg");
        if (subj.length < 3) return toast("Informe o assunto (mínimo 3 letras)");
        if (msg.length < 5) return toast("Escreva sua mensagem");
        if (!once("support", 2000)) return;
        const res = api.support.create({
          who: S.user.name || "Visitante",
          subj,
          message: msg,
          status: "Aberto",
          cat: "Geral",
        });
        save();
        sheet(
          "Protocolo aberto",
          `<p class="mute">Seu protocolo é <b>${esc(res.id)}</b>.</p><p class="small mute">Ele ficou registrado neste aparelho e na fila local do Admin. O envio real ao atendimento entra quando o backend de suporte for conectado.</p><button class="btn hot" data-a="close">Entendi</button>`,
        );
        toast("Protocolo " + res.id + " registrado neste aparelho");
      };
      A.doReportEvent = (id) => {
        const event = ev(id);
        if (!event) return toast("Evento não encontrado.");
        const reasonEl = document.getElementById("repReason");
        if (!once("report:" + id, 2000)) return;
        const report = api.reports.create({
          kind: "Evento",
          target: event.name,
          reason: reasonEl ? reasonEl.value : "Denúncia do usuário",
        });
        save();
        sheet(
          "Denúncia registrada",
          `<p class="mute">Protocolo <b>${esc(report.id)}</b>.</p><p class="small mute">A denúncia entrou na fila local do Admin. O envio real à equipe de moderação entra com o backend; até lá nada sai deste aparelho.</p><button class="btn hot" data-a="close">Entendi</button>`,
        );
      };
      A.eventMap = (id) => {
        const event = ev(id);
        if (!event) return toast("Evento não encontrado.");
        const query = encodeURIComponent([event.addr, event.place, event.city].filter(Boolean).join(", "));
        window.open("https://www.google.com/maps/search/?api=1&query=" + query, "_blank", "noopener");
      };
      A.trailer = () => toast("Vídeos de evento estarão disponíveis em breve.");
      // [SUPABASE] DB: lista de espera da festa = lista_espera (festa_id, usuario_id, posicao, expira_em) + RPC oferecer vaga.
      A.joinWaitlist = (id) => {
        const event = ev(id);
        if (!event) return toast("Evento não encontrado.");
        const entry = api.waitlist.eventJoin(id, { pos: (event.waitlist || []).length + 1, since: todayStr() });
        save();
        render();
        toast("Você entrou na lista de espera · posição " + entry.pos + " (registro local)");
      };
      A.leaveWaitlist = (id) => {
        api.waitlist.eventLeave(id);
        save();
        render();
        toast("Você saiu da lista de espera");
      };
      A.locate = () => {
        if (!navigator.geolocation) return toast("Este navegador não oferece localização.");
        navigator.geolocation.getCurrentPosition(
          (position) => {
            api.profile.update({ lat: position.coords.latitude, lng: position.coords.longitude });
            S.prefs.location = true;
            closeSheet();
            render();
            toast("Localização atualizada neste aparelho.");
          },
          (error) => {
            toast(
              error.code === 1
                ? "Permita o acesso à localização para continuar."
                : "Não foi possível obter sua localização. Tente novamente.",
            );
          },
          { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 },
        );
      };

      /* ===== Recursos que dependem de identidade, pagamento ou servidor: respostas honestas, sem simular sucesso ===== */
      A.startCheckout = (id) => {
        const event = ev(id);
        if (!event || !ageGate(event)) return;
        sheet(
          "Ingressos em breve",
          `<p class="mute">A compra não foi iniciada. O servidor precisa confirmar lote, disponibilidade, idade e pagamento antes de emitir qualquer ingresso.</p><button class="btn ghost" data-a="close">Entendi</button>`,
        );
      };
      A.ckConfirm = () => toast("Compra indisponível até a integração de pagamentos.");
      A.transferTicket = () =>
        sheet(
          "Transferência em breve",
          `<p class="mute">A transferência precisa trocar o titular e invalidar o QR antigo no servidor.</p><button class="btn ghost" data-a="close">Entendi</button>`,
        );
      A.doTransfer = A.cancelTicket = A.cancelTicketAsk = () =>
        toast("Transferências e reembolsos entram quando o servidor financeiro for conectado.");
      A.withdraw = () =>
        sheet(
          "Repasses em breve",
          `<p class="mute">Nenhum saque ou repasse pode ser solicitado antes da integração financeira.</p><button class="btn ghost" data-a="close">Entendi</button>`,
        );
      A.doWithdraw = () => toast("Repasses ainda não estão disponíveis.");
      A.boostEvent = () =>
        sheet(
          "Divulgação patrocinada em breve",
          `<p class="mute">Campanhas pagas estarão disponíveis quando cobrança e identificação de publicidade forem conectadas.</p><button class="btn ghost" data-a="close">Entendi</button>`,
        );
      A.doBoost = () => toast("Divulgação patrocinada ainda não está disponível.");
      A.courtesy = A.boxOffice = () =>
        sheet(
          "Bilheteria em breve",
          `<p class="mute">Cortesias e vendas presenciais precisam de controle de estoque no servidor. Nenhum ingresso foi emitido.</p><button class="btn ghost" data-a="close">Entendi</button>`,
        );
      A.doCourtesy = A.boxSell = A.presale = () =>
        toast("Emissão de ingressos e pré-vendas ainda não estão disponíveis.");
      A.bizWithdraw = A.addCard = A.removeCard = A.wallet = () =>
        toast("Pagamentos e carteiras digitais entram quando o servidor financeiro for conectado.");
      A.claimInfo = () =>
        sheet(
          "Assumir uma festa",
          `<p class="mute">O claim exige código verificado, transferência segura de organização e auditoria no servidor. Esse fluxo estará disponível em breve.</p><button class="btn ghost" data-a="close">Entendi</button>`,
        );
      A.claimGo = A.doClaim = () => toast(apiErrorText("CLAIM_INVALID"));
      A.choosePlan = () => toast("Assinaturas e mudanças de plano entram quando o servidor financeiro for conectado.");
      A.openOrg = () => go("business");
      A.retryData = () => {
        S.offline = !navigator.onLine;
        S.apiError = null;
        // SDK não veio do CDN: recarrega a página para tentar buscar de novo.
        if (movaSbStatus() === "error" && __movaSbSdkMissing) {
          if (S.offline) return toast("Sem conexão. Tente novamente quando voltar à internet.");
          location.reload();
          return;
        }
        render();
        if (S.offline) return toast("Sem conexão. Tente novamente quando voltar à internet.");
        if (movaSbStatus() === "ready")
          return toast("Servidor configurado. A sincronização dos dados ainda não está ligada nesta versão.");
        if (movaSbStatus() === "error" && __movaSbError) return toast(__movaSbError);
        toast("Prévia local: a sincronização com o servidor estará disponível em breve.");
      };
      /* =====================================================================
   [SUPABASE] LIGAÇÃO REAL — FASES 1 A 5
   ---------------------------------------------------------------------
   - Só roda com o cliente criado (mova-config.js preenchido + SDK). Sem
     configuração, tudo continua no modo prévia local das funções acima.
   - Leituras continuam síncronas em S (cache de sessão/UI preenchido por
     hydrateRemote a partir do banco). Escritas chamam o Supabase e renovam
     o cache. Nenhuma tela chama o Supabase direto.
   - Sessão: getSession + onAuthStateChange (restaura no boot; expirada
     mostra o aviso que já existe).
   - Tabelas/colunas/RPCs seguem schema-mova-v1.sql. Dinheiro em centavos
     na borda; a interface continua em R$. Status do banco em minúsculo,
     rótulos da interface dentro da api.
   ===================================================================== */
      const sbOn = () => movaSbStatus() === "ready";
      const sbNow = () => movaSupabaseClient();
      let __remoteReady = false;
      let __recoveryPending = false;
      let __hydrating = null;
      let __authUser = null;
      let __loggingOut = false;
      let __managedOrgIds = new Set();
      const _orig = {
        signIn: api.auth.signIn,
        signOut: api.auth.signOut,
        signUp: api.auth.signUp,
        resetCollections: api.auth.resetCollections,
        postsCreate: api.posts.create,
        postsComment: api.posts.addComment,
        postsLike: api.posts.toggleLike,
        postsSave: api.posts.toggleSave,
        rsvpConfirm: api.rsvp.confirm,
        rsvpCancel: api.rsvp.cancel,
        eventSave: api.events.save,
        eventRemove: api.events.remove,
        eventStatus: api.events.setStatus,
        addCoupon: api.events.addCoupon,
        removeCoupon: api.events.removeCoupon,
        savedToggle: api.saved.toggle,
        interestToggle: api.interest.toggle,
        followPerson: api.follows.togglePerson,
        followOrg: api.follows.toggleOrg,
        orgCreate: api.orgs.create,
        orgUpdate: api.orgs.update,
        profileUpdate: api.profile.update,
        quotaEnsure: api.quota.ensure,
        quotaAdd: api.quota.add,
        joinUser: api.waitlist.joinUser,
        eventJoin: api.waitlist.eventJoin,
        eventLeave: api.waitlist.eventLeave,
        guestAdd: api.guests.add,
        guestRemoveAt: api.guests.removeAt,
        guestSetRsvp: api.guests.setRsvp,
        guestVip: api.guests.toggleVip,
        guestPlus: api.guests.addPlus,
        guestCheckIn: api.guests.checkIn,
        expenseAdd: api.expenses.add,
        expenseRemoveAt: api.expenses.removeAt,
        expenseBudget: api.expenses.setBudget,
        reportCreate: api.reports.create,
        reportResolve: api.reports.resolve,
        supportCreate: api.support.create,
        supportUpdate: api.support.updateStatus,
        notifPush: api.notifications.push,
        notifAll: api.notifications.markAllRead,
        notifOne: api.notifications.markRead,
        auditLog: api.audit.log,
        ticketRsvp: api.tickets.issueRsvp,
        ticketRemoveRsvp: api.tickets.removeRsvp,
        claimTransfer: api.claim.transfer,
        postsByUser: api.posts.byUser,
      };

      /* ===== utilidades de conversão (borda da api) ===== */
      const pad2 = (n) => String(n).padStart(2, "0");
      const dateISO = (iso) => {
        const d = new Date(iso);
        return isNaN(d.getTime()) ? "" : d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
      };
      const timeHM = (iso) => {
        const d = new Date(iso);
        return isNaN(d.getTime()) ? "" : pad2(d.getHours()) + ":" + pad2(d.getMinutes());
      };
      const toISO = (date, time) => {
        const d = new Date((date || todayStr()) + "T" + (time || "00:00") + ":00");
        return isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
      };
      const endISO = (date, time, end) => {
        if (!end) return null;
        const s = new Date(date + "T" + time + ":00"),
          e = new Date(date + "T" + end + ":00");
        if (isNaN(e.getTime())) return null;
        if (e <= s) e.setDate(e.getDate() + 1);
        return e.toISOString();
      };
      const cents = (v) => Math.round((+v || 0) * 100);
      const reais = (c) => (+c || 0) / 100;
      const cap1 = (s) => (!s ? "" : String(s).charAt(0).toUpperCase() + String(s).slice(1));
      const whenAgo = (iso) => {
        const t = new Date(iso).getTime();
        if (!t) return "";
        const s = Math.max(0, (Date.now() - t) / 1000);
        if (s < 60) return "agora";
        if (s < 3600) return "há " + Math.floor(s / 60) + " min";
        if (s < 86400) return "há " + Math.floor(s / 3600) + " h";
        return "há " + Math.floor(s / 86400) + " d";
      };
      const EV_STATUS_FROM = { publicado: "Publicado", rascunho: "Rascunho", arquivado: "Arquivado", cancelado: "Cancelado" };
      const EV_STATUS_TO = { Publicado: "publicado", Rascunho: "rascunho", Arquivado: "arquivado", Cancelado: "cancelado" };
      const EV_VIS_FROM = { publico: "Público", nao_listado: "Não listado", privado: "Privado" };
      const EV_VIS_TO = { "Público": "publico", "Não listado": "nao_listado", "Privado": "privado" };
      const EV_TYPE_FROM = { gratuito: "Gratuito", pago: "Pago" };
      const TICKET_FROM = { valido: "Válido", utilizado: "Utilizado", cancelado: "Cancelado", expirado: "Expirado" };
      const PAPEL_FROM = { proprietario: "Proprietário", administrador: "Administrador", financeiro: "Financeiro", marketing: "Marketing", operacional: "Operacional", checkin: "Check-in", analista: "Analista" };
      const PAPEL_TO = { "Proprietário": "proprietario", "Administrador": "administrador", "Financeiro": "financeiro", "Marketing": "marketing", "Operacional": "operacional", "Check-in": "checkin", "Analista": "analista" };
      const RSVP_FROM = { confirmado: "Confirmado", pendente: "Aguardando", cancelado: "Recusado" };
      const RSVP_TO = { Confirmado: "confirmado", Talvez: "pendente", Aguardando: "pendente", Recusado: "cancelado" };
      const SUPPORT_FROM = { aberto: "Aberto", em_atendimento: "Em atendimento", resolvido: "Resolvido", fechado: "Fechado" };
      const SUPPORT_TO = { Aberto: "aberto", "Em atendimento": "em_atendimento", Resolvido: "resolvido", Fechado: "fechado" };
      const REPORT_FROM = { pendente: "Pendente", em_analise: "Em análise", mantido: "Mantido", removido: "Removido", arquivado: "Arquivado" };
      const ALVO_FROM = { festa: "Evento", publicacao: "Publicação", comentario: "Comentário", story: "Story", perfil: "Perfil", organizacao: "Organização", outro: "Outro" };
      const ALVO_TO = { Evento: "festa", Publicação: "publicacao", "Comentário": "comentario", Story: "story", Perfil: "perfil", "Organização": "organizacao", Outro: "outro" };

      const SB_MESSAGES = {
        NAO_AUTENTICADO: "Entre na sua conta para continuar.",
        NASCIMENTO_NECESSARIO: "Informe sua data de nascimento para esta festa.",
        IDADE_INSUFICIENTE: "Sua conta não atinge a idade mínima desta festa.",
        FESTA_LOTADA: "A festa lotou. Entre na lista de espera.",
        FESTA_INDISPONIVEL: "Esta festa não está aberta para confirmação.",
        LIMITE_PLANO: "Você atingiu o limite de festas do seu plano neste mês.",
        CAMPO_PROTEGIDO: "Este campo só pode ser alterado pela equipe MOVA.",
        SEM_PERMISSAO: "Você não tem permissão para esta ação.",
        SEM_PERMISSAO_CHECKIN: "Sua conta não pode fazer check-in nesta festa.",
        SEM_PERMISSAO_ORGANIZACAO: "Você não administra esta organização.",
        CLAIM_INVALIDO: "O link de claim é inválido. Confira o endereço recebido da MOVA.",
        CLAIM_EXPIRADO: "Este link de claim expirou. Solicite um novo à equipe MOVA.",
        FESTA_NAO_CONCIERGE: "Esta festa não é um cadastro concierge.",
        INGRESSO_NAO_ENCONTRADO: "Ingresso não encontrado.",
        INGRESSO_JA_UTILIZADO_OU_INVALIDO: "Este ingresso já foi utilizado ou não é mais válido.",
        CHECKIN_JA_FEITO: "O check-in deste convidado já foi feito.",
        CONFIRMADO_NAO_ENCONTRADO: "Convidado não encontrado.",
        DENUNCIA_NAO_ENCONTRADA: "Denúncia não encontrada.",
        ACAO_INVALIDA: "Ação de moderação inválida.",
        EMAIL_NOT_CONFIRMED: "Confirme seu e-mail antes de entrar.",
        SERVER_SQL: "O servidor recusou a ação por um erro de configuração no banco. Avise a equipe MOVA.",
      };
      function sbCode(err) {
        const msg = String((err && (err.message || err.error_description || err.msg)) || "");
        const m = msg.match(/^([A-Z_]{3,})/);
        if (m) return m[1];
        if (/invalid login credentials/i.test(msg)) return "INVALID_CREDENTIALS";
        if (/email not confirmed/i.test(msg)) return "EMAIL_NOT_CONFIRMED";
        if (/user already registered|already been registered/i.test(msg)) return "EMAIL_ALREADY_REGISTERED";
        if (/password should be at least|weak.?password/i.test(msg)) return "WEAK_PASSWORD";
        if (/rate limit|too many requests|over_email_send_rate_limit/i.test(msg) || (err && err.status === 429)) return "RATE_LIMIT";
        if ((err && err.code === "23505") || /duplicate key/i.test(msg)) return "DUPLICATE";
        if (/jwt expired|invalid jwt|refresh token|session.*not found/i.test(msg)) return "SESSION_EXPIRED";
        if (/failed to fetch|networkerror|load failed/i.test(msg)) return "NETWORK";
        if (/permission denied|row-level security/i.test(msg) || (err && err.code === "42501")) return "SEM_PERMISSAO";
        if (err && err.code === "42702") return "SERVER_SQL";
        return "UNKNOWN";
      }
      function sbMessage(err) {
        const code = sbCode(err);
        if (SB_MESSAGES[code]) return SB_MESSAGES[code];
        if (code === "DUPLICATE") return "Esse registro já existe.";
        if (code === "NETWORK") return "Sem conexão com o servidor. Tente de novo.";
        if (code === "SESSION_EXPIRED") return "Sua sessão expirou. Entre novamente.";
        if (code === "INVALID_CREDENTIALS") return "E-mail ou senha incorretos.";
        if (code === "EMAIL_ALREADY_REGISTERED") return API_MESSAGES.EMAIL_ALREADY_REGISTERED;
        if (code === "WEAK_PASSWORD") return "Escolha uma senha com pelo menos 6 caracteres.";
        if (code === "RATE_LIMIT") return "Muitos pedidos em pouco tempo. Aguarde alguns minutos e tente de novo.";
        if (code === "SEM_PERMISSAO") return SB_MESSAGES.SEM_PERMISSAO;
        if (code === "UNKNOWN") {
          if (/CNPJ|cnpj/i.test(String((err && err.message) || ""))) return "CNPJ inválido ou já cadastrado.";
          if (/username|perfis_username/i.test(String((err && err.message) || ""))) return "Este nome de usuário já está em uso.";
        }
        return "Não foi possível concluir. Tente novamente.";
      }
      function sbFail(err, extra) {
        const code = sbCode(err);
        if (code === "SESSION_EXPIRED") {
          S.sessionExpired = true;
          S.logged = false;
        }
        if (code === "NETWORK") S.apiError = SB_MESSAGES.NETWORK;
        if (window.console && err) console.warn("[MOVA][Supabase]", (err && err.code) || "", (err && err.message) || err);
        return Object.assign({ ok: false, code, message: sbMessage(err) }, extra || {});
      }
      async function safeQ(q, fallback) {
        try {
          const r = await q;
          if (r && r.error) {
            console.warn("[MOVA][Supabase]", r.error.code || "", r.error.message || "");
            return { data: fallback, error: r.error };
          }
          return r || { data: fallback, error: null };
        } catch (e) {
          console.warn("[MOVA][Supabase]", e);
          return { data: fallback, error: e };
        }
      }

      /* ===== mapeadores banco -> formato da interface ===== */
      function mapLot(l, i) {
        return {
          id: l.id,
          name: l.nome,
          price: reais(l.preco_centavos),
          stock: l.estoque,
          sold: l._sold || 0,
          limit: l.limite_por_pessoa,
          from: l.vendas_de ? dateISO(l.vendas_de) : todayStr(),
          to: l.vendas_ate ? dateISO(l.vendas_ate) : "",
          active: l.ativo !== false,
          _ordem: l.ordem == null ? i : l.ordem,
        };
      }
      function mapEvent(f) {
        const orgRow = Array.isArray(f.organizacoes) ? f.organizacoes[0] : f.organizacoes;
        const lots = (f.lotes || [])
          .slice()
          .sort((a, b) => (a.ordem || 0) - (b.ordem || 0))
          .map(mapLot);
        const media = (f.festa_midias || [])
          .slice()
          .sort((a, b) => (a.ordem || 0) - (b.ordem || 0))
          .map((m) => ({ id: m.id, kind: m.tipo || "foto", src: m.url, _url: m.url }));
        const mine = !!S.user.id && !!(f.organizador_id === S.user.id || (f.organizacao_id && __managedOrgIds.has(f.organizacao_id)));
        return {
          id: f.id, slug: f.slug || "", name: f.nome, cat: f.categoria || "Festas", about: f.descricao || "",
          org: f.organizador_nome_publico || (orgRow && orgRow.nome) || "Organizador",
          verified: !!(orgRow && orgRow.verificada), orgId: f.organizacao_id || null,
          date: dateISO(f.comeca_em), time: timeHM(f.comeca_em), end: f.termina_em ? timeHM(f.termina_em) : "",
          place: f.local_nome || "", city: f.cidade || "", bairro: f.bairro || "", addr: f.endereco || "", online: !!f.online,
          lat: f.latitude, lng: f.longitude,
          orgLogo: (orgRow && orgRow.logo_url) || "", orgCover: (orgRow && orgRow.capa_url) || "",
          orgAbout: (orgRow && orgRow.descricao) || "", orgCat: (orgRow && orgRow.categoria) || "",
          orgCity: (orgRow && orgRow.cidade) || "", orgSlug: (orgRow && orgRow.slug) || "",
          orgVerified: !!(orgRow && orgRow.verificada),
          cap: f.capacidade || lots.reduce((a, l) => a + (+l.stock || 0), 0), n: 0,
          age: f.idade_minima ? f.idade_minima + "+" : "Livre",
          visibility: EV_VIS_FROM[f.visibilidade] || "Público", type: EV_TYPE_FROM[f.tipo] || "Gratuito",
          status: EV_STATUS_FROM[f.status] || "Rascunho",
          styles: f.estilos || [], perks: f.beneficios || [], parking: !!f.estacionamento,
          mine, ownerId: f.organizador_id || null, createdBy: f.criado_por || null,
          createdAt: dateISO(f.criado_em), origem: f.origem || "usuario", source: f.fonte_url || null,
          claimStatus: f.status_claim || "nao_aplicavel",
          rules: f.regras || "", access: f.acessibilidade || "", contact: f.contato_publico || "",
          cancelPolicy: f.politica_cancelamento || "",
          coverUrl: f.capa_url || "", coverSeed: f.capa_seed == null ? null : Number(f.capa_seed),
          coverPos: { x: Number(f.capa_posicao_x == null ? 50 : f.capa_posicao_x), y: Number(f.capa_posicao_y == null ? 50 : f.capa_posicao_y) },
          budget: reais(f.orcamento_centavos), lots, coupons: [], guests: [], team: [], expenses: [], waitlist: [],
          media, faq: [], lineup: "", views: 0, interest: 0, em: "party",
          price: lots.length ? Math.min(...lots.map((l) => l.price)) : 0,
          concierge: f.origem === "concierge"
            ? { status: f.status_claim === "transferida" ? "transferida" : f.status_claim === "convite_enviado" ? "convite enviado" : "cadastrada", code: "" }
            : null,
        };
      }
      function mapOrg(o, mem) {
        const priv = Array.isArray(o.organizacao_dados_privados) ? o.organizacao_dados_privados[0] : o.organizacao_dados_privados;
        const mems = o.organizacao_membros || [];
        const myRole = ((mem || []).find((m) => m.organizacao_id === o.id) || {}).papel || "";
        return {
          id: o.id, slug: o.slug || "", name: o.nome, fantasia: o.nome_fantasia || o.nome, cat: o.categoria || "",
          descricao: o.descricao || "", logo: o.logo_url || "", capa: o.capa_url || "", city: o.cidade || "",
          verified: !!o.verificada, plan: cap1(o.plano || "starter"), ownerId: o.criada_por || null,
          cnpj: (priv && priv.cnpj) || "", email: (priv && priv.email_comercial) || "", phone: (priv && priv.telefone_comercial) || "",
          addr: (priv && priv.endereco) || "", resp: (priv && priv.responsavel_nome) || "",
          members: mems.map((m) => {
            const p = Array.isArray(m.perfis) ? m.perfis[0] : m.perfis;
            const role = PAPEL_FROM[m.papel] || m.papel;
            return { userId: m.usuario_id, name: (p && p.nome) || "Membro", role, perms: ROLE_PERMS[role] || [] };
          }),
          _role: myRole,
        };
      }
      function mapGuest(g, e) {
        return {
          id: g.id, name: g.nome, rsvp: RSVP_FROM[g.rsvp] || "Aguardando", plus: g.acompanhantes || 0,
          vip: !!g.vip, inside: !!g.checkin_em, lot: (e && e.lots && e.lots[0] && e.lots[0].name) || "",
          userId: g.usuario_id || null, via: g.origem === "mova" ? "MOVA" : g.origem || "manual",
          contato: g.contato || "", _origem: g.origem || "manual",
        };
      }
      function mapExpense(d) {
        return { id: d.id, cat: d.categoria || "Outros", desc: d.descricao || d.categoria || "", val: reais(d.valor_centavos), _at: d.criado_em };
      }
      function mapCoupon(c) {
        const isPct = c.desconto_percentual != null;
        return {
          id: c.id, code: c.codigo, off: isPct ? c.desconto_percentual : reais(c.desconto_centavos),
          kind: isPct ? "%" : "R$", uses: c.usos || 0, limit: c.limite_usos || 0,
          until: c.valido_ate ? dateISO(c.valido_ate) : "", active: c.ativo !== false,
        };
      }
      function mapTicket(t) {
        return {
          id: t.id, code: t.codigo_qr, ev: t.festa_id,
          lot: t.origem === "rsvp_gratuito" ? "RSVP gratuito" : (t.lotes && t.lotes.nome) || "Ingresso",
          holder: S.user.name || "Convidado", price: reais(t.preco_centavos), fee: 0,
          date: dateISO(t.emitido_em), status: TICKET_FROM[t.status] || "Válido",
          cat: t.origem === "rsvp_gratuito" ? "Gratuito" : "Pago", userId: t.usuario_id, _origem: t.origem,
        };
      }
      function mapSupport(t) {
        return {
          id: t.protocolo || t.id, _uuid: t.id, who: t.nome || S.user.name || "", subj: t.assunto, message: t.mensagem || "",
          status: SUPPORT_FROM[t.status] || "Aberto", cat: t.categoria || "Geral", at: dateISO(t.criado_em),
        };
      }
      function mapReport(r) {
        return {
          id: r.protocolo || r.id, _uuid: r.id, kind: ALVO_FROM[r.alvo_tipo] || r.alvo_tipo,
          target: r.alvo_descricao || ALVO_FROM[r.alvo_tipo] || "Conteúdo", reason: r.motivo + (r.detalhes ? " · " + r.detalhes : ""),
          status: REPORT_FROM[r.status] || "Pendente", at: dateISO(r.criado_em),
        };
      }
      function mapNotif(n) {
        return {
          id: n.id, cat: n.categoria || "Sistema", txt: n.titulo + (n.corpo ? " — " + n.corpo : ""), ago: whenAgo(n.criado_em),
          read: !!n.lida, target: n.alvo_rota ? { route: n.alvo_rota, id: n.alvo_id || undefined } : undefined,
        };
      }
      async function refreshNotifications() {
        const c = sbNow();
        if (!c || !S.user.id) return;
        const nRes = await safeQ(c.from("notificacoes").select("*").eq("usuario_id", S.user.id).order("criado_em", { ascending: false }).limit(50), []);
        if (!nRes.error) S.notifs = (nRes.data || []).map(mapNotif);
      }
      // Lembretes do dia + expiração de vagas da fila: rodado ao abrir o app/login.
      async function runDayReminders() {
        if (!S.logged) return;
        if (sbOn()) {
          const c = sbNow();
          if (!c) return;
          const r1 = await safeQ(c.rpc("gerar_lembretes_do_dia"), null);
          const r2 = await safeQ(c.rpc("processar_vagas_expiradas"), null);
          if (!r1.error || !r2.error) await refreshNotifications();
          if (Number(r1.data || 0) > 0 || Number(r2.data || 0) > 0) {
            try { render(); } catch (e) {}
          }
          return;
        }
        // Prévia local: lembrete local sem duplicar para o mesmo dia.
        const today = todayStr();
        let changed = false;
        (S.going || []).forEach((id) => {
          const e = ev(id);
          if (!e || e.date !== today) return;
          const key = "lembrete:" + id + ":" + today;
          if (S.notifs.some((n) => (n._key || "") === key)) return;
          const n = api.notifications.push("Eventos", "É hoje: " + e.name + " — sua presença está confirmada.", { route: "event", id: e.id });
          if (n) { n._key = key; changed = true; }
        });
        if (changed) {
          save();
          if (typeof render === "function") render();
        }
      }

      /* ===== leitura do banco para o cache S ===== */
      async function hydrateRemote() {
        if (!sbOn()) return false;
        if (__hydrating) return __hydrating;
        __hydrating = (async () => {
          const c = sbNow();
          let u = __authUser;
          if (!u) {
            const g = await c.auth.getUser();
            if (g.error || !g.data || !g.data.user) return false;
            u = g.data.user;
          }
          __authUser = u;
          const uid = u.id;
          const profRes = await safeQ(c.from("perfis").select("*").eq("id", uid).maybeSingle(), null);
          if (profRes.error) throw profRes.error;
          const prof = profRes.data;
          if (!prof) return false;
          const privRes = await safeQ(c.from("perfis_privados").select("*").eq("id", uid).maybeSingle(), null);
          const priv = privRes.data || {};

          const memRes = await safeQ(c.from("organizacao_membros").select("organizacao_id, papel").eq("usuario_id", uid), []);
          const mem = memRes.data || [];
          const orgIds = mem.map((m) => m.organizacao_id);
          const orgsRes = orgIds.length
            ? await safeQ(c.from("organizacoes").select("*, organizacao_dados_privados(*), organizacao_membros(usuario_id, papel, perfis(nome))").in("id", orgIds), [])
            : { data: [] };
          const orgs = (orgsRes.data || []).map((o) => mapOrg(o, mem));
          __managedOrgIds = new Set(mem.filter((m) => ["proprietario", "administrador", "marketing", "operacional"].includes(m.papel)).map((m) => m.organizacao_id));

          const folRes = await safeQ(c.from("follows").select("seguidor_id, seguido_id, organizacao_id, organizacoes(nome)"), []);
          const follows = folRes.data || [];
          const folCount = {};
          follows.forEach((f) => { if (f.seguido_id) folCount[f.seguido_id] = (folCount[f.seguido_id] || 0) + 1; });
          const myFollowers = follows.filter((f) => f.seguido_id === uid).length;
          const myFollowing = follows.filter((f) => f.seguidor_id === uid && (f.seguido_id || f.organizacao_id)).length;

          const prefs = Object.assign({}, emptyState().prefs, priv.preferencias || {}, {
            publicProfile: prof.perfil_publico !== false,
            marketing: !!priv.consentimento_marketing,
            consentAnalytics: !!priv.consentimento_analytics,
            consentTerms: !!priv.consentimento_termos_em,
          });
          S.user = {
            id: uid, accountType: prof.tipo_conta || "usuario", name: prof.nome || "", user: prof.username || "",
            email: u.email || "", phone: priv.telefone || "", birth: priv.nascimento || "",
            city: prof.cidade || "Salvador", bairro: prof.bairro || "", bio: prof.bio || "",
            plan: cap1(prof.plano || "starter"), followers: myFollowers, following: myFollowing,
            styles: prof.estilos || [], onboarded: !!prof.onboarding_concluido,
            role: prof.papel_interno === "admin" ? "admin" : prof.papel_interno || null,
            photo: prof.foto_url || "",
            lat: (priv.preferencias && priv.preferencias.lat) || undefined,
            lng: (priv.preferencias && priv.preferencias.lng) || undefined,
          };
          S.prefs = prefs;
          S.orgs = orgs;
          S.sessions = [{ dev: "Este aparelho · sessão Supabase", when: "agora", cur: true }];

          const pRes = await safeQ(c.from("perfis").select("id, nome, username, foto_url, cidade, bio, estilos").eq("perfil_publico", true).order("criado_em", { ascending: false }).limit(60), []);
          const peopleById = {};
          S.people = (pRes.data || []).map((p) => {
            const o = { _id: p.id, id: p.id, name: p.nome, user: p.username || "", photo: p.foto_url || "", city: p.cidade || "", bio: p.bio || "", styles: p.estilos || [], followers: folCount[p.id] || 0 };
            peopleById[p.id] = o;
            return o;
          });
          S.followingPeople = follows.filter((f) => f.seguidor_id === uid && f.seguido_id && peopleById[f.seguido_id]).map((f) => peopleById[f.seguido_id].user).filter(Boolean);
          S.followingOrgs = follows.filter((f) => f.seguidor_id === uid && f.organizacao_id)
            .map((f) => { const o = Array.isArray(f.organizacoes) ? f.organizacoes[0] : f.organizacoes; return o && o.nome; }).filter(Boolean);

          const lkRes = await safeQ(c.from("curtidas_publicacao").select("publicacao_id").eq("usuario_id", uid), []);
          S.likedPosts = (lkRes.data || []).map((x) => x.publicacao_id);
          const spRes = await safeQ(c.from("publicacoes_salvas").select("publicacao_id").eq("usuario_id", uid), []);
          S.savedPosts = (spRes.data || []).map((x) => x.publicacao_id);
          const postRes = await safeQ(c.from("publicacoes").select("*, perfis!publicacoes_autor_id_fkey(nome, username), comentarios(id, texto, status, perfis!comentarios_autor_id_fkey(nome)), curtidas_publicacao(usuario_id)").eq("status", "publicado").order("criado_em", { ascending: false }).limit(80), []);
          S.posts = (postRes.data || []).map((p) => {
            const au = Array.isArray(p.perfis) ? p.perfis[0] : p.perfis;
            const liked = S.likedPosts.includes(p.id);
            const total = (p.curtidas_publicacao || []).length;
            return {
              id: p.id, who: (au && au.nome) || "Usuário MOVA", user: (au && au.username) || "", _mine: p.autor_id === uid,
              em: "party", grad: 0, cap: p.legenda || "", ev: p.festa_id || null, likes: Math.max(0, total - (liked ? 1 : 0)),
              comments: (p.comentarios || []).filter((cm) => cm.status === "publicado").map((cm) => {
                const a = Array.isArray(cm.perfis) ? cm.perfis[0] : cm.perfis;
                return { id: cm.id, who: (a && a.nome) || "Usuário", txt: cm.texto };
              }),
              ago: whenAgo(p.criado_em), video: p.midia_tipo === "video", _url: p.midia_url || "", createdAt: p.criado_em,
            };
          });
          const stRes = await safeQ(c.from("stories").select("*, perfis!stories_autor_id_fkey(nome, username)").eq("status", "publicado").gt("expira_em", new Date().toISOString()).order("criado_em", { ascending: false }).limit(40), []);
          S.stories = (stRes.data || []).map((s) => {
            const au = Array.isArray(s.perfis) ? s.perfis[0] : s.perfis;
            return { id: s.id, who: (au && au.nome) || "Usuário MOVA", user: (au && au.username) || "", ev: s.festa_id || null, em: s.midia_tipo === "video" ? "video" : "camera", grad: 0, cap: s.legenda || "", ts: new Date(s.criado_em).getTime(), photo: s.midia_url, _url: s.midia_url };
          });

          const evRes = await safeQ(c.from("festas").select("*, organizacoes(nome, verificada, logo_url, capa_url, descricao, categoria, cidade, slug), lotes(*), festa_midias(*)").order("comeca_em", { ascending: true }), []);
          S.eventsUnavailable=!!evRes.error;
          const events = (evRes.data || []).map(mapEvent);
          const managed = events.filter((e) => e.mine);
          const managedIds = managed.map((e) => e.id);
          await Promise.all(events.slice(0, 80).map(async (e) => {
            const [cc, ci] = await Promise.all([
              safeQ(c.rpc("contagem_confirmados", { p_festa_id: e.id }), null),
              safeQ(c.rpc("contagem_interesses", { p_festa_id: e.id }), null),
            ]);
            if (cc.data != null) e.n = Number(cc.data) || 0;
            if (ci.data != null) e.interest = Number(ci.data) || 0;
          }));
          if (managedIds.length) {
            const [gRes, fmRes, exRes, cpRes, wlRes] = await Promise.all([
              safeQ(c.from("confirmados").select("*").in("festa_id", managedIds).order("criado_em", { ascending: true }), []),
              safeQ(c.from("festa_membros").select("festa_id, usuario_id, papel, perfis(nome)").in("festa_id", managedIds), []),
              safeQ(c.from("despesas").select("*").in("festa_id", managedIds).order("criado_em", { ascending: true }), []),
              safeQ(c.from("cupons").select("*").in("festa_id", managedIds).order("criado_em", { ascending: true }), []),
              safeQ(c.from("lista_espera_festas").select("*, perfis(nome)").in("festa_id", managedIds).in("status", ["aguardando", "vaga_oferecida"]).order("criado_em", { ascending: true }), []),
            ]);
            const byId = {};
            events.forEach((e) => (byId[e.id] = e));
            (gRes.data || []).forEach((g) => { const e = byId[g.festa_id]; if (e) e.guests.push(mapGuest(g, e)); });
            (fmRes.data || []).forEach((m) => {
              const e = byId[m.festa_id];
              if (!e) return;
              const p = Array.isArray(m.perfis) ? m.perfis[0] : m.perfis;
              e.team.push({ userId: m.usuario_id, name: (p && p.nome) || "Coorganizador", role: PAPEL_FROM[m.papel] || m.papel });
            });
            (exRes.data || []).forEach((d) => { const e = byId[d.festa_id]; if (e) e.expenses.push(mapExpense(d)); });
            (cpRes.data || []).forEach((cp) => { const e = byId[cp.festa_id]; if (e) e.coupons.push(mapCoupon(cp)); });
            (wlRes.data || []).forEach((w) => {
              const e = byId[w.festa_id];
              if (!e) return;
              const p = Array.isArray(w.perfis) ? w.perfis[0] : w.perfis;
              e.waitlist.push({ id: w.id, name: (p && p.nome) || "Participante", status: w.status === "vaga_oferecida" ? "Vaga oferecida" : "Aguardando vaga", userId: w.usuario_id, since: dateISO(w.criado_em) });
            });
            events.forEach((e) => { e.team = [{ name: S.user.name, role: "Proprietário" }].concat(e.team); });
          }
          S.events = events;

          const tRes = await safeQ(c.from("ingressos").select("*, lotes(nome)").eq("usuario_id", uid).order("emitido_em", { ascending: false }), []);
          S.ticketsUnavailable=!!tRes.error;
          S.tickets = (tRes.data || []).map(mapTicket);
          S.tickets.forEach((t) => {
            const e = ev(t.ev);
            t.evName = e ? e.name : "Evento";
            t.evDate = e ? e.date : "";
            t.evTime = e ? e.time : "";
            t.evPlace = e ? e.place : "";
          });
          const myConf = await safeQ(c.from("confirmados").select("festa_id, rsvp").eq("usuario_id", uid).eq("rsvp", "confirmado"), []);
          S.going = (myConf.data || []).map((g) => g.festa_id);
          S.saved = ((await safeQ(c.from("salvos").select("festa_id").eq("usuario_id", uid), [])).data || []).map((x) => x.festa_id);
          S.interest = ((await safeQ(c.from("interesses").select("festa_id").eq("usuario_id", uid), [])).data || []).map((x) => x.festa_id);
          S.friendsGoing = {};
          S.waitlists = {};
          ((await safeQ(c.from("lista_espera_festas").select("*").eq("usuario_id", uid).in("status", ["aguardando", "vaga_oferecida"]), [])).data || []).forEach((w) => {
            S.waitlists[w.festa_id] = {
              id: w.id, pos: null, since: dateISO(w.criado_em),
              status: w.status === "vaga_oferecida" ? "Vaga oferecida" : "Aguardando vaga",
              offered: w.status === "vaga_oferecida", expires: w.vaga_expira_em || "",
            };
          });

          const nRes = await safeQ(c.from("notificacoes").select("*").eq("usuario_id", uid).order("criado_em", { ascending: false }).limit(50), []);
          S.notifs = (nRes.data || []).map(mapNotif);

          const qRes = await safeQ(c.from("cota_livro_caixa").select("id, mes, festa_id").eq("usuario_id", uid), []);
          const mk = todayStr().slice(0, 7);
          S.quotaUsage[uid + ":" + mk] = (qRes.data || []).filter((r) => String(r.mes || "").slice(0, 7) === mk).length;

          const supRes = await safeQ(c.from("suporte_tickets").select("*").order("criado_em", { ascending: false }), []);
          S.support = (supRes.data || []).map(mapSupport);
          S.reports=[];S.waitlistUsers=[];S.audit=[];
          if (prof.papel_interno==="admin") {
            const rRes = await safeQ(c.from("denuncias").select("*").order("criado_em", { ascending: false }).limit(100), []);
            S.reports = (rRes.data || []).map(mapReport);
            const wRes = await safeQ(c.from("lista_espera_usuarios").select("*").order("criado_em", { ascending: false }).limit(200), []);
            S.waitlistUsers = (wRes.data || []).map((w) => ({ id: w.id, name: w.nome, contact: w.contato, city: w.cidade || "", at: dateISO(w.criado_em) }));
            const aRes = await safeQ(c.from("audit_log").select("*, perfis(nome)").order("criado_em", { ascending: false }).limit(100), []);
            S.audit = (aRes.data || []).map((a) => {
              const p = Array.isArray(a.perfis) ? a.perfis[0] : a.perfis;
              return { who: (p && p.nome) || "Equipe MOVA", when: dateISO(a.criado_em), action: a.acao || "", obj: a.objeto_tipo || "", why: a.justificativa || "" };
            });
          }
          __remoteReady = true;
          return true;
        })();
        try {
          return await __hydrating;
        } finally {
          __hydrating = null;
        }
      }
      async function refreshQuota() {
        const c = sbNow();
        if (!c || !S.user.id) return;
        const q = await safeQ(c.from("cota_livro_caixa").select("id, mes").eq("usuario_id", S.user.id), []);
        if (q.error) return;
        const mk = todayStr().slice(0, 7);
        S.quotaUsage[S.user.id + ":" + mk] = (q.data || []).filter((r) => String(r.mes || "").slice(0, 7) === mk).length;
      }
      async function refreshTickets() {
        const c = sbNow();
        if (!c || !S.user.id) return;
        const t = await safeQ(c.from("ingressos").select("*, lotes(nome)").eq("usuario_id", S.user.id).order("emitido_em", { ascending: false }), []);
        if (t.error) return;
        S.tickets = (t.data || []).map(mapTicket);
        S.tickets.forEach((tk) => {
          const e = ev(tk.ev);
          tk.evName = e ? e.name : "Evento";
          tk.evDate = e ? e.date : "";
          tk.evTime = e ? e.time : "";
          tk.evPlace = e ? e.place : "";
        });
      }
      async function refreshCount(eventId) {
        const c = sbNow();
        const e = ev(eventId);
        if (!c || !e) return;
        const r = await safeQ(c.rpc("contagem_confirmados", { p_festa_id: eventId }), null);
        if (r.data != null) e.n = Number(r.data) || 0;
      }
      async function refreshGuests(eventId) {
        const c = sbNow(), e = ev(eventId);
        if (!c || !e) return;
        const g = await safeQ(c.from("confirmados").select("*").in("festa_id", [eventId]).order("criado_em", { ascending: true }), []);
        if (g.error) return;
        e.guests = (g.data || []).map((x) => mapGuest(x, e));
      }
      function showPlanLimit() {
        const used = monthlyMine().length, lim = planLimit();
        sheet(
          "Limite do plano " + S.user.plan,
          `<div class="col" style="align-items:center;text-align:center">${mascot(72)}
   <p class="mute">Você já criou <b>${used} de ${lim}</b> festas neste mês no plano <b>${esc(S.user.plan)}</b>. Pra criar outra, aguarde o próximo mês ou suba de plano.</p></div>
   <div class="limitbar"><i style="width:${Math.min(100, (used / lim) * 100)}%"></i></div>
   <button class="plan-cta" data-a="closeGoPlans">${IC("spark")}<span><b>Ver planos</b><small>Outros limites e assinaturas em breve</small></span><span class="go">→</span></button>
   <button class="btn ghost" data-a="close">Agora não</button>`,
        );
        render();
      }

      /* ===== FASE 1 · AUTH, PERFIL E ORGANIZAÇÕES ===== */
      async function createOrgRemote(o) {
        const c = sbNow();
        if (!c) return { ok: false, message: "Sem conexão com o servidor." };
        const uid = S.user.id;
        const ins = await c.from("organizacoes")
          .insert({ nome: o.name, nome_fantasia: o.fantasia || o.name, categoria: o.cat || null, cidade: o.city || S.user.city || null, criada_por: uid })
          .select("id").single();
        if (ins.error) return sbFail(ins.error);
        const orgId = ins.data.id;
        let warning = "";
        const cnpj = String(o.cnpj || "").replace(/\D/g, "");
        const priv = await c.from("organizacao_dados_privados").insert({
          organizacao_id: orgId, cnpj: cnpj || null, email_comercial: o.email || null,
          telefone_comercial: o.phone || null, endereco: o.addr || null, responsavel_nome: o.resp || null,
        });
        if (priv.error) warning = sbCode(priv.error) === "DUPLICATE" ? "CNPJ já cadastrado em outra organização." : sbMessage(priv.error);
        const m = await c.from("organizacao_membros").insert({ organizacao_id: orgId, usuario_id: uid, papel: "proprietario" });
        if (m.error && !warning) warning = sbMessage(m.error);
        return { ok: true, id: orgId, warning };
      }

      api.auth.signIn = async (email, password) => {
        if (!sbOn()) {
          if (!email || !password) return { ok: false, code: "INVALID_CREDENTIALS" };
          if (!S.user.name) { S.user.id = uid(); S.user.name = email.split("@")[0]; S.user.user = norm(S.user.name).replace(/[^a-z0-9]+/g, "."); }
          S.user.email = email;
          S.sessions = [{ dev: "Este aparelho · sessão de prévia", when: "agora", cur: true }];
          S.sessionExpired = false;
          return { ok: true, user: S.user };
        }
        const c = sbNow();
        const r = await c.auth.signInWithPassword({ email: String(email).trim(), password });
        if (r.error) return sbFail(r.error);
        __authUser = r.data.user;
        try {
          const ok = await hydrateRemote();
          if (!ok) return { ok: false, code: "PROFILE", message: "Não foi possível carregar seu perfil. Tente de novo." };
        } catch (e) {
          return sbFail(e);
        }
        S.logged = true;
        S.sessionExpired = false;
        track("login");
        return { ok: true, user: S.user };
      };
      api.auth.signUp = async (profile, password, meta) => {
        if (!sbOn()) return _orig.signUp(profile);
        const c = sbNow();
        const r = await c.auth.signUp({
          email: String(profile.email).trim(), password,
          options: { data: meta, emailRedirectTo: location.origin + location.pathname },
        });
        if (r.error) return sbFail(r.error);
        __authUser = (r.data && r.data.user) || null;
        const hasSession = !!(r.data && r.data.session);
        if (hasSession) {
          try {
            const ok = await hydrateRemote();
            if (!ok) return { ok: false, code: "PROFILE", message: "Conta criada, mas o perfil ainda não carregou. Entre novamente." };
          } catch (e) {
            return sbFail(e);
          }
        }
        return { ok: true, session: hasSession, needsConfirm: !hasSession && !!(r.data && r.data.user) };
      };
      api.auth.resetPassword = async (contact) => {
        if (!sbOn()) {
          if (!validContact(contact)) return { ok: false, code: "INVALID_CONTACT" };
          return { ok: true, delivery: "pending_backend", contact };
        }
        if (!validContact(contact)) return { ok: false, code: "INVALID_CONTACT", message: API_MESSAGES.INVALID_CONTACT };
        if (validEmail(contact)) {
          const c = sbNow();
          const r = await c.auth.resetPasswordForEmail(String(contact).trim(), {
            redirectTo: location.origin + location.pathname + "?recovery=1",
          });
          if (r.error) return sbFail(r.error);
          return { ok: true, delivery: "email" };
        }
        return { ok: true, delivery: "phone_pending" };
      };

      api.profile.update = async (patch) => {
        if (!sbOn()) return Object.assign(S.user, patch);
        const c = sbNow(), u = S.user.id;
        const pub = {}, pf = {};
        if ("name" in patch) pub.nome = patch.name;
        if ("user" in patch) pub.username = String(patch.user || "").toLowerCase();
        if ("city" in patch) pub.cidade = patch.city;
        if ("bairro" in patch) pub.bairro = patch.bairro;
        if ("bio" in patch) pub.bio = patch.bio;
        if ("styles" in patch) pub.estilos = patch.styles || [];
        if ("onboarded" in patch) pub.onboarding_concluido = !!patch.onboarded;
        if ("perfilPublico" in patch || "publicProfile" in patch) pub.perfil_publico = !!(patch.perfilPublico !== undefined ? patch.perfilPublico : patch.publicProfile);
        if ("birth" in patch) pf.nascimento = patch.birth || null;
        if ("phone" in patch) pf.telefone = patch.phone || null;
        const prefKeys = ["push", "email", "inapp", "sharePresence", "publicProfile", "publicHistory", "marketing", "twofa", "consentAnalytics", "location"];
        const hasPref = prefKeys.some((k) => k in patch) || "lat" in patch || "lng" in patch;
        if (hasPref) {
          const next = Object.assign({}, S.prefs, {lat:S.user.lat,lng:S.user.lng}, patch);
          const json = {};
          ["push", "email", "inapp", "sharePresence", "publicProfile", "publicHistory", "twofa", "location", "lat", "lng"].forEach((k) => { if (next[k] !== undefined) json[k] = next[k]; });
          pf.preferencias = json;
          if ("marketing" in patch) pf.consentimento_marketing = !!patch.marketing;
          if ("consentAnalytics" in patch) pf.consentimento_analytics = !!patch.consentAnalytics;
          if ("consentTerms" in patch && patch.consentTerms) pf.consentimento_termos_em = new Date().toISOString();
        }
        if (Object.keys(pub).length) {
          const r = await c.from("perfis").update(pub).eq("id", u);
          if (r.error) return sbFail(r.error);
        }
        if (Object.keys(pf).length) {
          const r2 = await c.from("perfis_privados").update(pf).eq("id", u);
          if (r2.error) return sbFail(r2.error);
        }
        Object.assign(S.user, patch);
        if (hasPref) {
          for(const k of [...prefKeys,"lat","lng"])if(k in patch)S.prefs[k]=patch[k];
          if ("publicProfile" in patch) S.prefs.publicProfile = !!patch.publicProfile;
        }
        return { ok: true };
      };

      api.orgs.create = async (o) => {
        if (!sbOn()) {
          S.orgs.unshift(o);
          return o;
        }
        return createOrgRemote(o);
      };
      api.orgs.update = async (id, patch) => {
        if (!sbOn()) {
          const o = S.orgs.find((x) => x.id === id);
          if (!o) return null;
          Object.assign(o, patch);
          return o;
        }
        const c = sbNow();
        const r = await c.from("organizacoes").update({ nome: patch.name || undefined }).eq("id", id);
        if (r.error) return sbFail(r.error);
        const privPatch = {};
        if ("email" in patch) privPatch.email_comercial = patch.email || null;
        if ("addr" in patch) privPatch.endereco = patch.addr || null;
        if (Object.keys(privPatch).length) {
          const r2 = await c.from("organizacao_dados_privados").upsert(Object.assign({ organizacao_id: id }, privPatch), { onConflict: "organizacao_id" });
          if (r2.error) return sbFail(r2.error);
        }
        const o = S.orgs.find((x) => x.id === id);
        if (o) Object.assign(o, patch);
        return { ok: true, org: o };
      };

      function showRecoveryScreen(errorText) {
        S.recoveryError = errorText || "";
        S.route = "recovery";
        try { render(); } catch (e) {}
      }
      function bindAuthEvents() {
        if (!sbOn() || bindAuthEvents.done) return;
        bindAuthEvents.done = true;
        sbNow().auth.onAuthStateChange((event, session) => {
          if (event === "SIGNED_OUT") {
            if (__loggingOut || !S.logged) return;
            // sessão caiu/expirou no servidor: mostra o aviso de sessão expirada que já existe
            S.sessionExpired = true;
            S.logged = false;
            __remoteReady = false;
            __authUser = null;
            S.route = "auth";
            try { render(); } catch (e) {}
          } else if (event === "PASSWORD_RECOVERY") {
            A._recovery = true;
            __recoveryPending = true;
            if (session && session.user) __authUser = session.user;
            showRecoveryScreen("");
          } else if (session && session.user) {
            __authUser = session.user;
            if (__recoveryPending || recoveryURLPresent() || recoveryHashInfo()) showRecoveryScreen("");
          }
        });
      }
      async function restoreSession() {
        if (!sbOn()) return;
        const c = sbNow();
        try {
          const r = await c.auth.getSession();
          if (r.error) { console.warn("[MOVA][Supabase] getSession", r.error.message || r.error); return; }
          const session = r.data && r.data.session;
          if (!session) {
            if (recoveryURLPresent() || __recoveryPending) showRecoveryScreen("O link de recuperação expirou ou não é válido. Peça um novo e-mail.");
            return;
          }
          __authUser = session.user;
          if (__recoveryPending || recoveryHashInfo() || recoveryURLPresent()) {
            __recoveryPending = true;
            showRecoveryScreen("");
            return;
          }
          const ok = await hydrateRemote();
          if (!ok) return;
          S.logged = true;
          S.sessionExpired = false;
          try { await runDayReminders(); } catch (e) {}
          if (S.route === "splash" || S.route === "auth" || S.route === "visitor") {
            const p = S.pendingHash;
            S.pendingHash = null;
            if (p) {
              location.hash = p;
              if (applyHash()) return;
            }
            S.route = "home";
            if (/^#\/login/.test(location.hash)) history.replaceState(null, "", location.pathname + location.search);
          }
          render();
        } catch (e) {
          console.warn("[MOVA][Supabase] Falha ao restaurar sessão.", e);
          render();
        }
      }
      A.saveRecoveryPw = async () => {
        const pw = val("recPw");
        const pw2El = document.getElementById("recPw2");
        const pw2 = pw2El ? pw2El.value.trim() : pw;
        if (pw.length < 6) return toast("Crie uma senha com pelo menos 6 caracteres");
        if (pw2El && pw2 !== pw) return toast("As senhas não são iguais. Confira e tente de novo.");
        const c = sbNow();
        if (!c) return toast("Sem conexão com o servidor. Tente de novo.");
        const r = await c.auth.updateUser({ password: pw });
        if (r.error) return toast(sbMessage(r.error) || "Não foi possível trocar a senha. Peça um novo link.");
        __recoveryPending = false;
        S.recoveryError = "";
        try {
          const clean = (location.pathname + location.search.replace(/([?&])recovery=1(&|$)/, (m, a, b) => (b ? a : "")).replace(/[?&]$/, "")) || location.pathname;
          history.replaceState(null, "", clean);
        } catch (e) {}
        let okProfile = false;
        try { okProfile = await hydrateRemote(); } catch (e) {}
        if (okProfile) {
          S.logged = true;
          S.sessionExpired = false;
          S.pendingHash = null;
          closeSheet();
          S.route = "home";
          render();
          toast("Senha atualizada. Você entrou na sua conta.");
        } else {
          closeSheet();
          S.route = "auth";
          render();
          toast("Senha atualizada. Entre com a nova senha.");
        }
      };

      A.login = async (arg, el) => {
        const email = val("loginId"), pw = $("#loginPw").value;
        if (!validEmail(email)) { releaseBtn(el); return toast("Informe um e-mail válido"); }
        if (pw.length < 6) { releaseBtn(el); return toast("Informe sua senha (mínimo 6 caracteres)"); }
        if (!once("login", 1500)) return;
        if (!sbOn()) {
          if (movaSupabaseConfig().configured || !window.MOVA_SUPABASE) {
            releaseBtn(el);
            return toast("Não foi possível iniciar o login. Abra a pasta completa do MOVA e recarregue.");
          }
          const res = _orig.signIn(email, pw);
          if (!res || !res.ok) { releaseBtn(el); return toast(apiErrorText(res && res.code)); }
          S.logged = true;
          loading("Entrando", 600);
          afterLogin();
          toast("Sessão de prévia iniciada neste aparelho. A autenticação real entra com o servidor.");
          return;
        }
        loading("Entrando", 900);
        if(A.login.pending)return;
        A.login.pending=true;
        S.apiError=null;
        let res;
        try { res = await api.auth.signIn(email, pw); }
        catch { res={ok:false,code:"NETWORK",message:"Não foi possível conectar. Confira a rede e tente novamente."}; }
        finally { A.login.pending=false;releaseBtn(el); }
        if (!res || !res.ok) {
          releaseBtn(el);
          S.apiError = res && res.code === "NETWORK" ? res.message : null;
          render();
          return toast((res && res.message) || apiErrorText(res && res.code));
        }
        afterLogin();
        runDayReminders().catch(() => {});
        toast("Bem-vindo de volta, " + String(S.user.name || "").split(" ")[0] + "!");
      };

      A.doSignup = async (arg, el) => {
        const fail = (msg) => { releaseBtn(el); return toast(msg); };
        const t = S.signupType || "usuario",
          n = val("suName"), em = val("suEmail"), ph = val("suPhone"), pw = val("suPw"), birth = val("suBirth");
        if (n.length < 2) return fail("Informe seu nome");
        if (!validContact(em)) return fail("E-mail inválido");
        if (ph && ph.replace(/\D/g, "").length < 10) return fail("Telefone inválido");
        if (pw.length < 6) return fail("Crie uma senha com pelo menos 6 caracteres");
        if (!birth) return fail("Informe sua data de nascimento");
        if (ageOf(birth) < 13) return fail("A MOVA é para maiores de 13 anos");
        if (!document.getElementById("suTerms").checked) return fail("Aceite os Termos pra continuar");
        let org = null;
        if (t === "empresa") {
          const oName = val("bzName"), cnpj = val("bzCnpj");
          if (oName.length < 2) return fail("Informe o nome da organização");
          if (!validCNPJ(cnpj)) return fail("CNPJ inválido — confere os dígitos");
          if (!validEmail(val("bzEmail"))) return fail("E-mail comercial inválido");
          if (!validPhone(val("bzPhone"))) return fail("Telefone comercial inválido");
          if (val("bzAddr").length < 5) return fail("Informe o endereço da empresa");
          if (val("bzResp").length < 2) return fail("Informe o responsável pela empresa");
          org = {
            name: oName, cat: document.getElementById("bzCat").value, cnpj,
            fantasy: val("bzFant") || oName, email: val("bzEmail"), phone: val("bzPhone"),
            addr: val("bzAddr"), resp: val("bzResp") || n, city: document.getElementById("suCity").value,
          };
        }
        const fullName = (n + " " + val("suLast")).trim();
        const username = val("suUser").replace("@", "").trim().toLowerCase();
        const city = document.getElementById("suCity").value;
        const marketing = document.getElementById("suMarketing").checked;
        if (!sbOn()) {
          _orig.resetCollections();
          if (org) api.orgs.create(org);
          S.draft = null; S.checkout = null; S.hist = []; S.params = {};
          api.auth.signUp({ id: uid(), accountType: t, name: fullName, user: username || norm(fullName).replace(/[^a-z0-9]+/g, "."), email: em, phone: ph, birth, city, bairro: "", bio: "", plan: "Starter", followers: 0, following: 0, styles: [], onboarded: false, role: null });
          S.prefs.consentTerms = true;
          S.prefs.marketing = marketing;
          S.user.onboarded = false;
          S.logged = true;
          S.signupDraft = {};
          track("signup_completed");
          notify("Sistema", t === "empresa" ? "Perfil empresarial criado nesta prévia local; não foi registrado no servidor." : "Perfil local criado nesta prévia; não foi registrado no servidor.");
          save();
          loading("Criando sua conta", 1000);
          afterLogin();
          cheer(t === "empresa" ? "Perfil empresarial pronto nesta prévia." : "Perfil pronto para explorar.");
          return;
        }
        loading("Criando sua conta", 1000);
        const res = await api.auth.signUp(
          { email: em, name: fullName },
          pw,
          {
            nome: fullName, username: username || null, tipo_conta: t, nascimento: birth,
            telefone: ph || null, cidade: city, consentimento_termos: true, consentimento_marketing: marketing,
          },
        );
        if (!res.ok) { releaseBtn(el); render(); return toast(res.message || apiErrorText(res.code)); }
        if (!res.session) {
          S.signupDraft = {};
          S.route = "auth";
          render();
          return sheet(
            "Confirme seu e-mail",
            `<p class="mute">Enviamos um link de confirmação para <b>${esc(em)}</b>. Depois de confirmar, entre na sua conta.</p>
 ${org ? `<p class="small mute">A organização <b>${esc(org.name)}</b> deve ser criada depois do primeiro login, em Perfil → Organizações, porque o banco exige uma sessão ativa. Nada de empresa foi salvo ainda.</p>` : ""}
 <button class="btn ghost" data-a="resendConfirm:${esc(em)}">Reenviar e-mail de confirmação</button>
 <button class="btn hot" data-a="close">Entendi</button>`,
          );
        }
        let warn = "";
        if (t === "empresa" && org) {
          const oRes = await api.orgs.create(org);
          if (!oRes || !oRes.ok) warn = (oRes && oRes.message) || "A conta foi criada, mas a organização não foi registrada.";
          else if (oRes.warning) warn = oRes.warning;
          if (oRes && oRes.ok) { try { await hydrateRemote(); } catch (e) {} }
        }
        S.logged = true;
        S.signupDraft = {};
        S.prefs.consentTerms = true;
        S.prefs.marketing = marketing;
        S.history = [];
        S.hist = [];
        S.params = {};
        track("signup_completed");
        save();
        afterLogin();
        if (warn) toast(warn);
        cheer(t === "empresa" ? "Perfil empresarial pronto." : "Perfil pronto para explorar.");
      };

      A.doRecover = async () => {
        const idc = val("recId");
        if (!validContact(idc)) return toast("Informe um e-mail ou telefone válido");
        if (!once("recover", 2500)) return;
        const res = await api.auth.resetPassword(idc);
        if (!res.ok) return toast(res.message || apiErrorText(res.code));
        if (!sbOn()) {
          sheet(
            "Recuperação de senha",
            `<p class="mute">Pedido registrado para <b>${esc(idc)}</b>.</p><p class="small mute">A recuperação real (envio de link por e-mail ou código por SMS/WhatsApp) entra quando o serviço de autenticação e mensagens do servidor for conectado. Nenhuma mensagem real foi enviada ainda.</p><button class="btn hot" data-a="go:auth">Voltar ao login</button>`,
          );
        } else if (res.delivery === "email") {
          sheet(
            "Recuperação de senha",
            `<p class="mute">Se este e-mail estiver cadastrado, o link de recuperação chega em instantes em <b>${esc(idc)}</b>.</p><p class="small mute">Abra o link neste aparelho para definir a nova senha.</p><button class="btn hot" data-a="go:auth">Voltar ao login</button>`,
          );
        } else {
          sheet(
            "Recuperação de senha",
            `<p class="mute">A recuperação por SMS/WhatsApp ainda não está ativa. Use o e-mail cadastrado na conta.</p><button class="btn hot" data-a="go:auth">Voltar ao login</button>`,
          );
        }
        track("password_recovery_requested");
      };

      api.waitlist.joinUser = async (entry) => {
        if (!sbOn()) {
          if (S.waitlistUsers.some((u) => norm(u.contact) === norm(entry.contact))) return { ok: false, code: "ALREADY_WAITING" };
          S.waitlistUsers.unshift({ ...entry });
          return { ok: true, entry: S.waitlistUsers[0] };
        }
        const c = sbNow();
        const r = await c.from("lista_espera_usuarios")
          .insert({ nome: entry.name, contato: entry.contact, cidade: entry.city || null, consentimento_lgpd: true, status: "aguardando" })
          .select("id").single();
        if (r.error) {
          if (sbCode(r.error) === "DUPLICATE") return { ok: false, code: "ALREADY_WAITING", message: API_MESSAGES.ALREADY_WAITING };
          return sbFail(r.error);
        }
        return { ok: true, entry: { id: r.data.id, name: entry.name, contact: entry.contact, city: entry.city || "", at: todayStr(), consent: true } };
      };
      A.joinUserWaitlist = async () => {
        const name = val("wlName"), contact = val("wlContact"), consent = document.getElementById("wlConsent");
        const city = document.getElementById("wlCity").value;
        if (name.length < 2) return toast("Informe seu nome (mínimo 2 letras)");
        if (!validContact(contact)) return toast("Informe um e-mail ou WhatsApp válido");
        if (!consent || !consent.checked) return toast("Marque o consentimento para podermos avisar");
        if (!once("waitlist", 2000)) return;
        const res = await api.waitlist.joinUser({ name, contact, city, at: todayStr(), consent: true });
        if (!res.ok) return toast(res.code === "ALREADY_WAITING" ? "Você já está na lista de espera" : res.message || "Não foi possível entrar na lista.");
        if (!sbOn()) {
          auditLog("Lista de espera de usuários", name + " · " + city, "Captura via login/vitrine");
          save();
          sheet(
            "Você entrou na lista",
            `<p class="mute"><b>${esc(name)}</b>, seu pedido foi registrado neste aparelho. O aviso real para <b>${esc(contact)}</b> será enviado por e-mail/WhatsApp quando o serviço de cadastro e avisos for conectado ao servidor.</p>
 <button class="btn hot" data-a="go:signup">Criar conta agora</button><button class="btn ghost" data-a="go:auth">Voltar ao login</button>`,
          );
          render();
          return;
        }
        sheet(
          "Você entrou na lista",
          `<p class="mute"><b>${esc(name)}</b>, seu contato <b>${esc(contact)}</b> foi registrado na lista de espera da MOVA.</p>
 <button class="btn hot" data-a="go:signup">Criar conta agora</button><button class="btn ghost" data-a="go:auth">Voltar ao login</button>`,
        );
        render();
      };

      A.logout = async () => {
        if (sbOn()) {
          const c = sbNow();
          __loggingOut = true;
          try { await c.auth.signOut(); } catch (e) {}
          __loggingOut = false;
          __remoteReady = false;
          __authUser = null;
          S = emptyState();
          S.route = "splash";
          closeSheet();
          render();
          loading();
          return;
        }
        api.auth.signOut();
        S.logged = false;
        S.route = "splash";
        S.hist = [];
        closeSheet();
        render();
        loading();
      };

      A.obDone = async () => {
        const city = document.getElementById("obCity") ? document.getElementById("obCity").value : S.user.city;
        const patch = { city, lat:S.user.lat??null,lng:S.user.lng??null, bairro: S.user.bairro || "", styles: S.user.styles || [], onboarded: true };
        if (sbOn()) {
          const r = await api.profile.update(patch);
          if (r && r.ok === false) return toast(r.message || "Não foi possível salvar seu onboarding.");
        } else {
          S.user.city = city;
          S.user.onboarded = true;
        }
        S.explore.city = S.user.city;
        save();
        const p = S.pendingHash;
        S.pendingHash = null;
        if (p) {
          location.hash = p;
          if (applyHash()) return;
        }
        go("home");
        cheer("Pronto! Festas de " + S.user.city + " pra você");
      };
      A.obSkip = () => {
        S.user.onboarded = true;
        S.explore.city = S.user.city;
        if (sbOn()) api.profile.update({ onboarded: true }).then(() => {}, () => {});
        else save();
        go("home");
        toast("Sem problema — dá pra ajustar cidade e estilos no perfil depois");
      };

      A.saveAgeGate = async (id) => {
        const birth = val("ageBirth");
        if (!birth) return toast("Informe sua data de nascimento");
        if (ageOf(birth) < 13) return toast("A MOVA é para maiores de 13 anos");
        const e = ev(id);
        const need = (e && parseInt(e.age)) || 0;
        const r = await api.profile.update({ birth });
        if (r && r.ok === false) return toast(r.message || "Não foi possível salvar a data.");
        const retry = A._ageRetry;
        A._ageRetry = null;
        save();
        if (need && ageOf(birth) < need) {
          closeSheet();
          render();
          return toast("Esta festa é " + e.age + ". Sua conta não atinge a idade mínima.");
        }
        closeSheet();
        render();
        if (typeof retry === "function") retry();
        else toast("Idade confirmada");
      };

      A.saveSettings = async () => {
        const name = val("setName"), user = val("setUser").replace("@", ""), email = val("setEmail"),
          phone = val("setPhone"), birth = val("setBirth"), bio = val("setBio"),
          city = document.getElementById("setCity").value;
        if (name.length < 2) return toast("Nome muito curto");
        if (!/^[a-z0-9._]{3,30}$/i.test(user)) return toast("Usuário: 3–30 letras, números, ponto ou _");
        if (api.people.list().some((p) => norm(p.user) === norm(user) && (!sbOn() || p._id !== S.user.id))) return toast("@" + user + " já está em uso");
        if (!validEmail(email)) return toast("E-mail inválido — nada foi salvo");
        if (phone && !validPhone(phone)) return toast("Telefone inválido — nada foi salvo");
        if (birth && ageOf(birth) < 13) return toast("A MOVA é para maiores de 13 anos — nada foi salvo");
        if (!sbOn()) {
          api.profile.update({ name, user, email, phone, birth, city, bio });
          save();
          toast("Dados salvos");
          render();
          return;
        }
        const emailChanged = norm(email) !== norm(S.user.email);
        const r = await api.profile.update({ name, user: user.toLowerCase(), phone, birth, city, bio });
        if (r && r.ok === false) {
          render();
          return toast(r.code === "DUPLICATE" || /usuário/i.test(r.message || "") ? "@" + user + " já está em uso" : r.message || "Não foi possível salvar.");
        }
        if (emailChanged) {
          const c = sbNow();
          const er = await c.auth.updateUser({ email });
          if (er.error) { render(); return toast("Perfil salvo, mas o e-mail não mudou: " + sbMessage(er.error)); }
          sheet(
            "Confirme o novo e-mail",
            `<p class="mute">Enviamos um link de confirmação para <b>${esc(email)}</b>. O e-mail da conta só muda depois da confirmação.</p><button class="btn hot" data-a="close">Entendi</button>`,
          );
        }
        save();
        toast("Dados salvos");
        render();
      };
      A.changePw = async () => {
        const pw = val("newPw");
        if (pw.length < 6) return toast("Senha muito curta (mínimo 6 caracteres)");
        if (!sbOn()) return toast("Alteração de senha entra quando o Supabase Auth for conectado. Nada foi alterado.");
        const c = sbNow();
        const r = await c.auth.updateUser({ password: pw });
        if (r.error) return toast(sbMessage(r.error));
        toast("Senha alterada");
      };
      A.pref = async (key) => {
        if (!sbOn()) {
          S.prefs[key] = !S.prefs[key];
          toast("Preferência atualizada");
          render();
          return;
        }
        const next = !S.prefs[key];
        const r = await api.profile.update({ [key]: next });
        if (r && r.ok === false) { render(); return toast(r.message || "Não foi possível salvar a preferência."); }
        S.prefs[key] = next;
        toast("Preferência atualizada");
        render();
      };
      A.saveOrg = async (id) => {
        const o = S.orgs.find((x) => x.id === id);
        if (!o) return toast("Organização não encontrada");
        const patch = { name: val("orgName") || o.name, email: val("orgEmail"), addr: val("orgAddr") };
        const r = await api.orgs.update(id, patch);
        if (r && r.ok === false) return toast(r.message || "Não foi possível salvar a organização.");
        if (!sbOn()) save();
        closeSheet();
        toast("Organização atualizada");
        render();
      };
      A.doBizSignup = async () => {
        const name = val("bzName");
        if (name.length < 2) return toast("Informe o nome da organização");
        if (val("bzCnpj") && !validCNPJ(val("bzCnpj"))) return toast("CNPJ inválido — confere os dígitos");
        if (val("bzEmail") && !validEmail(val("bzEmail"))) return toast("E-mail comercial inválido");
        const org = {
          name, fantasia: val("bzFant") || name, cnpj: val("bzCnpj"), cat: document.getElementById("bzCat").value,
          email: val("bzEmail"), phone: val("bzPhone"), addr: val("bzAddr"), plan: "Starter", verified: false,
          members: [{ name: "Você", role: "Proprietário", perms: PERMS }],
        };
        const r = await api.orgs.create(org);
        if (r && r.ok === false) return toast(r.message || "Não foi possível criar a organização.");
        if (sbOn()) { try { await hydrateRemote(); } catch (e) {} }
        save();
        toast(r && r.warning ? "Organização criada com aviso: " + r.warning : "Organização criada: " + name);
        go("orgs");
      };
      A.doDeleteAccount = () => {
        if (sbOn()) {
          return sheet(
            "Exclusão de conta em breve",
            `<p class="mute">Apagar a conta e todos os dados no servidor exige uma função segura no backend (Edge Function), que ainda não está conectada. Nada foi apagado.</p><button class="btn hot" data-a="close">Entendi</button>`,
          );
        }
        localStorage.removeItem("movaBetaStateV4");
        S = emptyState();
        migrate();
        closeSheet();
        S.route = "splash";
        render();
        toast("Dados locais removidos.");
      };
      A.doReset = () => {
        localStorage.removeItem("movaBetaStateV4");
        S = emptyState();
        closeSheet();
        S.route = "splash";
        render();
        toast(sbOn() ? "Cache local removido. Sua conta e seus dados continuam no servidor." : "Dados locais removidos.");
      };

      /* ===== FASE 2 · FESTAS: CRIAR, EDITAR, STATUS, CUPONS ===== */
      const __publishDraftBase = publishDraft;
      function eventPayloadFromDraft(d, status) {
        const orgSel = S.orgs.find((o) => o.name === d.org) || null;
        const hasPrice = (d.lots || []).some((l) => +l.price > 0);
        const keepPoint=(!d.markedPlace || d.markedPlace===d.place && d.markedCity===d.city) && Number.isFinite(d.lat)&&Number.isFinite(d.lng);
        const co = keepPoint?[d.lat,d.lng]:[null,null];
        const payload = {
          nome: String(d.name || "").trim(),
          categoria: d.cat || "Festas",
          descricao: d.about || null,
          organizacao_id: orgSel ? orgSel.id : null,
          organizador_nome_publico: orgSel ? orgSel.name : S.user.name,
          status: EV_STATUS_TO[status] || "rascunho",
          visibilidade: EV_VIS_TO[d.visibility] || "publico",
          tipo: d.type === "Pago" || hasPrice ? "pago" : "gratuito",
          comeca_em: toISO(d.date, d.time),
          termina_em: endISO(d.date, d.time, d.end),
          online: !!d.online,
          local_nome: d.place || null,
          endereco: d.addr || null,
          cidade: d.city || S.user.city || null,
          idade_minima: parseInt(d.age) || 0,
          capacidade: Math.max(1, +d.cap || 1),
          estilos: d.styles || [],
          beneficios: d.perks || [],
          estacionamento: (d.perks || []).includes("Estacionamento"),
          regras: d.rules || null,
          acessibilidade: d.access || null,
          contato_publico: d.contact || null,
          politica_cancelamento: d.cancelPolicy || null,
          capa_url: d.coverUrl || null,

          latitude: co[0],
          longitude: co[1],
        };
        return { payload, orgSel };
      }
      const seedColumnMissing = (err) =>
        !!(err && /capa_seed/i.test(String(err.message || "") + " " + String(err.details || "")));
      const withoutSeed = (payload) => {
        const p = Object.assign({}, payload);
        delete p.capa_seed;
        return p;
      };
      function lotRowFromDraft(l, i) {
        return {
          nome: String(l.name || "").trim(), preco_centavos: cents(l.price), estoque: Math.max(0, +l.stock || 0),
          limite_por_pessoa: Math.max(1, +l.limit || 1), vendas_ate: l.to ? toISO(l.to, "23:59") : null,
          ativo: l.active !== false, ordem: i,
        };
      }
      async function createEventRemote(d, status) {
        const c = sbNow(), uid = S.user.id;
        const { payload } = eventPayloadFromDraft(d, status);
        payload.organizador_id = uid;
        payload.criado_por = uid;
        payload.origem = S.user.accountType === "empresa" ? "empresa" : "usuario";
        const ins0 = await c.from("festas").insert(payload).select("id").single();
        let ins = ins0;
        let warning = "";
        let seedOff = false;
        if (ins.error && seedColumnMissing(ins.error)) {
          seedOff = true;
          ins = await c.from("festas").insert(withoutSeed(payload)).select("id").single();
          if (!ins.error) warning = "A festa foi salva, mas a capa escolhida precisa do SQL sql-pacote-6-capa-seed.sql.";
        }
        if (ins.error) return sbFail(ins.error);
        const id = ins.data.id;
        d.savedPartyId=id;
        const lotes = (d.lots || []).map((l, i) => Object.assign({ festa_id: id }, lotRowFromDraft(l, i)));
        if (lotes.length) {
          const lr = await c.from("lotes").insert(lotes);
          if (lr.error) warning = "A festa foi salva, mas os lotes não: " + sbMessage(lr.error);
        }
        if (d.recurring) {
          const second = JSON.parse(JSON.stringify(payload));
          const s = new Date(payload.comeca_em);
          s.setDate(s.getDate() + 7);
          second.comeca_em = s.toISOString();
          if (payload.termina_em) {
            const e2 = new Date(payload.termina_em);
            e2.setDate(e2.getDate() + 7);
            second.termina_em = e2.toISOString();
          }
          const r2 = await c.from("festas").insert(seedOff ? withoutSeed(second) : second).select("id").single();
          if (r2.error) {
            warning = sbCode(r2.error) === "LIMITE_PLANO"
              ? "A primeira ocorrência foi publicada; a recorrente não pôde ser criada por limite do plano."
              : "A primeira ocorrência foi publicada; a recorrente falhou: " + sbMessage(r2.error);
          } else {
            const l2 = (d.lots || []).map((l, i) => Object.assign({ festa_id: r2.data.id }, lotRowFromDraft(l, i)));
            if (l2.length) await c.from("lotes").insert(l2);
          }
        }
        return { ok: true, id, warning };
      }
      async function updateEventRemote(d, status) {
        const c = sbNow();
        const id = d.editId;
        const { payload } = eventPayloadFromDraft(d, status);
        let r = await c.from("festas").update(payload).eq("id", id);
        let warning = "";
        if (r.error && seedColumnMissing(r.error)) {
          r = await c.from("festas").update(withoutSeed(payload)).eq("id", id);
          if (!r.error) warning = "Alterações salvas, mas a capa escolhida precisa do SQL sql-pacote-6-capa-seed.sql.";
        }
        if (r.error) return sbFail(r.error);
        const cur = ev(id);
        const existing = cur ? (cur.lots || []).map((l) => l.id) : [];
        const keep = [];
        for (let i = 0; i < (d.lots || []).length; i++) {
          const l = d.lots[i];
          const row = lotRowFromDraft(l, i);
          if (existing.includes(l.id)) {
            keep.push(l.id);
            const ru = await c.from("lotes").update(row).eq("id", l.id);
            if (ru.error && !warning) warning = sbMessage(ru.error);
          } else {
            const ri = await c.from("lotes").insert(Object.assign({ festa_id: id }, row)).select("id").single();
            if (ri.error) { if (!warning) warning = sbMessage(ri.error); } else keep.push(ri.data.id);
          }
        }
        const drop = existing.filter((x) => !keep.includes(x));
        if (drop.length) await c.from("lotes").delete().in("id", drop);
        return { ok: true, id, warning };
      }
      
      publishDraft = async function (status) {
        if(publishingParty)return;
        publishingParty=true;
        const button=document.querySelector('.wiz [data-a="next"]');
        const label=button?.textContent;
        if(button){button.disabled=true;button.textContent="Salvando…"}
        try{
        if(!sbOn())return toast("Conecte-se ao MOVA para publicar.");
        readDraft();
        const d = S.draft;
        if (!d) return;
        if (status === "Publicado") {
          if (!d.name || d.name.trim().length < 3) { toast("Dá um nome pra festa"); d.step = 1; render(); return; }
          if (!d.place || d.place.trim().length < 2) { toast("Informe o local/bairro da festa"); d.step = 2; render(); return; }
          if (!d.date || daysLeft(d.date) < 0) { toast("Data no passado não rola"); d.step = 2; render(); return; }
          if (!(d.cap >= 1 && d.cap <= 100000)) { toast("Capacidade fora do razoável"); d.step = 2; render(); return; }
          if (isMinor() && (parseInt(d.age) || 0) >= 18) { toast("Conta menor de 18 não organiza festa 18+"); d.step = 2; render(); return; }
          if (!d.editId) {
            const stock = d.lots.reduce((a, l) => a + (+l.stock || 0), 0);
            if (stock > d.cap) { toast("Estoque dos lotes (" + stock + ") maior que a capacidade (" + d.cap + ")"); d.step = 4; render(); return; }
            if (d.lots.some((l) => !(l.price >= 0) || !(l.limit >= 1))) { toast("Confira preço e limite por pessoa dos lotes"); d.step = 4; render(); return; }
            if (d.lots.some((l) => !l.name || l.name.trim().length < 2)) { toast("Nomeie cada lote"); d.step = 4; render(); return; }
          }
        }
        // [SUPABASE] A cota mensal é conferida pelo banco (trigger + erro LIMITE_PLANO); o front não bloqueia antes.
        loading(d.editId ? "Salvando alterações" : status === "Rascunho" ? "Salvando rascunho" : "Publicando evento", 900);
        const res = d.editId ? await updateEventRemote(d,status) : await createEventRemote(d,status);
        if (!res || !res.ok) {
          render();
          if (res && res.code === "LIMITE_PLANO") {
            await refreshQuota();
            return showPlanLimit();
          }
          return toast((res && res.message) || "Não foi possível salvar o evento.");
        }

        d.savedPartyId=res.id;
        if(button)button.textContent="Finalizando…";
        const warnings=res.warning?[res.warning]:[];
        const usePhoto=!!draftCover(d);
        if(await savePhotos(d,res.id))warnings.push("Confira as fotos e a capa na edição do evento.");
        if(!usePhoto && !d.coverUrl && d.img!=null){
          try{
            const data=await (await fetch(scene(+d.img))).blob();
            const r=await movaUpload("capas",res.id+"/"+uid()+".jpg",new File([data],"capa.jpg",{type:"image/jpeg"}));
            if(!r.ok)throw Error();
            const up=await sbNow().from("festas").update({capa_url:r.url}).eq("id",res.id);
            if(up.error)throw up.error;
          }catch{warnings.push("A capa não foi salva. Edite a festa para reenviar.")}
        }
        const result=await sbNow().from("festas").select("*, organizacoes(nome, verificada, logo_url, capa_url, descricao, categoria, cidade, slug), lotes(*), festa_midias(*)").eq("id",res.id).single();
        if(result.error || !result.data)throw Error();
        const saved=mapEvent(result.data),old=ev(res.id);
        if(old){
          for(const key of ["expenses","guests","team","coupons","waitlist","n","interest"])saved[key]=old[key];
          Object.assign(old,saved);
        }else S.events.unshift(saved);
        S.eventsUnavailable=false;
        S.draft=null;
        S.hist=S.hist.filter(x=>x!=="create"&&x!=="createIntro");
        S.route="organizer";
        go(status==="Rascunho"?"organizer":"event",{id:res.id});
        if(warnings.length)sheet("Festa salva",`<p>${esc(warnings.join(" "))}</p><button class="btn hot" data-a="close">Entendi</button>`);
        else cheer(status==="Rascunho"?"Rascunho salvo.":"Evento publicado!");
        }catch(error){
          console.warn("[MOVA] Falha ao finalizar evento",error?.message);
          if(S.draft?.savedPartyId || !S.draft){
            S.draft=null;S.route="organizer";render();
            toast("Evento salvo. Atualize a Central e confira os lotes e as fotos.");
          }else toast("Falha ao salvar. Confira sua conexão e os dados da festa.");
        }finally{
          publishingParty=false;
          if(button){button.disabled=false;button.textContent=label}
        }
      };








      api.events.save = (event) => _orig.eventSave(event);
      api.events.remove = async (id) => {
        if (!sbOn()) return _orig.eventRemove(id);
        const c = sbNow();
        const r = await c.from("festas").delete().eq("id", String(id));
        if (r.error) return sbFail(r.error);
        S.events = S.events.filter((e) => e.id !== String(id) && e.id !== id);
        return { ok: true };
      };
      api.events.setStatus = async (id, status) => {
        if (!sbOn()) return _orig.eventStatus(id, status);
        const c = sbNow();
        const r = await c.from("festas").update({ status: EV_STATUS_TO[status] || "rascunho" }).eq("id", String(id));
        if (r.error) return sbFail(r.error);
        const e = ev(id);
        if (e) e.status = status;
        return { ok: true, event: e || null };
      };
      api.events.setConciergeStatus = (event, status) => {
        if (!sbOn()) {
          if (event && event.concierge) event.concierge.status = status;
          return event ? event.concierge : null;
        }
        return event && event.concierge ? event.concierge : null;
      };
      api.events.addCoupon = async (event, coupon) => {
        if (!sbOn()) return _orig.addCoupon(event, coupon);
        const c = sbNow();
        const row = {
          festa_id: event.id, codigo: coupon.code,
          desconto_percentual: coupon.kind === "%" ? +coupon.off : null,
          desconto_centavos: coupon.kind === "%" ? null : cents(coupon.off),
          limite_usos: coupon.limit || null,
          valido_ate: coupon.until ? toISO(coupon.until, "23:59") : null,
          ativo: true,
        };
        const r = await c.from("cupons").insert(row).select("*").single();
        if (r.error) return sbFail(r.error);
        const mapped = mapCoupon(r.data);
        if (event && Array.isArray(event.coupons)) event.coupons.push(mapped);
        return { ok: true, coupon: mapped };
      };
      api.events.removeCoupon = async (event, code) => {
        if (!sbOn()) return _orig.removeCoupon(event, code);
        const c = sbNow();
        const r = await c.from("cupons").delete().eq("festa_id", event.id).eq("codigo", code);
        if (r.error) return sbFail(r.error);
        if (event && Array.isArray(event.coupons)) event.coupons = event.coupons.filter((cp) => cp.code !== code);
        return { ok: true };
      };
      A.doArchiveEvent = async (id) => {
        const r = await api.events.setStatus(id, "Arquivado");
        if (r && r.ok === false) return toast(r.message || "Não foi possível arquivar.");
        closeSheet();
        toast("Evento arquivado");
        go("organizer");
      };
      A.cancelEvent = async (id) => {
        const r = await api.events.setStatus(id, "Cancelado");
        if (r && r.ok === false) return toast(r.message || "Não foi possível cancelar.");
        notify("Eventos", "Evento cancelado: " + (ev(id) ? ev(id).name : ""));
        closeSheet();
        toast("Evento cancelado");
        go("organizer");
      };
      A.deleteEvent = async (id) => {
        const e = ev(id);
        if (!e || !(e.mine || S.user.role === "admin")) return toast("Sem permissão para excluir este evento.");
        const r = await api.events.remove(id);
        if (r && r.ok === false) return toast(r.message || "Não foi possível excluir.");
        closeSheet();
        toast("Evento excluído");
        go("organizer");
      };
      A.createCoupon = async (id) => {
        const code = val("newCoupon").toUpperCase().replace(/[^A-Z0-9]/g, "");
        const off = +val("newCouponOff");
        if (code.length < 4) return toast("Use pelo menos 4 caracteres");
        if (!(off > 0 && off <= 80)) return toast("Desconto entre 1% e 80%");
        const e = ev(id);
        if (!e) return;
        const r = await api.events.addCoupon(e, { code, off, kind: "%", uses: 0, limit: 100, until: e.date });
        if (r && r.ok === false) return toast(r.message || "Não foi possível criar o cupom.");
        toast("Cupom " + code + " criado");
        render();
      };
      A.delCoupon = async (arg) => {
        const [id, code] = arg.split("|");
        const e = ev(id);
        if (!e) return;
        const r = await api.events.removeCoupon(e, code);
        if (r && r.ok === false) return toast(r.message || "Não foi possível excluir o cupom.");
        render();
      };

      /* ===== FASE 3 · RSVP, INGRESSOS, LISTA DE ESPERA, SALVOS E INTERESSE ===== */
      const __A = {
        toggleGoing: A.toggleGoing, toggleSave: A.toggleSave, toggleInterest: A.toggleInterest,
        followOrg: A.followOrg, followPerson: A.followPerson, joinWaitlist: A.joinWaitlist,
        leaveWaitlist: A.leaveWaitlist, offerWaitlist: A.offerWaitlist,
        addGuest: A.addGuest, invitePerson: A.invitePerson, guestRsvp: A.guestRsvp, guestVip: A.guestVip,
        guestPlus: A.guestPlus, guestRemove: A.guestRemove, scanNext: A.scanNext, manualCheckin: A.manualCheckin,
      };
      api.rsvp.confirm = async (event, guest) => {
        if (!sbOn()) return _orig.rsvpConfirm(event, guest);
        const c = sbNow();
        const wasGoing = S.going.includes(event.id) || S.going.includes(String(event.id));
        const r = await safeQ(c.rpc("confirmar_presenca", { p_festa_id: event.id }), null);
        if (r.error) return sbFail(r.error);
        const row = Array.isArray(r.data) ? r.data[0] : r.data;
        if (!S.going.includes(event.id)) S.going.push(event.id);
        if (row && row.ingresso_id) await refreshTickets();
        await refreshCount(event.id);
        delete S.waitlists[event.id];
        return { ok: true, already: wasGoing, ingresso: row && row.ingresso_id ? { id: row.ingresso_id, code: row.codigo_qr || "" } : null };
      };
      api.rsvp.cancel = async (event, name) => {
        if (!sbOn()) return _orig.rsvpCancel(event, name);
        const c = sbNow();
        const r = await safeQ(c.rpc("cancelar_presenca", { p_festa_id: event.id }), null);
        if (r.error) return sbFail(r.error);
        S.going = S.going.filter((id) => id !== event.id && id !== String(event.id));
        await refreshTickets();
        await refreshCount(event.id);
        return { ok: true };
      };
      A.toggleGoing = async (id) => {
        if (!sbOn()) return __A.toggleGoing(id);
        const e = ev(id);
        if (!e) return;
        if (!ageGate(e, () => A.toggleGoing(id))) return;
        if (!once("rsvp:" + id)) return;
        if (api.rsvp.has(id)) {
          const res = await api.rsvp.cancel(e, S.user.name);
          render();
          if (!res.ok) return toast(res.message || "Não foi possível cancelar a presença.");
          return toast("Presença cancelada. O ingresso não vale mais.");
        }
        const res = await api.rsvp.confirm(e, {});
        if (!res.ok) {
          if (res.code === "NASCIMENTO_NECESSARIO") {
            A._ageRetry = () => A.toggleGoing(id);
            sheet(
              "Confirme sua data de nascimento",
              `<p class="mute">Esta festa é <b>${esc(e.age)}</b>. Informe sua data de nascimento para confirmar.</p>
 <label class="fl">Data de nascimento<input type="date" id="ageBirth" max="${todayStr()}"></label>
 <button class="btn hot" data-a="saveAgeGate:${e.id}">Confirmar</button>`,
            );
            return;
          }
          render();
          return toast(res.message || "Não foi possível confirmar presença.");
        }
        if (res.code === "FESTA_LOTADA") {
          render();
          return toast(res.message);
        }
        track("rsvp_confirmed");
        render();
        if (res.ingresso) cheer("Presença confirmada! Seu ingresso gratuito está na carteira.");
        else cheer("Presença confirmada!");
      };

      api.tickets.issueRsvp = (event, holder) => {
        if (!sbOn()) return _orig.ticketRsvp(event, holder);
        return { ok: false, message: "O ingresso é emitido pela função confirmar_presenca." };
      };
      api.tickets.removeRsvp = (eventId) => {
        if (!sbOn()) return _orig.ticketRemoveRsvp(eventId);
        return false;
      };

      api.saved.toggle = (id) => {
        if (!sbOn()) return _orig.savedToggle(id);
        return savedToggleRemote(id);
      };
      async function savedToggleRemote(id) {
        const c = sbNow(), u = S.user.id, fid = String(id);
        const on = !(S.saved.includes(fid) || S.saved.includes(id));
        if (on) {
          const r = await c.from("salvos").insert({ usuario_id: u, festa_id: fid });
          if (r.error) return sbFail(r.error);
          S.saved.push(fid);
        } else {
          const r = await c.from("salvos").delete().eq("usuario_id", u).eq("festa_id", fid);
          if (r.error) return sbFail(r.error);
          S.saved = S.saved.filter((x) => x !== fid && x !== id);
        }
        return { ok: true, on };
      };
      api.interest.toggle = (id) => {
        if (!sbOn()) return _orig.interestToggle(id);
        return interestToggleRemote(id);
      };
      async function interestToggleRemote(id) {
        const c = sbNow(), u = S.user.id, fid = String(id);
        const on = !(S.interest.includes(fid) || S.interest.includes(id));
        let r;
        if (on) r = await c.from("interesses").insert({ usuario_id: u, festa_id: fid });
        else r = await c.from("interesses").delete().eq("usuario_id", u).eq("festa_id", fid);
        if (r.error) return sbFail(r.error);
        if (on) S.interest.push(fid);
        else S.interest = S.interest.filter((x) => x !== fid && x !== id);
        const e = ev(id);
        if (e) {
          const ci = await safeQ(c.rpc("contagem_interesses", { p_festa_id: fid }), null);
          if (ci.data != null) e.interest = Number(ci.data) || 0;
        }
        return { ok: true, on };
      };
      function orgIdOf(name) {
        const e = S.events.find((x) => x.org === name && x.orgId);
        if (e) return e.orgId;
        const o = S.orgs.find((x) => x.name === name);
        return o ? o.id : null;
      }
      api.follows.toggleOrg = (name) => {
        if (!sbOn()) return _orig.followOrg(name);
        return followOrgRemote(name);
      };
      async function followOrgRemote(name) {
        const c = sbNow(), u = S.user.id;
        const oid = orgIdOf(name);
        if (!oid) return { ok: false, message: "Este organizador ainda não tem uma organização para seguir." };
        const on = !S.followingOrgs.includes(name);
        let r;
        if (on) r = await c.from("follows").insert({ seguidor_id: u, organizacao_id: oid });
        else r = await c.from("follows").delete().eq("seguidor_id", u).eq("organizacao_id", oid);
        if (r.error) return sbFail(r.error);
        if (on) S.followingOrgs.push(name);
        else S.followingOrgs = S.followingOrgs.filter((x) => x !== name);
        return { ok: true, on };
      };
      api.follows.togglePerson = (username) => {
        if (!sbOn()) return _orig.followPerson(username);
        return followPersonRemote(username);
      };
      async function followPersonRemote(username) {
        const c = sbNow(), u = S.user.id;
        const p = S.people.find((x) => norm(x.user) === norm(username));
        if (!p || !p._id) return { ok: false, message: "Perfil não encontrado." };
        if (p._id === u) return { ok: false, message: "Você não pode seguir a si mesmo." };
        const on = !S.followingPeople.some((x) => norm(x) === norm(username));
        let r;
        if (on) r = await c.from("follows").insert({ seguidor_id: u, seguido_id: p._id });
        else r = await c.from("follows").delete().eq("seguidor_id", u).eq("seguido_id", p._id);
        if (r.error) return sbFail(r.error);
        if (on) S.followingPeople.push(p.user);
        else S.followingPeople = S.followingPeople.filter((x) => norm(x) !== norm(username));
        return { ok: true, on };
      };
      A.toggleSave = async (id) => {
        if (!sbOn()) return __A.toggleSave(id);
        const res = await api.saved.toggle(id);
        if (!res || res.ok === false) { render(); return toast((res && res.message) || "Não foi possível salvar."); }
        render();
        if (res.on) cheer("Guardado pra não perder");
        else toast("Removido dos salvos");
      };
      A.toggleInterest = async (id) => {
        if (!sbOn()) return __A.toggleInterest(id);
        const res = await api.interest.toggle(id);
        if (!res || res.ok === false) { render(); return toast((res && res.message) || "Não foi possível marcar interesse."); }
        render();
        if (res.on) cheer("Boa! Tá no seu radar.");
        else toast("Interesse removido");
      };
      A.followOrg = async (o) => {
        if (!sbOn()) return __A.followOrg(o);
        const res = await api.follows.toggleOrg(o);
        if (!res || res.ok === false) return toast((res && res.message) || "Não foi possível seguir agora.");
        toast(res.on ? "Seguindo " + o : "Deixou de seguir " + o);
        render();
      };
      A.followPerson = async (u) => {
        if (!sbOn()) return __A.followPerson(u);
        const res = await api.follows.togglePerson(u);
        if (!res || res.ok === false) return toast((res && res.message) || "Não foi possível seguir agora.");
        toast(res.on ? "Seguindo @" + u : "Deixou de seguir @" + u);
        render();
      };

      api.waitlist.eventJoin = async (eventId) => {
        if (!sbOn()) return _orig.eventJoin(eventId);
        const c = sbNow();
        const r = await safeQ(c.rpc("entrar_lista_espera", { p_festa_id: eventId }), null);
        if (r.error) return sbFail(r.error);
        S.waitlists[eventId] = { id: r.data, pos: null, since: todayStr(), status: "Aguardando vaga" };
        return { ok: true, entry: S.waitlists[eventId] };
      };
      api.waitlist.eventLeave = async (eventId) => {
        if (!sbOn()) return _orig.eventLeave(eventId);
        const c = sbNow();
        const r = await safeQ(c.rpc("sair_lista_espera", { p_festa_id: eventId }), null);
        if (r.error) return sbFail(r.error);
        delete S.waitlists[eventId];
        return { ok: true };
      };
      A.joinWaitlist = async (id) => {
        if (!sbOn()) return __A.joinWaitlist(id);
        const event = ev(id);
        if (!event) return toast("Evento não encontrado.");
        const r = await api.waitlist.eventJoin(id);
        if (!r || r.ok === false) return toast((r && r.message) || "Não foi possível entrar na lista de espera.");
        render();
        toast("Você entrou na lista de espera. Avisamos quando abrir uma vaga.");
      };
      A.leaveWaitlist = async (id) => {
        if (!sbOn()) return __A.leaveWaitlist(id);
        const r = await api.waitlist.eventLeave(id);
        if (!r || r.ok === false) return toast((r && r.message) || "Não foi possível sair da lista.");
        render();
        toast("Você saiu da lista de espera");
      };
      A.offerWaitlist = async (arg) => {
        if (!sbOn()) return __A.offerWaitlist(arg);
        const [id] = arg.split("|");
        const c = sbNow();
        const r = await safeQ(c.rpc("oferecer_vaga_lista_espera", { p_festa_id: id, p_prazo_horas: 12 }), null);
        if (r.error) return toast(sbMessage(r.error) || "Não foi possível oferecer a vaga.");
        if (!r.data) return toast("Ninguém na fila de espera.");
        const wl = await safeQ(c.from("lista_espera_festas").select("*, perfis(nome)").in("festa_id", [id]).in("status", ["aguardando", "vaga_oferecida"]).order("criado_em", { ascending: true }), []);
        const e = ev(id);
        if (e && !wl.error) {
          e.waitlist = (wl.data || []).map((w) => {
            const p = Array.isArray(w.perfis) ? w.perfis[0] : w.perfis;
            return { id: w.id, name: (p && p.nome) || "Participante", status: w.status === "vaga_oferecida" ? "Vaga oferecida" : "Aguardando vaga", userId: w.usuario_id, since: dateISO(w.criado_em) };
          });
        }
        toast("Vaga oferecida. A pessoa foi notificada no app.");
        render();
      };

      api.guests.add = async (event, guest) => {
        if (!sbOn()) return _orig.guestAdd(event, guest);
        const c = sbNow();
        const r = await c.from("confirmados").insert({
          festa_id: event.id, nome: guest.name, origem: "manual", contato: guest.contato || null,
          rsvp: RSVP_TO[guest.rsvp] || "pendente", vip: !!guest.vip, acompanhantes: Math.min(20, +guest.plus || 0),
        }).select("*").single();
        if (r.error) return sbFail(r.error);
        const g = mapGuest(r.data, event);
        event.guests.unshift(g);
        await refreshCount(event.id);
        return { ok: true, guest: g };
      };
      api.guests.removeAt = async (event, index) => {
        if (!sbOn()) return _orig.guestRemoveAt(event, index);
        const g = event && event.guests ? event.guests[+index] : null;
        if (!g || !g.id) return { ok: false, message: "Convidado não encontrado." };
        const c = sbNow();
        const r = await c.from("confirmados").delete().eq("id", g.id).eq("festa_id", event.id);
        if (r.error) return sbFail(r.error);
        event.guests.splice(+index, 1);
        await refreshCount(event.id);
        return { ok: true };
      };
      api.guests.setRsvp = async (event, index, rsvp) => {
        if (!sbOn()) return _orig.guestSetRsvp(event, index, rsvp);
        const g = event && event.guests ? event.guests[+index] : null;
        if (!g || !g.id) return { ok: false, message: "Convidado não encontrado." };
        const c = sbNow();
        const db = RSVP_TO[rsvp] || "pendente";
        const r = await c.from("confirmados").update({ rsvp: db }).eq("id", g.id).eq("festa_id", event.id);
        if (r.error) return sbFail(r.error);
        g.rsvp = RSVP_FROM[db] || rsvp;
        await refreshCount(event.id);
        return { ok: true };
      };
      api.guests.toggleVip = async (event, index) => {
        if (!sbOn()) return _orig.guestVip(event, index);
        const g = event && event.guests ? event.guests[+index] : null;
        if (!g || !g.id) return { ok: false, message: "Convidado não encontrado." };
        const c = sbNow();
        const r = await c.from("confirmados").update({ vip: !g.vip }).eq("id", g.id).eq("festa_id", event.id);
        if (r.error) return sbFail(r.error);
        g.vip = !g.vip;
        return { ok: true };
      };
      api.guests.addPlus = async (event, index) => {
        if (!sbOn()) return _orig.guestPlus(event, index);
        const g = event && event.guests ? event.guests[+index] : null;
        if (!g || !g.id) return { ok: false, message: "Convidado não encontrado." };
        if ((g.plus || 0) >= 20) return { ok: false, message: "Limite de 20 acompanhantes por convidado." };
        const c = sbNow();
        const next = (g.plus || 0) + 1;
        const r = await c.from("confirmados").update({ acompanhantes: next }).eq("id", g.id).eq("festa_id", event.id);
        if (r.error) return sbFail(r.error);
        g.plus = next;
        await refreshCount(event.id);
        return { ok: true };
      };
      api.guests.checkIn = async (event, index) => {
        if (!sbOn()) return _orig.guestCheckIn(event, index);
        const g = event && event.guests ? event.guests[+index] : null;
        if (!g || !g.id) return sbFail({ message: "CONFIRMADO_NAO_ENCONTRADO" });
        const c = sbNow();
        const r = await safeQ(c.rpc("checkin_confirmado", { p_confirmado_id: g.id }), null);
        if (r.error) return sbFail(r.error);
        g.inside = true;
        return { ok: true, guest: g };
      };
      A.addGuest = async (id) => {
        if (!sbOn()) return __A.addGuest(id);
        const e = ev(id), n = val("guestName");
        if (!e) return;
        if (!n) return toast("Informe o nome");
        if (api.guests.list(e).some((g) => norm(g.name) === norm(n))) return toast(n + " já está na lista");
        const r = await api.guests.add(e, { name: n, rsvp: "Aguardando", plus: 0, vip: false, inside: false });
        render();
        if (!r || r.ok === false) return toast((r && r.message) || "Não foi possível adicionar o convidado.");
        cheer("Convidado na lista");
      };
      A.invitePerson = async (arg) => {
        if (!sbOn()) return __A.invitePerson(arg);
        const [id, name] = arg.split("|");
        const e = ev(id);
        if (!e) return;
        if (api.guests.list(e).some((g) => norm(g.name) === norm(name))) {
          closeSheet();
          return toast(name + " já está na lista");
        }
        const r = await api.guests.add(e, { name, rsvp: "Aguardando", plus: 0, vip: false, inside: false });
        closeSheet();
        if (!r || r.ok === false) return toast((r && r.message) || "Não foi possível convidar.");
        toast("Convite registrado para " + name);
        render();
      };
      A.guestRsvp = async (arg) => {
        if (!sbOn()) return __A.guestRsvp(arg);
        const [id, i, s] = arg.split("|");
        const r = await api.guests.setRsvp(ev(id), i, s);
        closeSheet();
        if (!r || r.ok === false) return toast((r && r.message) || "Não foi possível atualizar o RSVP.");
        render();
      };
      A.guestVip = async (arg) => {
        if (!sbOn()) return __A.guestVip(arg);
        const [id, i] = arg.split("|");
        const r = await api.guests.toggleVip(ev(id), i);
        closeSheet();
        if (!r || r.ok === false) return toast((r && r.message) || "Não foi possível atualizar o VIP.");
        render();
      };
      A.guestPlus = async (arg) => {
        if (!sbOn()) return __A.guestPlus(arg);
        const [id, i] = arg.split("|");
        const r = await api.guests.addPlus(ev(id), i);
        closeSheet();
        if (!r || r.ok === false) return toast((r && r.message) || "Não foi possível adicionar acompanhante.");
        render();
      };
      A.guestRemove = async (arg) => {
        if (!sbOn()) return __A.guestRemove(arg);
        const [id, i] = arg.split("|");
        const r = await api.guests.removeAt(ev(id), i);
        closeSheet();
        if (!r || r.ok === false) return toast((r && r.message) || "Não foi possível remover o convidado.");
        toast("Convidado removido");
        render();
      };
      A.scanNext = async (id) => {
        if (!sbOn()) return __A.scanNext(id);
        const e = ev(id);
        if (!e) return;
        const list = api.guests.list(e);
        const g = list.find((x) => !x.inside);
        if (!g) return toast("Todo mundo já entrou");
        if (g.rsvp === "Recusado") return toast(g.name + " recusou o convite — entrada negada");
        const r = await api.guests.checkIn(e, list.indexOf(g));
        if (!r || r.ok === false) return toast((r && r.message) || "Não foi possível fazer o check-in.");
        const next = api.guests.list(e).find((x) => !x.inside);
        render();
        cheer(esc(g.name) + " entrou." + (next ? " Próximo da fila: " + esc(next.name) + "." : " Fila zerada."));
      };
      A.manualCheckin = async (arg) => {
        if (!sbOn()) return __A.manualCheckin(arg);
        const [id, i] = arg.split("|");
        const r = await api.guests.checkIn(ev(id), +i);
        if (!r || r.ok === false) return toast((r && r.message) || "Não foi possível fazer o check-in.");
        render();
        cheer(esc(r.guest.name) + " entrou. Check-in registrado.");
      };
      A.openQrScanner = async (id) => {
        if (!sbOn()) return toast("Check-in por QR exige o servidor conectado.");
        if (typeof window.jsQR !== "function") return toast("Leitor de QR não carregou. Tente de novo.");
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          return toast("Câmera não disponível neste aparelho. Digite o código do ingresso.");
        }
        let stream = null;
        try {
          stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } } });
        } catch (e) {
          const msg =
            e && e.name === "NotAllowedError"
              ? "Permissão de câmera negada. Digite o código do ingresso."
              : "Não foi possível abrir a câmera. Digite o código do ingresso.";
          return toast(msg);
        }
        window.__qrStream = stream;
        $("#layer").innerHTML = `<div class="shade" data-a="closeQrScanner"><div class="sheet" role="dialog" aria-label="Ler QR do ingresso"><div class="row between"><h2 class="h2">Ler QR do ingresso</h2><button class="ic" data-a="closeQrScanner" aria-label="Fechar">${I("x")}</button></div><div class="col" style="align-items:center;gap:10px"><video id="qrVideo" autoplay playsinline muted style="width:100%;max-width:320px;border-radius:12px;background:#000"></video><canvas id="qrCanvas" hidden></canvas><p class="small mute" id="qrStatus">Aponte a câmera para o QR do ingresso.</p></div></div></div>`;
        const video = document.getElementById("qrVideo");
        if (video) video.srcObject = stream;
        const canvas = document.getElementById("qrCanvas");
        const ctx = canvas ? canvas.getContext("2d") : null;
        let stopped = false;
        const stop = () => {
          if (stopped) return;
          stopped = true;
          try { stream.getTracks().forEach((t) => t.stop()); } catch (e) {}
          window.__qrStream = null;
          window.__qrStop = null;
        };
        window.__qrStop = stop;
        const tick = () => {
          if (stopped) return;
          if (video && video.readyState >= 2 && canvas && ctx) {
            canvas.width = video.videoWidth || 320;
            canvas.height = video.videoHeight || 240;
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const found = window.jsQR(img.data, img.width, img.height);
            if (found && found.data) {
              const status = document.getElementById("qrStatus");
              if (status) status.textContent = "QR lido. Validando…";
              stop();
              closeSheet();
              const input = document.getElementById("checkCode");
              if (input) input.value = found.data;
              A.checkinCode(id);
              return;
            }
          }
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      };
      A.closeQrScanner = () => {
        if (window.__qrStop) {
          try { window.__qrStop(); } catch (e) {}
          window.__qrStop = null;
        }
        closeSheet();
      };
      // [SUPABASE] RPC checkin_ingresso(codigo_qr): valida o token do ingresso e marca como utilizado uma única vez.
      A.checkinCode = async (id) => {
        const code = (val("checkCode") || "").trim();
        if (!sbOn()) return toast("Check-in por QR exige o servidor conectado.");
        if (!code) return toast("Informe o código do ingresso.");
        if (!once("checkin:" + id, 1500)) return;
        const c = sbNow();
        const r = await safeQ(c.rpc("checkin_ingresso", { p_codigo_qr: code }), null);
        if (r.error) return toast(sbMessage(r.error) || "Ingresso inválido.");
        const row = Array.isArray(r.data) ? r.data[0] : r.data;
        if (row && row.festa_id && String(row.festa_id) !== String(id)) return toast("Este ingresso é de outra festa.");
        await refreshGuests(id);
        await refreshCount(id);
        render();
        cheer(esc((row && row.nome) || "Convidado") + " entrou pelo QR.");
      };

      /* ===== FASE 4 · DESPESAS, EQUIPE, NOTIFICAÇÕES ===== */
      const __A2 = {
        addExpense: A.addExpense, delExpense: A.delExpense, setBudget: A.setBudget, addTeam: A.addTeam,
        teamRole: A.teamRole, teamRemove: A.teamRemove, readAllNotifs: A.readAllNotifs, openNotif: A.openNotif,
        reportPost: A.reportPost, doReportEvent: A.doReportEvent, supportCreate: A.supportCreate, supportSend: A.supportSend,
        supportResolve: A.supportResolve, admReport: A.admReport, conciergeCreate: A.conciergeCreate, conciergeSend: A.conciergeSend,
        claimInfo: A.claimInfo, claimGo: A.claimGo, doClaim: A.doClaim, retryData: A.retryData, locate: A.locate, setCity: A.setCity,
      };
      api.expenses.add = async (event, expense) => {
        if (!sbOn()) return _orig.expenseAdd(event, expense);
        const c = sbNow();
        const r = await c.from("despesas").insert({
          festa_id: event.id, categoria: expense.cat || "Outros", descricao: expense.desc || expense.cat || "",
          valor_centavos: cents(expense.val), criado_por: S.user.id,
        }).select("*").single();
        if (r.error) return sbFail(r.error);
        const d = mapExpense(r.data);
        event.expenses.push(d);
        return { ok: true, expense: d };
      };
      api.expenses.removeAt = async (event, index) => {
        if (!sbOn()) return _orig.expenseRemoveAt(event, index);
        const d = event && event.expenses ? event.expenses[+index] : null;
        if (!d || !d.id) return { ok: false, message: "Despesa não encontrada." };
        const c = sbNow();
        const r = await c.from("despesas").delete().eq("id", d.id).eq("festa_id", event.id);
        if (r.error) return sbFail(r.error);
        event.expenses.splice(+index, 1);
        return { ok: true };
      };
      api.expenses.setBudget = async (event, value) => {
        if (!sbOn()) return _orig.expenseBudget(event, value);
        const c = sbNow();
        const v = Math.max(0, +value || 0);
        const r = await c.from("festas").update({ orcamento_centavos: cents(v) }).eq("id", event.id);
        if (r.error) return sbFail(r.error);
        event.budget = v;
        return { ok: true };
      };
      A.setBudget = async (id) => {
        if (!sbOn()) return __A2.setBudget(id);
        const r = await api.expenses.setBudget(ev(id), val("budgetVal"));
        render();
        if (!r || r.ok === false) return toast((r && r.message) || "Não foi possível salvar o orçamento.");
        cheer("Orçamento atualizado");
      };

      A.askExpense=arg=>confirmBox("Excluir gasto","Remover este lançamento?","delExpense:"+arg,"Excluir");
      A.addExpense=async(id,button)=>{
        const event=ev(id),raw=val("expVal").replace(/^R\$\s*/,"");
        if(!event?.mine || button.disabled)return;
        const normalized=raw.includes(",") && /^\d{1,3}(\.\d{3})+,\d{1,2}$/.test(raw)?raw.replaceAll(".",""):raw;
        const v=Number(normalized.replace(",","."));
        if(!/^\d+([.,]\d{1,2})?$/.test(normalized)||!(v>0)||!Number.isSafeInteger(cents(v)))return toast("Digite um valor positivo, como 125,90.");
        const cat=val("expCat"),desc=val("expDesc")||cat;
        button.disabled=true;
        try{
          const r=await api.expenses.add(event,{cat,desc,val:v});
          if(r?.ok===false)return toast(r.message||"Não foi possível registrar.");
          render("");cheer("Gasto registrado.");
        }catch{toast("Confira a conexão e tente novamente.")}finally{button.disabled=false}
      };









      A.delExpense = async (arg) => {
        closeSheet();
        if (!sbOn()) return __A2.delExpense(arg);
        const [id, i] = arg.split("|");
        const r = await api.expenses.removeAt(ev(id), i);
        if (!r || r.ok === false) return toast((r && r.message) || "Não foi possível excluir a despesa.");
        render();
      };

      api.events.addTeam = async (event, userId, role) => {
        if (!sbOn()) return null;
        const c = sbNow();
        const r = await c.from("festa_membros").insert({ festa_id: event.id, usuario_id: userId, papel: PAPEL_TO[role] || "operacional" });
        if (r.error) return sbFail(r.error);
        return { ok: true };
      };
      A.addTeam = async (id) => {
        if (!sbOn()) return __A2.addTeam(id);
        const e = ev(id), n = (val("teamName") || "").replace("@", "").trim().toLowerCase();
        if (!n) return toast("Informe o nome ou @usuário");
        if (e.team.some((m) => norm(m.name) === norm(n))) return toast(n + " já está na equipe");
        const p = S.people.find((x) => norm(x.user) === norm(n) || norm(x.name) === norm(n));
        if (!p || !p._id) return toast("Só é possível adicionar quem já tem conta MOVA. Peça o @usuário da pessoa.");
        const role = document.getElementById("teamRole").value;
        const r = await api.events.addTeam(e, p._id, role);
        if (!r || r.ok === false) return toast((r && r.message) || "Não foi possível adicionar à equipe.");
        e.team.push({ userId: p._id, name: p.name, role });
        render();
        cheer("Reforço na equipe!");
      };
      A.teamRole = async (arg) => {
        if (!sbOn()) return __A2.teamRole(arg);
        const [id, i, r] = arg.split("|");
        const e = ev(id), m = e && e.team[+i];
        if (!m) return;
        if (!m.userId) return toast("O proprietário do evento não pode mudar de papel aqui.");
        const c = sbNow();
        const r2 = await c.from("festa_membros").update({ papel: PAPEL_TO[r] || "operacional" }).eq("festa_id", e.id).eq("usuario_id", m.userId);
        if (r2.error) return toast(sbMessage(r2.error));
        m.role = r;
        closeSheet();
        render();
      };
      A.teamRemove = async (arg) => {
        if (!sbOn()) return __A2.teamRemove(arg);
        const [id, i] = arg.split("|");
        const e = ev(id), m = e && e.team[+i];
        if (!m) return;
        if (!m.userId) return toast("O proprietário do evento não pode ser removido.");
        const c = sbNow();
        const r2 = await c.from("festa_membros").delete().eq("festa_id", e.id).eq("usuario_id", m.userId);
        if (r2.error) return toast(sbMessage(r2.error));
        e.team.splice(+i, 1);
        closeSheet();
        render();
      };

      // No modo conectado a notificação é criada por trigger/RPC no servidor; o front não escreve em notificacoes.
      api.notifications.push = (cat, txt, target) => {
        if (!sbOn()) return _orig.notifPush(cat, txt, target);
        return null;
      };
      api.notifications.markAllRead = async () => {
        if (!sbOn()) return _orig.notifAll();
        S.notifs.forEach((n) => (n.read = true));
        const c = sbNow();
        const r = await c.from("notificacoes").update({ lida: true }).eq("usuario_id", S.user.id).eq("lida", false);
        if (r.error) return sbFail(r.error);
        return { ok: true };
      };
      api.notifications.markRead = async (id) => {
        if (!sbOn()) return _orig.notifOne(id);
        const n = S.notifs.find((x) => x.id === id);
        if (n) n.read = true;
        const c = sbNow();
        const r = await c.from("notificacoes").update({ lida: true }).eq("id", id).eq("usuario_id", S.user.id);
        if (r.error) return sbFail(r.error);
        return n || null;
      };
      A.readAllNotifs = async () => {
        if (!sbOn()) return __A2.readAllNotifs();
        const r = await api.notifications.markAllRead();
        render();
        if (r && r.ok === false) toast(r.message || "Não foi possível marcar como lidas.");
      };
      A.openNotif = async (id) => {
        if (!sbOn()) return __A2.openNotif(id);
        const n = S.notifs.find((x) => x.id === id);
        if (!n) return;
        await api.notifications.markRead(id);
        if (n.target && n.target.route && V[n.target.route]) go(n.target.route, n.target.id ? { id: n.target.id } : {});
        else render();
      };

      /* ===== FASE 5 · DENÚNCIAS, SUPORTE, MODERAÇÃO, WAITLIST USUÁRIOS, CONCIERGE E CLAIM ===== */
      api.reports.create = (report) => {
        if (!sbOn()) return _orig.reportCreate(report);
        return reportCreateRemote(report);
      };
      async function reportCreateRemote(report) {
        const c = sbNow();
        const r = await c.from("denuncias").insert({
          denunciante_id: S.user.id || null,
          alvo_tipo: ALVO_TO[report.kind] || "outro",
          alvo_id: report.targetId || null,
          alvo_descricao: report.target || null,
          motivo: report.reason || "Denúncia do usuário",
          detalhes: report.details || null,
          status: "pendente",
        }).select("id, protocolo").single();
        if (r.error) return sbFail(r.error);
        return { ok: true, id: r.data.protocolo || r.data.id, protocol: r.data.protocolo, _uuid: r.data.id };
      };
      api.reports.resolve = async (arg) => {
        if (!sbOn()) return _orig.reportResolve(arg);
        const [index, act] = String(arg).split("|");
        const r = S.reports[+index];
        if (!r || !r._uuid) return { ok: false, message: "Denúncia não encontrada." };
        const c = sbNow();
        const acao = act === "remover" ? "remover" : "manter";
        const res = await safeQ(c.rpc("moderar_denuncia", { p_denuncia_id: r._uuid, p_acao: acao, p_justificativa: "Moderação pelo Admin MOVA" }), null);
        if (res.error) return sbFail(res.error);
        r.status = acao === "remover" ? "Removido" : "Mantido";
        return { ok: true, report: r };
      };
      A.admReport = async (arg) => {
        if (!sbOn()) return __A2.admReport(arg);
        const [i, act] = String(arg).split("|");
        const r = await api.reports.resolve(arg);
        if (!r || r.ok === false) { render(); return toast((r && r.message) || "Não foi possível moderar a denúncia."); }
        render();
        toast("Denúncia " + (act === "remover" ? "removida" : "mantida") + " e registrada");
      };
      api.support.create = (ticket) => {
        if (!sbOn()) return _orig.supportCreate(ticket);
        return supportCreateRemote(ticket);
      };
      async function supportCreateRemote(ticket) {
        const c = sbNow();
        const r = await c.from("suporte_tickets").insert({
          usuario_id: S.logged && S.user.id ? S.user.id : null,
          nome: ticket.who || S.user.name || null,
          contato: S.user.email || null,
          categoria: ticket.cat || "Geral",
          assunto: ticket.subj || "Dúvida",
          mensagem: ticket.message || "",
          status: "aberto",
        }).select("*").single();
        if (r.error) return sbFail(r.error);
        const mapped = mapSupport(r.data);
        S.support.unshift(mapped);
        return { ok: true, ticket: mapped, id: mapped.id };
      };
      api.support.updateStatus = async (index, status, reply) => {
        if (!sbOn()) return _orig.supportUpdate(index, status, reply);
        const t = S.support[+index];
        if (!t || !t._uuid) return { ok: false, message: "Protocolo não encontrado." };
        const c = sbNow();
        const r = await safeQ(c.rpc("responder_suporte", { p_ticket_id: t._uuid, p_texto: reply || "Atualização do atendimento", p_status: SUPPORT_TO[status] || "em_atendimento" }), null);
        if (r.error) return sbFail(r.error);
        t.status = status;
        if (reply) t.reply = reply;
        return { ok: true, ticket: t };
      };
      A.supportCreate = async () => {
        if (!sbOn()) return __A2.supportCreate();
        const subj = val("supSubj"), msg = val("supMsg");
        if (subj.length < 3) return toast("Informe o assunto (mínimo 3 letras)");
        if (msg.length < 5) return toast("Escreva sua mensagem");
        if (!once("support", 2000)) return;
        const res = await api.support.create({ who: S.user.name || "Visitante", subj, message: msg, status: "Aberto", cat: "Geral" });
        if (!res || res.ok === false) return toast((res && res.message) || "Não foi possível abrir o protocolo.");
        sheet(
          "Protocolo aberto",
          `<p class="mute">Seu protocolo é <b>${esc(res.id)}</b>.</p><p class="small mute">Ele entrou na fila de atendimento da MOVA. Guarde o protocolo para acompanhar.</p><button class="btn hot" data-a="close">Entendi</button>`,
        );
      };
      A.supportSend = async (i) => {
        if (!sbOn()) return __A2.supportSend(i);
        const r = await api.support.updateStatus(+i, "Em atendimento", val("supTxt"));
        closeSheet();
        render();
        if (!r || r.ok === false) return toast((r && r.message) || "Não foi possível responder ao protocolo.");
        toast("Resposta registrada no protocolo");
      };
      A.supportResolve = async (i) => {
        if (!sbOn()) return __A2.supportResolve(i);
        const r = await api.support.updateStatus(+i, "Resolvido", "Protocolo marcado como resolvido.");
        render();
        if (!r || r.ok === false) return toast((r && r.message) || "Não foi possível resolver o protocolo.");
        toast("Protocolo marcado como resolvido");
      };
      A.doReportEvent = async (id) => {
        if (!sbOn()) return __A2.doReportEvent(id);
        const event = ev(id);
        if (!event) return toast("Evento não encontrado.");
        const reasonEl = document.getElementById("repReason");
        if (!once("report:" + id, 2000)) return;
        if (!S.logged) return requireLogin();
        const report = await api.reports.create({
          kind: "Evento", targetId: event.id, target: event.name, reason: (reasonEl && reasonEl.value) || "Denúncia do usuário",
        });
        if (!report || report.ok === false) return toast((report && report.message) || "Não foi possível registrar a denúncia.");
        sheet(
          "Denúncia registrada",
          `<p class="mute">Protocolo <b>${esc(report.id)}</b>.</p><p class="small mute">A denúncia entrou na fila de moderação da MOVA. Guarde o protocolo para acompanhar.</p><button class="btn hot" data-a="close">Entendi</button>`,
        );
      };
      A.reportPost = async (id) => {
        if (!sbOn()) return __A2.reportPost(id);
        if (!S.logged) return requireLogin();
        const report = await api.reports.create({ kind: "Publicação", targetId: id, target: "Post " + id, reason: "Denúncia do usuário" });
        if (!report || report.ok === false) return toast((report && report.message) || "Não foi possível registrar a denúncia.");
        sheet(
          "Denúncia registrada",
          `<p class="mute">Protocolo <b>${esc(report.id)}</b>.</p><p class="small mute">A denúncia entrou na fila de moderação da MOVA. Guarde o protocolo para acompanhar.</p><button class="btn hot" data-a="close">Entendi</button>`,
        );
      };
      A.locate = () => {
        if (!sbOn()) return __A2.locate();
        if (!navigator.geolocation) return toast("Este navegador não oferece localização.");
        navigator.geolocation.getCurrentPosition(
          async (position) => {
            const r = await api.profile.update({ lat: position.coords.latitude, lng: position.coords.longitude, location: true });
            closeSheet();
            render();
            if (r && r.ok === false) return toast(r.message || "Não foi possível salvar a localização.");
            toast("Localização atualizada.");
          },
          (error) => {
            toast(
              error.code === 1
                ? "Permita o acesso à localização para continuar."
                : "Não foi possível obter sua localização. Tente novamente.",
            );
          },
          { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 },
        );
      };
      A.setCity = async (c) => {
        if (!sbOn()) return __A2.setCity(c);
        const r = await api.profile.update({ city: c });
        closeSheet();
        render();
        if (r && r.ok === false) return toast(r.message || "Não foi possível salvar a cidade.");
        loading("Buscando festas em " + c);
      };

      /* ===== CONCIERGE E CLAIM ===== */
      A.conciergeCreate = async () => {
        if (!sbOn()) return __A2.conciergeCreate();
        if (!canAdmin()) return toast("Área restrita à equipe MOVA.");
        const name = val("ccName"), org = val("ccOrg"), source = val("ccSource"), date = val("ccDate");
        if (name.length < 3) return toast("Nome da festa obrigatório");
        if (org.length < 2) return toast("Nome público do organizador obrigatório");
        if (!/^https?:\/\/.+\..+/.test(source)) return toast("Fonte precisa ser um link público válido");
        if (!date || daysLeft(date) < 0) return toast("Data futura obrigatória");
        if (!once("concierge", 1500)) return;
        const c = sbNow(), uidNow = S.user.id;
        const price = Math.max(0, +val("ccPrice") || 0);
        const place = val("ccPlace") || "Salvador";
        const city = document.getElementById("ccCity").value;
        const co = coordsOf({ place, city });
        const ins = await c.from("festas").insert({
          nome: name, categoria: "Festas", descricao: val("ccAbout") || "Festa cadastrada pela MOVA a partir de fonte pública.",
          organizador_id: uidNow, organizacao_id: null, criado_por: uidNow, organizador_nome_publico: org,
          origem: "concierge", fonte_url: source, status_claim: "nao_aplicavel",
          status: "publicado", visibilidade: "publico", tipo: price > 0 ? "pago" : "gratuito",
          comeca_em: toISO(date, val("ccTime") || "22:00"), online: false,
          local_nome: place, endereco: place + ", " + city, cidade: city,
          latitude: co[0], longitude: co[1], idade_minima: 18, capacidade: 500,
        }).select("id").single();
        if (ins.error) {
          render();
          if (sbCode(ins.error) === "LIMITE_PLANO") { await refreshQuota(); return showPlanLimit(); }
          return toast(sbMessage(ins.error));
        }
        const lr = await c.from("lotes").insert({
          festa_id: ins.data.id, nome: price > 0 ? "Ingresso (a confirmar)" : "Entrada gratuita (RSVP)",
          preco_centavos: cents(price), estoque: 500, limite_por_pessoa: 4, ativo: true, ordem: 0,
        });
        if (lr.error) toast("Festa cadastrada, mas o lote não: " + sbMessage(lr.error));
        try { await hydrateRemote(); } catch (e) {}
        render();
        cheer("Festa concierge registrada. Gere o convite de claim para a organização.");
      };
      A.conciergeSend = async (id) => {
        if (!sbOn()) return __A2.conciergeSend(id);
        const e = ev(id);
        if (!e || !e.concierge) return;
        if (e.concierge.status === "transferida") return toast("Já transferida");
        const c = sbNow();
        const r = await safeQ(c.rpc("gerar_convite_claim", { p_festa_id: e.id, p_contato: S.params.claimContact || null }), null);
        if (r.error) return toast(sbMessage(r.error));
        const code = typeof r.data === "string" ? r.data : (r.data && (r.data.codigo || r.data.code)) || "";
        if (!code) return toast("Não foi possível gerar o código de claim.");
        const reg = await safeQ(c.rpc("registrar_envio_claim", { p_festa_id: e.id }), null);
        if (reg.error) toast("Código gerado, mas o registro do envio falhou: " + sbMessage(reg.error));
        e.concierge.code = code;
        e.concierge.status = "convite_enviado";
        S.params.claimContact = "";
        sheet(
          "Convite de claim",
          `<p class="mute">Envie este link para a organização de <b>${esc(e.name)}</b>:</p>
 <div class="card"><p style="word-break:break-all">${esc(claimURL(code))}</p><p class="small mute">Código: <b>${esc(code)}</b> — aparece uma única vez. Copie ou envie agora.</p></div>
 <button class="btn hot" data-a="copyCode:${esc(code)}">Copiar link de claim</button>
 <button class="btn ghost" data-a="close">Fechar</button>`,
        );
        render();
      };
      A.copyCode = (code) => {
        const u = claimURL(code);
        if (navigator.clipboard) navigator.clipboard.writeText(u).then(() => toast("Link de claim copiado"));
        else toast(u);
      };
      A.copyClaim = (id) => {
        if (!sbOn()) return;
        const e = ev(id);
        if (!e || !e.concierge || !e.concierge.code) return toast("Gere o convite de claim primeiro.");
        const u = claimURL(e.concierge.code);
        if (navigator.clipboard) navigator.clipboard.writeText(u).then(() => toast("Link de claim copiado"));
        else toast(u);
      };
      A.openClaimLink = (id) => {
        if (!sbOn()) return;
        const e = ev(id);
        if (!e || !e.concierge || !e.concierge.code) return toast("Gere o convite de claim primeiro.");
        location.hash = "#/claim/" + e.concierge.code;
        applyHash();
      };
      A.claimInfo = () => {
        if (!sbOn()) return __A2.claimInfo();
        sheet(
          "Assumir uma festa",
          `<p class="mute">Recebeu um código da MOVA para assumir uma festa? Digite o código abaixo.</p>
 <label class="fl">Código do claim<input type="text" id="claimCode" placeholder="Ex.: MOVA-XXXXX" autocapitalize="characters"></label>
 <button class="btn hot" data-a="claimGo">Continuar</button>`,
        );
      };
      A.claimGo = () => {
        if (!sbOn()) return __A2.claimGo();
        const code = (val("claimCode") || S.params.code || "").trim().toUpperCase();
        if (!code) return toast(apiErrorText("CLAIM_INVALID"));
        if (!requireLogin()) return;
        S.params.code = code;
        go("claim");
      };
      A.doClaim = async () => {
        if (!sbOn()) return __A2.doClaim();
        const code = String(S.params.code || "").trim().toUpperCase();
        if (!code) return toast(apiErrorText("CLAIM_INVALID"));
        if (!S.logged) return requireLogin("#/claim/" + code);
        if (!once("claim", 2000)) return;
        loading("Validando código", 900);
        const c = sbNow();
        const r = await safeQ(c.rpc("claim_festa", { p_codigo: code, p_organizacao_id: S.params.orgId || null }), null);
        if (r.error) {
          render();
          return toast(sbMessage(r.error) || apiErrorText(sbCode(r.error)));
        }
        try { await hydrateRemote(); } catch (e) {}
        const fid = Array.isArray(r.data) ? r.data[0] : r.data;
        const fidVal = fid && (fid.claim_festa || fid.festa_id || fid);
        const e = typeof fidVal === "string" ? ev(fidVal) : S.events.find((x) => x.concierge && x.concierge.status === "transferida");
        go(e ? "dash" : "organizer", e ? { id: e.id } : {});
        cheer("Festa transferida pra sua conta. Bem-vindo à administração!");
      };
      V.claim = () => {
        if (!sbOn()) return soonScreen("Assumir uma festa", "Não foi possível verificar este código sem o servidor. Nenhuma transferência foi feita.", "Voltar", "go:auth");
        const code = S.params.code || "";
        if (!S.logged)
          return `${backBar("Assumir uma festa")}<div class="col" style="align-items:center;text-align:center">${mascot(84)}
 <h1 class="h1">Código de claim</h1><p class="mute">Entre na sua conta para validar o código <b>${esc(code || "—")}</b> e assumir a festa.</p></div>
 <button class="btn hot" data-a="go:auth">Entrar ou criar conta</button>`;
        return `${backBar("Assumir uma festa")}<div class="col" style="align-items:center;text-align:center">${mascot(84)}
 <h1 class="h1">Assumir esta festa</h1>
 <p class="mute">Código <b>${esc(code || "—")}</b>. Ao confirmar, a administração da festa passa para a sua conta.</p></div>
 <button class="btn hot" data-a="doClaim">Confirmar e assumir</button>
 <button class="btn ghost" data-a="go:home">Agora não</button>`;
      };

      A.retryData = async () => {
        S.offline = !navigator.onLine;
        S.apiError = null;
        if (movaSbStatus() === "error" && __movaSbSdkMissing) {
          if (S.offline) { render(); return toast("Sem conexão. Tente novamente quando voltar à internet."); }
          location.reload();
          return;
        }
        if (S.offline) { render(); return toast("Sem conexão. Tente novamente quando voltar à internet."); }
        if (movaSbStatus() === "error" && __movaSbError) { render(); return toast(__movaSbError); }
        if (!sbOn()) return __A2.retryData();
        loading("Tentando de novo", 600);
        try {
          const g = await sbNow().auth.getSession();
          if (g.data && g.data.session) {
            __authUser = g.data.session.user;
            const ok = await hydrateRemote();
            if (!ok) { render(); return toast("Não foi possível carregar seus dados agora."); }
            S.logged = true;
            S.sessionExpired = false;
            render();
            if(!S.eventsUnavailable && !S.ticketsUnavailable) return toast("Dados atualizados."); return;
          }
        } catch (e) {
          S.apiError = sbMessage(e);
          render();return;
        }
        render();
        toast("Sem sessão ativa. Entre para continuar.");
      };

      /* ===== social: curtidas, comentários e posts gravam no banco quando conectado ===== */
      const __A3 = { likePost: A.likePost, savePost: A.savePost, comment: A.comment, postEm: A.postEm };
      api.posts.create = async (post) => {
        if (!sbOn()) return _orig.postsCreate(post);
        const c = sbNow();
        const r = await c.from("publicacoes").insert({ autor_id: S.user.id, festa_id: post.ev || null, legenda: post.cap || "", visibilidade: "publico", status: "publicado" }).select("id").single();
        if (r.error) return sbFail(r.error);
        try { await hydrateRemote(); } catch (e) {}
        return { ok: true, id: r.data.id };
      };
      api.posts.addComment = async (id, comment) => {
        if (!sbOn()) return _orig.postsComment(id, comment);
        const c = sbNow();
        const r = await c.from("comentarios").insert({ publicacao_id: id, autor_id: S.user.id, texto: comment.txt || "", status: "publicado" }).select("id").single();
        if (r.error) return sbFail(r.error);
        const p = S.posts.find((x) => x.id === id);
        if (p) p.comments.push({ id: r.data.id, who: S.user.name, txt: comment.txt || "" });
        return { ok: true };
      };
      api.posts.toggleLike = async (id) => {
        if (!sbOn()) return _orig.postsLike(id);
        const c = sbNow(), u = S.user.id;
        const on = !S.likedPosts.includes(id);
        const r = on
          ? await c.from("curtidas_publicacao").insert({ publicacao_id: id, usuario_id: u })
          : await c.from("curtidas_publicacao").delete().eq("publicacao_id", id).eq("usuario_id", u);
        if (r.error) return sbFail(r.error);
        if (on) S.likedPosts.push(id);
        else S.likedPosts = S.likedPosts.filter((x) => x !== id);
        return on;
      };
      api.posts.toggleSave = async (id) => {
        if (!sbOn()) return _orig.postsSave(id);
        const c = sbNow(), u = S.user.id;
        const on = !S.savedPosts.includes(id);
        const r = on
          ? await c.from("publicacoes_salvas").insert({ usuario_id: u, publicacao_id: id })
          : await c.from("publicacoes_salvas").delete().eq("usuario_id", u).eq("publicacao_id", id);
        if (r.error) return sbFail(r.error);
        if (on) S.savedPosts.push(id);
        else S.savedPosts = S.savedPosts.filter((x) => x !== id);
        return on;
      };
      A.likePost = async (id) => {
        if (!sbOn()) return __A3.likePost(id);
        const r = await api.posts.toggleLike(id);
        render();
        if (r && r.ok === false) toast((r && r.message) || "Não foi possível curtir.");
      };
      A.savePost = async (id) => {
        if (!sbOn()) return __A3.savePost(id);
        const on = await api.posts.toggleSave(id);
        if (on && on.ok === false) return toast((on && on.message) || "Não foi possível salvar a publicação.");
        toast(on ? "Publicação salva" : "Removida dos salvos");
        render();
      };
      A.comment = async (id) => {
        if (!sbOn()) return __A3.comment(id);
        const txt = val("commentTxt");
        if (!txt) return toast("Escreva algo primeiro");
        const r = await api.posts.addComment(id, { who: S.user.name, txt });
        render();
        if (!r || r.ok === false) return toast((r && r.message) || "Não foi possível comentar.");
        toast("Comentário publicado");
      };
      A.postEm = async (em) => {
        if (!sbOn()) return __A3.postEm(em);
        const cap = val("postCap") || "Noite boa demais!";
        const evEl = document.getElementById("postEv");
        const evId = evEl ? evEl.value : "";
        if (!once("post", 1500)) return;
        const r = await api.posts.create({ em, grad: 0, cap, ev: evId || null, likes: 0, comments: [], ago: "agora", video: em === "video" });
        closeSheet();
        if (!r || r.ok === false) { render(); return toast((r && r.message) || "Não foi possível publicar."); }
        go("social");
        cheer("Publicação no ar");
      };

      /* ===== PACOTE 2: uploads, sessão, PWA, termos, conta, acessibilidade ===== */
      const __movaCompressImage = async (file, maxDim = 1600, quality = 0.82) => {
        if (!file || !String(file.type || "").startsWith("image/")) return file;
        return await new Promise((resolve) => {
          const url = URL.createObjectURL(file);
          const img = new Image();
          img.onload = () => {
            URL.revokeObjectURL(url);
            let w = img.width, h = img.height;
            if (Math.max(w, h) > maxDim) {
              const s = maxDim / Math.max(w, h);
              w = Math.round(w * s); h = Math.round(h * s);
            }
            const canvas = document.createElement("canvas");
            canvas.width = w; canvas.height = h;
            const ctx = canvas.getContext("2d");
            ctx.drawImage(img, 0, 0, w, h);
            canvas.toBlob((blob) => {
              if (!blob) return resolve(file);
              resolve(new File([blob], String(file.name || "foto").replace(/\.[^.]+$/, ".jpg"), { type: "image/jpeg" }));
            }, "image/jpeg", quality);
          };
          img.onerror = () => { URL.revokeObjectURL(url); resolve(file); };
          img.src = url;
        });
      };
      const movaPickFile = (accept) => new Promise((resolve) => {
        const input = document.createElement("input");
        input.type = "file"; input.accept = accept || "*/*"; input.style.display = "none";
        input.onchange = () => { const f = input.files && input.files[0]; resolve(f || null); input.remove(); };
        document.body.appendChild(input);
        input.click();
      });
      async function movaUpload(bucket, path, file) {
        const c = sbNow();
        if (!c) return { ok: false, code: "NO_SESSION", message: "Sem conexão com o servidor." };
        if (!file) return { ok: false, code: "NO_FILE", message: "Nenhum arquivo selecionado." };
        const isImage = String(file.type || "").startsWith("image/");
        const maxBytes = bucket === "avatares" ? 8 * 1024 * 1024 : bucket === "capas" ? 12 * 1024 * 1024 : 55 * 1024 * 1024;
        if (file.size > maxBytes) return { ok: false, code: "FILE_TOO_BIG", message: "Arquivo maior que o permitido." };
        const allowed = {
          avatares: ["image/jpeg", "image/png", "image/webp"],
          organizacoes: ["image/jpeg", "image/png", "image/webp", "image/svg+xml"],
          capas: ["image/jpeg", "image/png", "image/webp"],
          "festas-media": ["image/jpeg", "image/png", "image/webp", "video/mp4", "video/quicktime"],
          stories: ["image/jpeg", "image/png", "image/webp", "video/mp4", "video/quicktime"],
        }[bucket] || [];
        if (allowed.length && !allowed.includes(file.type)) return { ok: false, code: "BAD_TYPE", message: "Tipo de arquivo não permitido." };
        let toSend = file;
        if (isImage && bucket !== "organizacoes") toSend = await __movaCompressImage(file);
        const up = await c.storage.from(bucket).upload(path, toSend, { upsert: false, cacheControl: "60", contentType: toSend.type || file.type });
        if (up.error) return sbFail(up.error);
        const pub = c.storage.from(bucket).getPublicUrl(path);
        return { ok: true, url: (pub && pub.data && pub.data.publicUrl) || "", path };
      }
      function movaUploadProgressToast(label) { toast(label); }

      /* sessão: carregamento com gota e tempo máximo */
      const __restoreSessionP2 = (typeof restoreSession === "function") ? restoreSession : null;
      restoreSession = async function () {
        if (!sbOn()) return;
        const loadEl = document.getElementById("load");
        const showLoad = () => { if (loadEl) { loadEl.hidden = false; loadEl.classList.remove("out"); const t = document.getElementById("loadt"); if (t) t.textContent = "Verificando sua sessão"; } };
        const hideLoad = () => { if (loadEl) loadEl.hidden = true; };
        showLoad();

        const timer = setTimeout(() => {
          const t = document.getElementById("loadt");
          if(t) t.innerHTML='Ainda estamos buscando seu perfil… <button class="chip" onclick="location.reload()">Recarregar</button>';
        }, 9000);

        try {
          const r = await sbNow().auth.getSession();


          if (r.error) throw r.error;
          const session = r.data && r.data.session;
          if (!session) {
            hideLoad();
            if (recoveryURLPresent() || __recoveryPending) showRecoveryScreen("O link de recuperação expirou ou não é válido. Peça um novo e-mail.");
            else { if(/^#\/?login$/.test(S.pendingHash||"")) S.pendingHash=null; S.route = "auth"; try { render(); } catch (e) {} }
            return;
          }
          __authUser = session.user;
          if (__recoveryPending || recoveryHashInfo() || recoveryURLPresent()) {
            __recoveryPending = true; hideLoad(); showRecoveryScreen(""); return;
          }
          const ok = await hydrateRemote();
          if (!__authUser || __authUser.id !== session.user.id) return;
          if (!ok) {
            S.sessionRestoreFailed = true;
            S.sessionRestoreMessage = "Não foi possível carregar seu perfil. Tente de novo.";
            toast(S.sessionRestoreMessage);
            S.route = "splash"; try { render(); } catch (e) {}
            return;
          }
          S.sessionRestoreFailed = false;
          S.logged = true; S.sessionExpired = false;
          runDayReminders().catch(()=>{});
          if (S.route === "splash" || S.route === "auth" || S.route === "visitor") {
            const p = S.pendingHash; S.pendingHash = null;
            if (p && p !== "#/login") { location.hash = p; if (applyHash()) return; }
            S.route = "home";
          }
          try { render(); } catch (e) {}
        } catch (e) {
          clearTimeout(timer);
          hideLoad();
          console.warn("[MOVA] Falha ao restaurar sessão.", e);
          S.sessionRestoreFailed = true;
          S.sessionRestoreMessage = "Sem conexão. Tente de novo.";
          toast(S.sessionRestoreMessage);
          S.route = "splash"; try { render(); } catch (err) {} 
        } finally { clearTimeout(timer); hideLoad(); }
      };
      const startRemoteP2 = (typeof startRemote === "function") ? startRemote : null;
      startRemote = function () {
        if (!sbOn()) return;
        try { bindAuthEvents(); } catch (e) {}
        restoreSession();
      };
      A.retrySession = async () => {
        S.sessionRestoreFailed = false;
        await restoreSession();
      };

      /* uploads reais */
      A.uploadAvatar = async () => {
        if (!sbOn()) return toast("Upload de foto entra quando o servidor estiver conectado.");
        const file = await movaPickFile("image/*");
        if (!file) return;
        sheet("Ajustar foto",'<div class="col">'+cropMarkup(true)+'<button class="btn hot" data-a="saveAvatar">Usar foto</button></div>');
        setupCrop(file,true);
      };
      A.saveAvatar = async () => {
        const editor = document.querySelector(".avatarFrame");
        if(!editor?.draft?.ready)return toast("Aguarde a imagem.");
        let file;
        try {file=await A.cropStoryImage(editor.draft);} catch {return toast("Não foi possível ajustar a imagem.");}
        if(!editor.isConnected)return;
        closeSheet();
        loading("Enviando foto", 900);
        const path = S.user.id + "/avatar-" + Date.now() + ".jpg";
        const r = await movaUpload("avatares", path, file);
        loading("Enviando foto", 100);
        if (!r.ok) { render(); return toast((r.message) || "Não foi possível enviar a foto."); }
        const c = sbNow();
        const up = await c.from("perfis").update({ foto_url: r.url }).eq("id", S.user.id);
        if (up.error) { render(); return toast(sbMessage(up.error)); }
        S.user.photo = r.url;
        save(); render();
        toast("Foto de perfil atualizada.");
      };
      A.uploadOrgLogo = async (orgId) => {
        if (!sbOn()) return toast("Upload de logo entra quando o servidor estiver conectado.");
        const o = (S.orgs || []).find((x) => x.id === orgId);
        if (!o) return toast("Organização não encontrada.");
        const file = await movaPickFile("image/*");
        if (!file) return;
        loading("Enviando logo", 900);
        const path = String(orgId) + "/logo-" + Date.now() + ".jpg";
        const r = await movaUpload("organizacoes", path, file);
        loading("Enviando logo", 100);
        if (!r.ok) { render(); return toast((r.message) || "Não foi possível enviar o logo."); }
        const c = sbNow();
        const up = await c.from("organizacoes").update({ logo_url: r.url }).eq("id", orgId);
        if (up.error) { render(); return toast(sbMessage(up.error)); }
        o.logo = r.url;
        save(); render();
        toast("Logo atualizado.");
      };
      A.uploadEventCover = async (eventId) => {
        if (!sbOn()) return toast("Upload de capa entra quando o servidor estiver conectado.");
        const e = ev(eventId);
        if (!e) return toast("Evento não encontrado.");
        const file = await movaPickFile("image/*");
        if (!file) return;
        loading("Enviando capa", 900);
        const path = String(eventId) + "/cover-" + Date.now() + ".jpg";
        const r = await movaUpload("capas", path, file);
        loading("Enviando capa", 100);
        if (!r.ok) { render(); return toast((r.message) || "Não foi possível enviar a capa."); }
        const c = sbNow();
        const up = await c.from("festas").update({ capa_url: r.url, capa_posicao_x: e.coverPos ? e.coverPos.x : 50, capa_posicao_y: e.coverPos ? e.coverPos.y : 50 }).eq("id", eventId);
        if (up.error) { render(); return toast(sbMessage(up.error)); }
        e.coverUrl = r.url;
        save(); render();
        toast("Capa atualizada.");
      };
      A.uploadEventMedia = async (eventId) => {
        if (!sbOn()) return toast("Upload de mídia entra quando o servidor estiver conectado.");
        const e = ev(eventId);
        if (!e) return toast("Evento não encontrado.");
        const file = await movaPickFile("image/*,video/*");
        if (!file) return;
        loading("Enviando mídia", 1200);
        const kind = String(file.type || "").startsWith("video/") ? "video" : "foto";
        const path = String(eventId) + "/" + Date.now() + "-" + String(file.name || "media").replace(/[^a-zA-Z0-9._-]/g, "_");
        const r = await movaUpload("festas-media", path, file);
        loading("Enviando mídia", 100);
        if (!r.ok) { render(); return toast((r.message) || "Não foi possível enviar a mídia."); }
        const c = sbNow();
        const ins = await c.from("festa_midias").insert({ festa_id: eventId, tipo: kind, url: r.url, ordem: ensureMedia(e).length });
        if (ins.error) { render(); return toast(sbMessage(ins.error)); }
        ensureMedia(e).push({ id: (ins.data && ins.data.id) || uid(), kind, src: r.url, _url: r.url });
        save(); render();
        toast("Mídia adicionada à galeria.");
      };
      A.removeEventMedia = async (eventId, index) => {
        if (!sbOn()) { A.galDel(eventId + "|" + index); return; }
        const e = ev(eventId);
        const media = ensureMedia(e);
        const m = media[+index];
        if (!m) return;
        loading("Removendo mídia", 600);
        const c = sbNow();
        if (m.id && !String(m.id).startsWith("tmp")) {
          const r = await c.from("festa_midias").delete().eq("id", m.id).eq("festa_id", eventId);
          if (r.error) { render(); return toast(sbMessage(r.error)); }
        }
        media.splice(+index, 1);
        save(); closeSheet(); render();
        toast("Mídia removida.");
      };
      A.newStoryUpload = async () => {
        if (!sbOn()) return toast("Stories com upload entram quando o servidor estiver conectado.");
        const file = await movaPickFile("image/*,video/*");
        if (!file) return;
        loading("Enviando story", 1200);
        const kind = String(file.type || "").startsWith("video/") ? "video" : "foto";
        const path = S.user.id + "/" + Date.now() + "-" + String(file.name || "story").replace(/[^a-zA-Z0-9._-]/g, "_");
        const r = await movaUpload("stories", path, file);
        loading("Enviando story", 100);
        if (!r.ok) { render(); return toast((r.message) || "Não foi possível enviar o story."); }
        const c = sbNow();
        const ins = await c.from("stories").insert({ autor_id: S.user.id, midia_url: r.url, midia_tipo: kind === "video" ? "video" : "foto", legenda: "", status: "publicado", expira_em: new Date(Date.now() + 24 * 3600 * 1000).toISOString() }).select("id").single();
        if (ins.error) { render(); return toast(sbMessage(ins.error)); }
        try { await hydrateRemote(); } catch (e) {}
        closeSheet(); render();
        toast("Story publicado. Some em 24h.");
      };


      function cropMarkup(avatar=false){
        return `<div class="cropBox ${avatar?'avatarFrame':'storyFrame'}">
          <img alt="" draggable="false"><span class="small mute">Escolha uma foto</span></div>
          <div class="cropTools" hidden><input type="range" min="1" max="5" step=".01" value="1" aria-label="Zoom"><button class="chip" type="button">Redefinir</button></div>
          <p class="small mute" style="text-align:center">Arraste para mover. Use a pinça ou a roda do mouse para ampliar.</p>`;
      }
      function setupCrop(file,avatar=false){
        const box=$(".cropBox"), img=box.querySelector("img"), hint=box.querySelector("span");
        const tools=box.nextElementSibling, slider=tools.querySelector("input");
        const d=box.draft={file,avatar,url:URL.createObjectURL(file),zoom:1,x:50,y:50};
        if(!avatar)window.__storyDraft=d;
        const observer=new MutationObserver(()=>{
          if(!box.isConnected || box.draft!==d){
            observer.disconnect(); resize.disconnect(); URL.revokeObjectURL(d.url);
            if(window.__storyDraft===d)window.__storyDraft=null;
          }
        });
        const resize=new ResizeObserver(()=>{if(d.ready && box.isConnected && box.draft===d)paint()});
        observer.observe($("#layer"),{childList:true,subtree:true});
        tools.hidden=true;
        img.hidden=true; hint.style.display="grid";
        box.style.touchAction="auto";box.nextElementSibling.nextElementSibling.hidden=file.type.startsWith("video/");
        box.onpointerdown=box.onwheel=null;
        if(file.type.startsWith("video/")){hint.textContent="Vídeo selecionado";return;}
        hint.textContent="Carregando…";
        const clamp=(v,max)=>Math.max(0,Math.min(max,v));
        function geometry(){
          const W=box.clientWidth,H=box.clientHeight;
          const k=Math.max(W/img.naturalWidth,H/img.naturalHeight)*d.zoom;
          const w=k*img.naturalWidth,h=k*img.naturalHeight;
          return {w,h,X:Math.max(0,w-W),Y:Math.max(0,h-H)};
        }
        function paint(){
          const g=geometry();
          img.style.width=g.w+"px";img.style.height=g.h+"px";
          img.style.transform="translate3d("+(-g.X*d.x/100)+"px,"+(-g.Y*d.y/100)+"px,0)";
          slider.value=d.zoom;
        }
        function move(z,x=box.clientWidth/2,y=box.clientHeight/2,dx=0,dy=0){
          const old=geometry(),prev=d.zoom;
          d.zoom=Math.max(1,Math.min(5,z));
          const g=geometry(),ratio=d.zoom/prev;
          const pos=(p,before,after,c,shift)=>after?clamp(((before*p/100+c)*ratio-c-shift)*100/after,100):50;
          d.x=pos(d.x,old.X,g.X,x,dx);d.y=pos(d.y,old.Y,g.Y,y,dy);
          paint();
        }
        img.onerror=()=>{hint.textContent="Escolha outra imagem";};
        img.onload=()=>{
          if(box.draft!==d)return;
          d.ready=true;img.hidden=false;hint.style.display="none";tools.hidden=false;
          box.style.touchAction="none";resize.observe(box);paint();
          slider.oninput=()=>move(+slider.value);
          tools.querySelector("button").onclick=()=>{d.zoom=1;d.x=d.y=50;paint()};
          box.onwheel=e=>{
            e.preventDefault();const r=box.getBoundingClientRect();
            move(d.zoom*Math.exp(-e.deltaY*.002),e.clientX-r.left,e.clientY-r.top);
          };
          const points=new Map();
          function center(){
            const [p,q=p]=points.values(),r=box.getBoundingClientRect();
            return {x:(p.clientX+q.clientX)/2-r.left,y:(p.clientY+q.clientY)/2-r.top,
              dist:Math.max(1,Math.hypot(p.clientX-q.clientX,p.clientY-q.clientY))};
          }
          box.onpointerdown=e=>{
            if(e.button!==0||points.size>=2)return;
            box.setPointerCapture(e.pointerId);points.set(e.pointerId,e);
          };
          box.onpointermove=e=>{
            if(!points.has(e.pointerId))return;
            const b=center();points.set(e.pointerId,e);const n=center();
            move(d.zoom*n.dist/b.dist,b.x,b.y,n.x-b.x,n.y-b.y);
          };
          box.onlostpointercapture=box.onpointercancel=box.onpointerup=e=>points.delete(e.pointerId);
        };
        img.src=d.url;
      }
      A.storyFileSelected=()=>{const file=$("#storyFile").files[0];if(file)setupCrop(file)};

      A.cropStoryImage = (d) => new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
          try {
            const outW = 1080, outH = d.avatar ? 1080 : 1920;
            const canvas = document.createElement("canvas");
            canvas.width = outW; canvas.height = outH;
            const ctx = canvas.getContext("2d");
            const zoom = d.zoom || 1;
            const baseScale = Math.max(outW / img.width, outH / img.height);
            const scale = baseScale * zoom;
            const scaledW = img.width * scale;
            const scaledH = img.height * scale;
            const maxOffsetX = Math.max(0, scaledW - outW);
            const maxOffsetY = Math.max(0, scaledH - outH);
            const offsetX = maxOffsetX * ((d.x ?? 50) / 100);
            const offsetY = maxOffsetY * ((d.y ?? 50) / 100);
            ctx.drawImage(img, -offsetX, -offsetY, scaledW, scaledH);
            canvas.toBlob((blob) => {
              if (!blob) return reject(new Error("crop failed"));
              resolve(new File([blob], "story.jpg", { type: "image/jpeg" }));
            }, "image/jpeg", 0.92);
          } catch (e) { reject(e); }
        };
        img.onerror = reject;
        img.src = d.url;
      });
      A.publishStory = async () => {
        if (!sbOn()) return toast("Prévia local sem servidor. Para publicar stories, use o site publicado ou a pasta completa com mova-config.js em um servidor HTTP.");
        const d = window.__storyDraft;
        if (!d || !d.file) return toast("Escolha uma foto ou vídeo."); 
        if(!d.ready && !d.file.type.startsWith("video/"))return toast("Aguarde a foto ou escolha outra imagem.");
        loading("Enviando story", 1200);
        let fileToUpload = d.file;
        const isVideo = String(d.file.type || "").startsWith("video/");
        if (!isVideo) {
          try { fileToUpload = await A.cropStoryImage(d); } catch (e) {return toast("Não foi possível ajustar a foto.");}
        }
        const path = S.user.id + "/" + Date.now() + "-" + String(fileToUpload.name || "story").replace(/[^a-zA-Z0-9._-]/g, "_");
        const r = await movaUpload("stories", path, fileToUpload);
        loading("Enviando story", 100);
        if (!r.ok) { render(); return toast((r.message) || "Não foi possível enviar o story."); }
        const c = sbNow();
        const caption = (document.getElementById("storyCaption") && document.getElementById("storyCaption").value) || "";
        const ins = await c.from("stories").insert({ autor_id: S.user.id, midia_url: r.url, midia_tipo: isVideo ? "video" : "foto", legenda: caption, status: "publicado", expira_em: new Date(Date.now() + 24 * 3600 * 1000).toISOString() }).select("id").single();
        if (ins.error) { render(); return toast(sbMessage(ins.error)); }
        try { await hydrateRemote(); } catch (e) {}
        closeSheet(); render();
        toast("Story publicado. Some em 24h.");
      };

      /* e-mail de confirmação */
      A.resendConfirm = async (email) => {
        const em = String(email || "").trim();
        if (!validEmail(em)) return toast("Informe um e-mail válido.");
        if (!sbOn()) return toast("Reenvio real entra quando o servidor estiver conectado.");
        const c = sbNow();
        const r = await c.auth.resend({ type: "signup", email: em });
        if (r.error) return toast(sbMessage(r.error));
        toast("E-mail de confirmação reenviado.");
      };

      /* exportação e exclusão (LGPD) */
      A.exportMyData = () => {
        const payload = {
          exportedAt: new Date().toISOString(),
          profile: S.user, preferences: S.prefs,
          organizations: S.orgs || [],
          eventsCreated: (S.events || []).filter((e) => e.mine),
          going: S.going || [], saved: S.saved || [], interests: S.interest || [],
          tickets: S.tickets || [], notifications: S.notifs || [],
        };
        download("mova-meus-dados.json", JSON.stringify(payload, null, 2), "application/json");
      };
      A.deleteAccountAsk = () => {
        sheet("Excluir minha conta", `<p class=\"mute\">Esta ação apaga ou anonimiza seus dados pessoais e encerra a sessão. Digite <b>EXCLUIR</b> para confirmar.</p>
 <label class=\"fl\">Confirmação<input type=\"text\" id=\"deleteWord\" placeholder=\"EXCLUIR\" autocomplete=\"off\"></label>
 <button class=\"btn danger\" data-a=\"deleteAccountConfirm\">Confirmar exclusão</button>
 <button class=\"btn ghost\" data-a=\"close\">Cancelar</button>`);
      };
      A.deleteAccountConfirm = async () => {
        const w = (document.getElementById("deleteWord") && document.getElementById("deleteWord").value || "").trim();
        if (w !== "EXCLUIR") return toast("Digite EXCLUIR para confirmar.");
        if (!sbOn()) {
          localStorage.removeItem("movaBetaStateV4");
          S = emptyState(); S.route = "splash"; closeSheet(); render(); toast("Dados locais removidos."); return;
        }
        const button = document.querySelector('[data-a="deleteAccountConfirm"]');
        if (button?.disabled) return;
        if (button) button.disabled = true;
        const client = sbNow();
        try {
          const { data, error } = await client.functions.invoke("delete-account", { body: {} });
          if (error || !data?.ok) {
            toast("Não foi possível confirmar a exclusão. Tente novamente.");
            return;
          }
          try { await client.auth.signOut({ scope: "local" }); } catch {}
          localStorage.removeItem("movaBetaStateV4");
          __remoteReady = false;
          __authUser = null;
          S = emptyState();
          S.route = "splash";
          closeSheet();
          render();
          toast("Conta excluída.");
        } catch {
          toast("Não foi possível confirmar a exclusão. Tente novamente.");
        } finally {
          if (button) button.disabled = false;
        }
      };

      /* PWA install */
      let __movaDeferredPrompt = window.__movaDeferredPrompt || null;
      window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); __movaDeferredPrompt = e; window.__movaDeferredPrompt = e; try { render(); } catch (err) {} });
      window.addEventListener("appinstalled", () => { __movaDeferredPrompt = null; window.__movaDeferredPrompt = null; try { localStorage.setItem("movaInstalled", "1"); } catch (e) {} try { render(); } catch (err) {} });
      const movaIsStandalone = () => window.matchMedia && window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
      A.installApp = async () => {
        if (movaIsStandalone()) return toast("A MOVA já está instalada neste aparelho.");
        if (__movaDeferredPrompt) {
          try { await __movaDeferredPrompt.prompt(); } catch (e) {}
          try { const choice = await __movaDeferredPrompt.userChoice; if (choice && choice.outcome !== "accepted") localStorage.setItem("movaInstallDeclinedAt", String(Date.now())); } catch (e) {}
          __movaDeferredPrompt = null; window.__movaDeferredPrompt = null;
          render();
          return;
        }
        sheet("Instalar a MOVA", `<div class=\"col\"><p class=\"mute\">No iPhone/Safari:</p>
 <p class=\"small\">1. Toque em <b>Compartilhar</b> (ícone de quadrado com seta).</p>
 <p class=\"small\">2. Escolha <b>Adicionar à Tela de Início</b>.</p>
 <p class=\"small\">3. Toque em <b>Adicionar</b>.</p>
 <p class=\"small mute\">No Android/Chrome, o convite aparece após você confirmar presença, salvar uma festa ou seguir um organizador.</p></div>
 <button class=\"btn ghost\" data-a=\"close\">Entendi</button>`);
      };

/* termos e privacidade revisados */
V.terms = () => `${backBar("Termos de Uso")}<div class="card col">
<h2 class="h2">Quem opera a MOVA</h2><p>A MOVA é um projeto em fase inicial, operado por Gustavo Soledade de Almeida e Leonardo Araújo Passos, pessoas físicas, em Salvador, Bahia. Ainda não somos uma empresa formal e não possuímos CNPJ. Ao usar o aplicativo, você entende que está usando um serviço em desenvolvimento, operado por uma equipe pequena, e que funcionalidades podem mudar, falhar ou ser descontinuadas.</p>
<h2 class="h2">O que a MOVA é — e o que não é</h2><p>A MOVA é uma agenda e plataforma de descoberta de festas e eventos: você encontra festas perto de você, confirma presença, salva eventos, segue organizadores e amigos e compartilha festas.</p><p>A MOVA não vende ingressos nesta fase e não processa pagamentos. Quando uma festa tiver link externo, a compra ou confirmação final acontece fora do aplicativo, diretamente com o organizador ou com a plataforma indicada. A MOVA não é responsável por reembolsos, cancelamentos, qualidade, segurança ou realização de festas de terceiros.</p><p>Confirmar presença na MOVA é uma intenção de comparecimento e gera um código de presença para organização do evento. Não é ingresso pago nem garante entrada se o local atingir lotação ou se o organizador definir regras próprias de acesso.</p>
<h2 class="h2">Festas cadastradas pela equipe MOVA (concierge)</h2><p>Parte da agenda é cadastrada pela equipe MOVA a partir de informações públicas divulgadas pelos organizadores, sempre com indicação da fonte e com o selo "Cadastrado pela MOVA". Isso não significa parceria, patrocínio ou canal oficial da festa.</p><p>Se você é o organizador e quer assumir a página da sua festa, use o link de claim enviado pela equipe ou o botão na página do evento. Se preferir ajustar informações ou remover a página, peça pelo canal de suporte do aplicativo ou pelo e-mail de contato. A equipe remove ou corrige páginas a pedido do organizador.</p><p>Não copiamos artes, fotos ou textos dos organizadores como se fossem nossos. Se algum conteúdo seu aparecer de forma indevida, avise que removemos.</p>
<h2 class="h2">Conta e idade</h2><p>Para criar conta, você precisa ter 18 anos ou mais. Festas podem ter classificação etária própria definida pelo organizador; respeite a classificação indicada em cada evento. A MOVA pode bloquear confirmação de presença em festa cuja classificação seja incompatível com a idade informada no cadastro.</p><p>Você é responsável pela veracidade das informações da sua conta e por manter sua senha em sigilo. Contas com informações falsas, uso abusivo ou tentativa de burlar regras podem ser suspensas ou excluídas.</p>
<h2 class="h2">Lista de confirmados e privacidade social</h2><p>A lista de pessoas confirmadas numa festa é privada. Publicamente, a MOVA mostra apenas o número total de confirmados. Você só vê nomes de pessoas que você segue e que confirmaram presença, quando o perfil delas é público.</p><p>Perfis podem ser públicos ou privados conforme a configuração da conta. Perfil privado não aparece em busca pública nem em listas de terceiros.</p>
<h2 class="h2">Stories e conteúdo do usuário</h2><p>Stories ficam disponíveis por 24 horas e depois expiram. Ao publicar fotos, textos ou comentários, você declara que tem direito de publicar aquele conteúdo e concede à MOVA permissão para exibi-lo dentro do aplicativo enquanto ele estiver ativo.</p><p>É proibido publicar conteúdo ilegal, ofensivo, discriminatório, violento, sexual com menores, spam, golpe ou que viole direitos de terceiros. A MOVA pode remover conteúdo e suspender contas que violem estas regras, com ou sem aviso prévio, conforme a gravidade.</p>
<h2 class="h2">Denúncias e moderação</h2><p>Qualquer pessoa pode denunciar festa, perfil, publicação ou comentário pelo aplicativo. A equipe analisa denúncias e pode ajustar, ocultar ou remover conteúdo, arquivar festas e suspender contas. Como a equipe é pequena, prazos de análise podem variar.</p>
<h2 class="h2">Dados que guardamos</h2><p>Guardamos apenas os dados necessários para o aplicativo funcionar: nome, nome de usuário, e-mail, telefone opcional, data de nascimento para classificação etária, cidade/bairro, foto de perfil opcional, festas criadas, presenças confirmadas, salvos, interesses, pessoas e organizadores seguidos, publicações, comentários, curtidas, stories, denúncias e mensagens de suporte.</p><p>Não vendemos seus dados pessoais. Não compartilhamos sua lista de presenças publicamente. Usamos provedores de infraestrutura para hospedar o serviço, como Supabase para banco de dados/autenticação/armazenamento e Cloudflare para publicação do site, apenas para operar a MOVA.</p>
<h2 class="h2">Seus direitos e exclusão</h2><p>Você pode exportar seus dados pelo aplicativo e pedir a exclusão da sua conta nas configurações ou pelo e-mail de contato. Ao excluir, apagamos ou anonimizamos seus dados pessoais e encerramos sua sessão. Registros mínimos anonimizados de festas já realizadas podem ser preservados para histórico e segurança, sem dados pessoais identificáveis.</p><p>Para pedir acesso, correção ou exclusão de dados, fale pelo suporte do aplicativo ou por gustavosoledadealmeida5@gmail.com.</p>
<h2 class="h2">Limitações e responsabilidade</h2><p>A MOVA é fornecida "como está", em fase inicial. Podemos ter instabilidades, erros de informação de eventos cadastrados a partir de fontes públicas e mudanças de funcionalidades. Confira sempre data, local, preço e regras no canal oficial do organizador antes de sair de casa.</p><p>Na máxima extensão permitida pela lei, a MOVA não se responsabiliza por danos decorrentes de festas de terceiros, informações incorretas de organizadores, links externos, cancelamentos, lotação, transporte, segurança do local ou condutas de outros usuários.</p>
<h2 class="h2">Mudanças nestes Termos</h2><p>Podemos atualizar estes Termos conforme o projeto evoluir, virar empresa ou lançar venda de ingressos. Mudanças relevantes serão avisadas no aplicativo. O aceite registrado no cadastro guarda a versão aceita.</p>
<h2 class="h2">Contato</h2><p>Dúvidas, pedidos de remoção de página, privacidade e suporte: pelo canal de suporte dentro do aplicativo ou por gustavosoledadealmeida5@gmail.com.</p>
<p class="small mute">Empresa responsável: MOVA, projeto operado por Gustavo Soledade de Almeida e Leonardo Araújo Passos, pessoas físicas. Sem empresa constituída no momento. CNPJ: não possui. Endereço: Salvador, Bahia, Brasil. Contato jurídico: gustavosoledadealmeida5@gmail.com e canal de suporte no aplicativo. Versão do texto: 2026-01. Última atualização: 26 de dezembro de 2026.</p></div>`;

V.privacy = () => `${backBar("Política de Privacidade")}<div class="card col">
<h2 class="h2">Dados guardados</h2><p>Guardamos apenas os dados necessários para o aplicativo funcionar: nome, nome de usuário, e-mail, telefone opcional, data de nascimento para classificação etária, cidade/bairro, foto de perfil opcional, festas criadas, presenças confirmadas, salvos, interesses, pessoas e organizadores seguidos, publicações, comentários, curtidas, stories, denúncias e mensagens de suporte.</p>
<h2 class="h2">Compartilhamento</h2><p>Não vendemos seus dados pessoais. Não compartilhamos sua lista de presenças publicamente. Usamos provedores de infraestrutura para hospedar o serviço, como Supabase para banco de dados/autenticação/armazenamento e Cloudflare para publicação do site, apenas para operar a MOVA.</p>
<h2 class="h2">Lista de confirmados</h2><p>A lista de pessoas confirmadas numa festa é privada. Publicamente, a MOVA mostra apenas o número total de confirmados.</p>
<h2 class="h2">Stories</h2><p>Stories ficam disponíveis por 24 horas e depois expiram.</p>
<h2 class="h2">Seus direitos</h2><p>Você pode exportar seus dados pelo aplicativo e pedir a exclusão da sua conta nas configurações ou pelo e-mail de contato. Ao excluir, apagamos ou anonimizamos seus dados pessoais e encerramos sua sessão. Registros mínimos anonimizados de festas já realizadas podem ser preservados para histórico e segurança, sem dados pessoais identificáveis.</p><p>Para pedir acesso, correção ou exclusão de dados, fale pelo suporte do aplicativo ou por gustavosoledadealmeida5@gmail.com.</p>
<p class="small mute">Empresa responsável: MOVA, projeto operado por Gustavo Soledade de Almeida e Leonardo Araújo Passos, pessoas físicas. Sem empresa constituída no momento. CNPJ: não possui. Endereço: Salvador, Bahia, Brasil. Contato de privacidade: gustavosoledadealmeida5@gmail.com e canal de suporte no aplicativo. Versão do texto: 2026-01. Última atualização: 26 de dezembro de 2026.</p></div>`;

      /* foco visível e imagens preguiçosas */
      (function () {
        const st = document.createElement("style");
        st.textContent = ":focus-visible{outline:2px solid #4be38f;outline-offset:2px} img[loading='lazy']{content-visibility:auto}";
        document.head.appendChild(st);
      })();

      /* redefinições de ações que dependem de upload */
      A.mediaSoon = async () => {
        const e = ev(S.params && S.params.id);
        if (e && e.mine) { await A.uploadEventMedia(e.id); return; }
        toast("Upload e armazenamento seguro de mídia: em breve.");
      };
      A.newStory = () => A.openStoryComposer();
      A.openStoryComposer = () => {
        window.__storyDraft = { file: null, url: null, zoom: 1, x: 50, y: 50, caption: "" };
        sheet(
          "Novo story",
          `<div class="col">
            <input type="file" id="storyFile" accept="image/*,video/*" onchange="A.storyFileSelected()" style="width:100%">
            ${cropMarkup()}

            <label class="fl">Legenda<input type="text" id="storyCaption" placeholder="Legenda (opcional)"></label>
            <button class="btn hot" data-a="publishStory">Publicar story</button>
          </div>`,
        );
      };
      A.galDel = async (raw) => {
        const [id, i] = String(raw).split("|");
        const e = ev(id);
        if (sbOn()) await A.removeEventMedia(id, +i);
        else {
          ensureMedia(e).splice(+i, 1);
          save(); closeSheet(); render(); toast("Mídia removida");
        }
      };

/* ===== PACOTE 3: claim real, remocao, busca de perfis, selos, metricas, scroll ===== */

// 6. Preservar rolagem na mesma tela
(function () {
  const origRender = render;
  let lastRoute = S.route;
  let savedScroll = 0;
  let activeId = null;
  render = function (dir) {
    const same = S.route === lastRoute;
    const sc = document.querySelector(".screen");
    if (same && sc) savedScroll = sc.scrollTop;
    const ae = document.activeElement;
    activeId = ae && ae.id ? ae.id : null;
    origRender(dir);
    lastRoute = S.route;
    const sc2 = document.querySelector(".screen");
    if (same && sc2) sc2.scrollTop = savedScroll;
    if (same && activeId) {
      const el = document.getElementById(activeId);
      if (el) el.focus();
    }
    if (!same && sc2) sc2.scrollTop = 0;
  };
})();

// 1. Claim real
A.claimInfo = () => {
  sheet(
    "É sua festa?",
    `<p class="mute">Se você já recebeu um código da equipe MOVA, cole abaixo.</p>
     <label class="fl">Código do convite<input id="claimCode" placeholder="Cole o código"></label>
     <button class="btn hot" data-a="claimGo">Ver convite</button>
     <hr>
     <p class="small mute">Não tem código? Peça o convite à equipe MOVA ou solicite a remoção da página.</p>
     <button class="btn ghost" data-a="requestRemoval:${S.params.id}">Não quero esta página aqui</button>`,
  );
};

A.claimGo = async () => {
  if (!sbOn()) {
    toast("A transferência exige servidor.");
    return;
  }
  const code = (document.getElementById("claimCode") && document.getElementById("claimCode").value || S.params.code || "").trim();
  if (!code) return toast("Cole o código do convite.");
  if (!S.logged) {
    S.pendingHash = "#/claim/" + encodeURIComponent(code);
    S.route = "auth";
    render();
    toast("Entre ou crie sua conta para continuar.");
    return;
  }
  loading("Verificando convite");
  const c = sbNow();
  const r = await safeQ(c.rpc("detalhes_claim", { p_codigo: code }), null);
  if (r.error) {
    toast(sbMessage(r.error));
    return;
  }
  const row = Array.isArray(r.data) ? r.data[0] : r.data;
  if (!row) {
    toast("Código inválido.");
    return;
  }
  S.params.code = code;
  S.params.claimDetails = row;
  go("claim");
};

const _doClaimOrig = A.doClaim;
A.doClaim = async (arg, el, e) => {
  if (!sbOn()) {
    toast("A transferência exige servidor.");
    return;
  }
  const code = S.params.code || "";
  if (!code) return toast("Código não informado.");
  loading("Assumindo festa");
  const c = sbNow();
  const r = await safeQ(c.rpc("claim_festa", { p_codigo: code, p_organizacao_id: null }), null);
  if (r.error) {
    toast(sbMessage(r.error));
    return;
  }
  const festaId = r.data;
  await hydrateRemote();
  S.params.id = festaId;
  S.params.code = "";
  S.params.claimDetails = null;
  track("claim_completed");
  toast("Festa assumida com sucesso.");
  go("dash");
};

V.claim = () => {
  if (!sbOn()) return soonScreen("Claim", "A transferência exige servidor.");
  if (!S.logged) {
    return `${backBar("Assumir festa")}<div class="card col"><p class="mute">Entre ou crie sua conta para assumir a festa.</p><button class="btn hot" data-a="go:auth">Entrar</button></div>`;
  }
  const d = S.params.claimDetails;
  if (!d) {
    return `${backBar("Assumir festa")}<div class="card col"><p class="mute">Convite não encontrado. Cole o código novamente.</p><button class="btn ghost" data-a="go:home">Voltar</button></div>`;
  }
  return `${backBar("Assumir festa")}<div class="card col">
    <h2 class="h2">${esc(d.nome)}</h2>
    <p class="small mute">${fmtDate(d.data_evento)} · ${esc(d.local_nome)}, ${esc(d.cidade)}</p>
    ${d.capa_url ? `<img ${movaMediaAttrs(d.capa_url)} alt="" style="width:100%;border-radius:12px">` : ""}
    <p class="mute">Página criada pela equipe MOVA${d.organizador_nome_publico ? " a partir de " + esc(d.organizador_nome_publico) : ""}.</p>
    <button class="btn hot" data-a="doClaim">Assumir esta festa</button>
    <button class="btn ghost" data-a="go:home">Cancelar</button>
  </div>`;
};

// 2. Pedido de remocao
A.requestRemoval = (id) => {
  sheet(
    "Não quero esta página aqui",
    `<label class="fl">Seu nome<input id="rmName" placeholder="Seu nome"></label>
     <label class="fl">Contato<input id="rmContact" placeholder="E-mail ou WhatsApp"></label>
     <label class="fl">Motivo<textarea id="rmReason" placeholder="Explique por que quer a remoção"></textarea></label>
     <button class="btn hot" data-a="submitRemoval:${id}">Enviar pedido</button>`,
  );
};

A.submitRemoval = async (id) => {
  if (!sbOn()) {
    toast("O pedido exige servidor.");
    return;
  }
  const name = val("rmName");
  const contact = val("rmContact");
  const reason = val("rmReason");
  if (name.length < 2 || reason.length < 5) return toast("Preencha nome e motivo.");
  loading("Enviando pedido");
  const c = sbNow();
  const r = await safeQ(
    c.from("denuncias").insert({
      alvo_tipo: "festa",
      alvo_id: id,
      motivo: "pedido de remoção pelo organizador",
      detalhes: name + " · " + contact + " · " + reason,
      status: "Pendente",
    }),
    null,
  );
  if (r.error) {
    toast(sbMessage(r.error));
    return;
  }
  track("removal_requested");
  closeSheet();
  toast("Pedido enviado. A equipe MOVA analisa e responde.");
};

// 8. Selos: link externo
A.openExternal = (url) => {
  try {
    window.open(url, "_blank", "noopener");
  } catch (e) {}
};

// 7. Busca de perfis
A.searchProfiles = async () => {
  if (!sbOn()) {
    toast("A busca exige servidor.");
    return;
  }
  const q = (document.getElementById("profileSearch") && document.getElementById("profileSearch").value || "").trim();
  if (q.length < 2) return toast("Digite pelo menos 2 letras.");
  loading("Buscando perfis");
  const c = sbNow();
  const like = "%" + q + "%";
  const res = await safeQ(
    c.from("perfis")
      .select("id,nome,username,bio,cidade,estilos,perfil_publico,foto_url,tipo_conta")
      .eq("perfil_publico", true)
      .or("nome.ilike." + like + ",username.ilike." + like)
      .limit(30),
    [],
  );
  const rows = (res && res.data) || [];
  // follower ids of current user
  const fr = await safeQ(c.from("follows").select("seguidor_id").eq("seguido_id", S.user.id), []);
  const followerIds = new Set(((fr && fr.data) || []).map((x) => x.seguidor_id));
  S.profileSearchResults = rows.map((p) => ({
    id: p.id,
    name: p.nome || p.username,
    user: p.username || p.id,
    bio: p.bio || "",
    city: p.cidade || "",
    styles: p.estilos || [],
    photo: p.foto_url || "",
    type: p.tipo_conta || "usuario",
    mutual: S.followingPeople.includes(p.username) && followerIds.has(p.id),
  }));
  S.profileSearchQuery = q;
  render();
};

A.toggleFollowProfile = async (username) => {
  if (!sbOn()) {
    toast("Seguir exige servidor.");
    return;
  }
  const c = sbNow();
  const currently = S.followingPeople.includes(username);
  if (currently) {
    await safeQ(c.from("follows").delete().eq("seguidor_id", S.user.id).eq("seguido_id", (S.profileSearchResults.find((p) => p.user === username) || {}).id), null);
    S.followingPeople = S.followingPeople.filter((u) => u !== username);
  } else {
    const target = (S.profileSearchResults.find((p) => p.user === username) || {}).id;
    await safeQ(c.from("follows").insert({ seguidor_id: S.user.id, seguido_id: target }), null);
    S.followingPeople = [...S.followingPeople, username];
  }
  render();
};

// 5. Metricas: eventos com consentimento
// O mapa de metricas e aplicado em track() (definida no bloco principal);
// aqui fica apenas o envio para analytics_eventos.
function trackEvent(name) {
  if (!S.prefs.consentAnalytics || !sbOn()) return;
  const c = sbNow();
  safeQ(c.from("analytics_eventos").insert({ usuario_id: S.user.id, nome: name }), null);
}

// PWA install accepted tracking
const _pwaOrig = A.installApp;
A.installApp = () => {
  _pwaOrig && _pwaOrig();
  track("pwa_installed");
};

// 7. Busca de perfis no Social: injetar campo (override V.social)
const _socialOrig = V.social;
V.social = () => {
  const html = _socialOrig();
  if (S.socialTab !== "pessoas") return html;
  const searchBox = `<div class="row" style="margin-bottom:8px"><input type="text" id="profileSearch" placeholder="Buscar por nome ou @username" value="${esc(S.profileSearchQuery || "")}" aria-label="Buscar perfis"><button class="ic" data-a="searchProfiles" aria-label="Buscar">${I("search")}</button></div>
  ${
    (S.profileSearchResults || []).length
      ? (S.profileSearchResults || [])
          .map((p) => {
            const f = S.followingPeople.includes(p.user);
            const friend = p.mutual;
            return `<div class="card row">${p.photo ? `<img src="${esc(p.photo)}" alt="" style="width:36px;height:36px;border-radius:50%">` : av(p.name, "sm")}<span class="grow"><b>${esc(p.name)}</b>${friend ? ' <span class="tag">Amigos</span>' : ""}<br><span class="small mute">@${esc(p.user)} · ${esc(p.city)}${p.styles && p.styles.length ? " · " + esc(p.styles.join(", ")) : ""}</span></span><button class="chip" aria-pressed="${f}" data-a="toggleFollowProfile:${esc(p.user)}">${f ? "Seguindo" : "Seguir"}</button></div>`;
          })
          .join("")
      : (S.profileSearchQuery ? emptyBox("users", "Nenhum perfil público encontrado.") : "")
  }`;
  return html.replace('<div class="col"><h2 class="h2">Quem seguir</h2>', searchBox + '<div class="col"><h2 class="h2">Quem seguir</h2>');
};
      A.openPeopleSearch = () => { S.socialTab = "pessoas"; go("social"); };
      /* ===== boot: link de festa/org espera a leitura do banco; sessão restaura depois do SDK (defer) ===== */
      const __applyHashBase = applyHash;
      // Com Supabase configurado, #/festa/... e #/org/... esperam o banco antes de decidir (senão pareceriam inexistentes).
      if (movaSupabaseConfig().configured) {
        applyHash = function () {
          const h = location.hash.replace(/^#\//, "");
          const rh = recoveryHashInfo();
          if (rh && rh.error) {
            S.recoveryError = rh.error;
            S.route = "recovery";
            render();
            return true;
          }
          if (rh && rh.ok) {
            __recoveryPending = true;
            return false;
          }
          if (/access_token=|refresh_token=/.test(location.hash)) return false;
          // Nao mostra login antes da conferencia da sessao.
          if (!__remoteReady && movaSbStatus() !== "error" && h === "login") {
            S.pendingHash = location.hash;
            if (S.route !== "splash") { S.route = "splash"; render(); }
            return true;
          }
          if (!__remoteReady && movaSbStatus() !== "error" && /^(festa|org)\//.test(h)) {
            S.pendingHash = location.hash;
            if (S.route === "splash" || !S.route) {
              S.route = "splash";
              render();
            }
            return true;
          }
          return __applyHashBase();
        };
        window.removeEventListener("hashchange", __applyHashBase);
        window.addEventListener("hashchange", applyHash);
      }
      function startRemote() {
        if (!sbOn()) return;
        bindAuthEvents();
        restoreSession();
      }
      if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", startRemote);
      else startRemote();

      /* ===== Carregamento por seção: dispara ao trocar de rota e nunca bloqueia a navegação ===== */
      const _renderFinal = render;
      let __lastRoute = null;
      render = function (dir = "fwd") {
        const key = sectionKey();
        if (key && S.route !== __lastRoute) startSectionLoad(key);
        __lastRoute = S.route;
        _renderFinal(dir);
        if(S.route==="city")attachCityMap();
      };
      NONAV.push("visitor", "waitlist", "claim", "onboarding", "recovery");

      /* [BOOT] Primeira pintura garantida: se algo falhar com o estado salvo,
         tenta de novo com o estado inicial limpo; se ainda falhar, o watchdog
         mostra a tela de recuperação. Nunca tela preta. */
      // Com Supabase conectado, mostra só a gota até a sessão ser conferida.
      if (sbOn()) {
        const __le = document.getElementById("load");
        if (__le) { __le.hidden = false; __le.classList.remove("out"); const __lt = document.getElementById("loadt"); if (__lt) __lt.textContent = "Verificando sua sessão"; }
      }
      try {
        if (!applyHash()) {
          if (!S.logged) S.route = "splash";
          else if (!V[S.route]) S.route = "home";
          render();
        }
      } catch (e) {
        window.__movaBootError = e && e.message ? e.message : String(e);
        const alreadyRendered = document.querySelector("#view .screen:not(#bootFallback), #view .splash");
        if (!alreadyRendered) {
          try {
            S = emptyState();
            S.route = "splash";
            render();
          } catch (e2) {
            window.__movaBootError = e2 && e2.message ? e2.message : String(e2);
          }
        }
      }
      if (document.querySelector("#view .screen, #view .splash, #view > *:not(#bootFallback)")) {
        window.__movaBooted = true;
        if(movaSupabaseConfig().configured) {
          $("#load").hidden=false;
          $("#loadt").textContent="Verificando sua sessão";
          document.addEventListener("DOMContentLoaded",()=>{if(!sbOn()) $("#load").hidden=true;},{once:true});
        } else loading("Abrindo o app", 900);
      }

      // [SUPABASE] Índice antigo removido: módulos já ligados não são mais descritos como locais.
      // [PWA] Service worker e cache offline só funcionam em HTTPS ou localhost; file:// não permite instalação.
      if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
        navigator.serviceWorker.register("./service-worker.js").catch((error) => {
          console.warn("[PWA] Não foi possível registrar o service worker.", error);
        });
      }
    