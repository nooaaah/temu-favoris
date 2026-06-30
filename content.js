// content.js
// - Sur une page produit : bouton flottant = ajouter/retirer CE produit des favoris
// - Sur les autres pages (accueil, panier, recherche...) : bouton flottant = ouvrir la liste des favoris
// - Sur les cartes produits (listes, recherche, accueil) : petit coeur pour ajouter sans ouvrir la fiche
//
// Méthode de détection : Temu utilise des <div data-tooltip="goodContainer-{id}"
// data-tooltip-title="..."> pour la plupart de ses cartes produits (pas de vrai <a href>,
// la navigation se fait en JS). On se base donc en priorité sur ces attributs, qui sont
// stables, contrairement aux classes CSS générées aléatoirement.
// En complément, on garde une détection par <a href> classique pour les pages qui en ont.

(function () {
  const PRODUCT_URL_REGEX = /(-g-\d+\.html)|(\/goods\.html)|(goods_id=\d+)|(goods-detail)/i;

  function isProductPage() {
    return PRODUCT_URL_REGEX.test(window.location.pathname + window.location.search);
  }

  function normalizeId(idOrUrl) {
    return idOrUrl.split("?")[0];
  }

  // Identifiant unifié basé sur le goods_id Temu, pour que le même produit ait
  // toujours le même id, qu'il soit détecté via une carte ou via sa page détail.
  function extractGoodsId(url) {
    const m = url.match(/-g-(\d+)\.html/i) || url.match(/goods_id=(\d+)/i);
    return m ? `goods-${m[1]}` : normalizeId(url);
  }

  function toAbsoluteUrl(url) {
    if (!url) return "";
    try {
      return new URL(url, window.location.href).href;
    } catch {
      return "";
    }
  }

  function getRealImageSrc(img) {
    if (!img) return "";
    // On priorise data-src/data-original : sur Temu, "src" contient souvent un
    // placeholder générique tant que l'image n'est pas chargée (lazy-loading),
    // alors que ces attributs data-* contiennent déjà la vraie URL finale.
    const candidates = [
      img.getAttribute("data-src"),
      img.getAttribute("data-original"),
      img.getAttribute("data-lazy-src"),
      img.currentSrc,
      img.src,
    ];
    const srcset = img.getAttribute("data-srcset") || img.getAttribute("srcset");
    if (srcset) candidates.push(srcset.split(",")[0].trim().split(" ")[0]);

    // On évite aussi les images "espace réservé" minuscules (1x1, spacer.gif...)
    const found = candidates.find((c) => {
      if (!c || c.startsWith("data:image") || c.trim() === "") return false;
      if (/placeholder|spacer|blank|loading|1x1/i.test(c)) return false;
      return true;
    });
    return toAbsoluteUrl(found);
  }

  function extractBackgroundImageUrl(el) {
    const bg = window.getComputedStyle(el).backgroundImage;
    if (bg && bg !== "none") {
      const match = bg.match(/url\(["']?(.*?)["']?\)/);
      if (match && match[1] && !match[1].startsWith("data:image")) return toAbsoluteUrl(match[1]);
    }
    return "";
  }

  // Certaines cartes Temu affichent l'image via un <img>, d'autres via un
  // background-image CSS (lazy-loading) : on cherche les deux.
  function findCardImageUrl(card) {
    // Temu marque explicitement la vraie photo produit avec data-js-main-img="true"
    // (l'autre <img> présente est une miniature décorative aria-hidden, pas la bonne photo).
    const mainImg = card.querySelector('img[data-js-main-img="true"]');
    if (mainImg) {
      const src = getRealImageSrc(mainImg);
      if (src) return src;
    }

    const imgs = Array.from(card.querySelectorAll("img")).sort((a, b) => {
      const areaA = (a.naturalWidth || a.width || 0) * (a.naturalHeight || a.height || 0);
      const areaB = (b.naturalWidth || b.width || 0) * (b.naturalHeight || b.height || 0);
      return areaB - areaA;
    });
    for (const img of imgs) {
      const src = getRealImageSrc(img);
      if (src) return src;
    }

    // <picture><source srcset="..."></picture>
    const source = card.querySelector("source[srcset], source[data-srcset]");
    if (source) {
      const srcset = source.getAttribute("srcset") || source.getAttribute("data-srcset");
      if (srcset) {
        const url = srcset.split(",")[0].trim().split(" ")[0];
        if (url) return toAbsoluteUrl(url);
      }
    }

    const all = Array.from(card.querySelectorAll("*")).slice(0, 60); // on limite pour la perf
    for (const el of all) {
      const bgUrl = extractBackgroundImageUrl(el);
      if (bgUrl) return bgUrl;
    }

    // Dernier recours : on scanne tous les attributs à la recherche d'une URL d'image
    for (const el of [card, ...all]) {
      for (const attr of el.attributes || []) {
        if (/placeholder|spacer|blank|loading|1x1/i.test(attr.value)) continue;
        const match = attr.value.match(/https?:\/\/[^\s"']+\.(?:jpg|jpeg|png|webp)[^\s"']*/i);
        if (match) return match[0];
      }
    }

    return "";
  }

  function extractPrice(text) {
    const matches = [...(text || "").matchAll(/(\d+[.,]?\d*)\s?(€|\$)|(€|\$)\s?(\d+[.,]?\d*)/g)];
    const valid = matches
      .map((m) => ({ text: m[0], end: m.index + m[0].length }))
      .filter((m) => text[m.end] !== "/"); // exclut "0,10€/ml"
    if (!valid.length) return "";
    return valid.sort((a, b) => b.text.length - a.text.length)[0].text;
  }

  // ---------- Page produit (fiche détail) ----------

  function extractCurrentProductInfo() {
    const ogTitle = document.querySelector('meta[property="og:title"]')?.content;
    const h1 = document.querySelector("h1")?.innerText;
    const title = ogTitle || h1 || document.title || "Produit Temu";

    const ogImage = document.querySelector('meta[property="og:image"]')?.content;
    const mainImgEl =
      document.querySelector('img[src*="img.kwcdn.com"], img[data-src]') || document.querySelector("img");
    const image = ogImage || getRealImageSrc(mainImgEl) || "";

    const price = extractPrice(document.body.innerText);

    return {
      id: extractGoodsId(window.location.href),
      title: title.trim(),
      image,
      price,
      url: window.location.href,
      addedAt: new Date().toISOString(),
    };
  }

  // ---------- Détection des cartes produits (listes / recherche / accueil) ----------

  const processedProductIds = new Set();

  function isInsideModal(el) {
    if (el.closest('[role="dialog"], [aria-modal="true"]')) return true;
    // Détection générique : toute fenêtre superposée (quick-view, popup...) utilise
    // typiquement position: fixed avec un z-index élevé, peu importe son markup.
    let node = el;
    while (node && node !== document.body) {
      const style = window.getComputedStyle(node);
      const zIndex = parseInt(style.zIndex, 10);
      if (style.position === "fixed" && !isNaN(zIndex) && zIndex >= 100) {
        return true;
      }
      node = node.parentElement;
    }
    return false;
  }

  // Détecte si une fenêtre superposée (aperçu rapide...) occupe une grande partie
  // de l'écran, pour masquer tous les coeurs de la page pendant ce temps.
  function isAnyModalOpen() {
    const candidates = document.body.querySelectorAll("div, section");
    for (const el of candidates) {
      const style = window.getComputedStyle(el);
      if (style.position !== "fixed") continue;
      const zIndex = parseInt(style.zIndex, 10);
      if (isNaN(zIndex) || zIndex < 100) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width >= window.innerWidth * 0.7 && rect.height >= window.innerHeight * 0.5) {
        return true;
      }
    }
    return false;
  }

  function updateModalState() {
    document.body.classList.toggle("temu-fav-modal-open", isAnyModalOpen());
  }

  // Méthode 1 (prioritaire) : cartes avec data-tooltip="goodContainer-{id}"
  function findTooltipCards() {
    return Array.from(document.querySelectorAll('[data-tooltip^="goodContainer-"]')).filter(
      (el) => !el.closest("#temu-fav-panel") && !el.closest("#temu-fav-button") && !isInsideModal(el)
    );
  }

  function extractFromTooltipCard(card) {
    const goodsId = card.getAttribute("data-tooltip").replace("goodContainer-", "");
    const id = `goods-${goodsId}`;
    const title = (card.getAttribute("data-tooltip-title") || "Produit Temu").trim();

    const image = findCardImageUrl(card);

    const priceEl = card.querySelector('[data-type="price"]');
    const price = priceEl ? extractPrice(priceEl.innerText) || priceEl.innerText.trim() : extractPrice(card.innerText);

    // Lien direct si on en trouve un dans la carte, sinon URL basée sur l'ID produit
    const innerLink = card.querySelector('a[href*="-g-"], a[href*="goods"]');
    let url = `https://www.temu.com/goods.html?goods_id=${goodsId}`;
    if (innerLink) {
      try {
        url = new URL(innerLink.getAttribute("href"), window.location.origin).href;
      } catch {
        /* on garde l'URL basée sur l'ID en cas d'échec */
      }
    }

    return {
      id,
      title: title.length > 200 ? title.slice(0, 200) + "..." : title,
      image,
      price,
      url,
      addedAt: new Date().toISOString(),
      _container: card,
    };
  }

  // Méthode 2 (fallback) : cartes avec un vrai <a href>
  function findLinkCards() {
    return Array.from(document.querySelectorAll("a[href]")).filter((a) => {
      const href = a.getAttribute("href") || "";
      if (!PRODUCT_URL_REGEX.test(href)) return false;
      if (a.closest("#temu-fav-panel") || a.closest("#temu-fav-button")) return false;
      if (a.closest('[data-tooltip^="goodContainer-"]')) return false; // déjà couvert par méthode 1
      if (isInsideModal(a)) return false;
      return true;
    });
  }

  function findMainImageAndContainer(link) {
    let candidates = Array.from(link.querySelectorAll("img"));
    if (candidates.length === 0) {
      let parent = link.parentElement;
      for (let i = 0; i < 3 && parent && candidates.length === 0; i++) {
        candidates = Array.from(parent.querySelectorAll("img"));
        parent = parent.parentElement;
      }
    }
    if (candidates.length === 0) return { img: null, container: link };

    const mainImg = candidates.sort((a, b) => {
      const areaA = (a.naturalWidth || a.width || 0) * (a.naturalHeight || a.height || 0);
      const areaB = (b.naturalWidth || b.width || 0) * (b.naturalHeight || b.height || 0);
      return areaB - areaA;
    })[0];

    let container = mainImg.closest("a") || mainImg.parentElement || link;
    const style = window.getComputedStyle(container);
    if (style.overflow === "hidden" || style.overflowX === "hidden" || style.overflowY === "hidden") {
      container = link;
    }
    return { img: mainImg, container };
  }

  function extractFromLinkCard(link) {
    const absoluteUrl = new URL(link.getAttribute("href"), window.location.origin).href;
    const id = extractGoodsId(absoluteUrl);
    const { img: mainImg, container } = findMainImageAndContainer(link);

    const image = getRealImageSrc(mainImg) || findCardImageUrl(container);
    const text = container.innerText || "";
    const lines = text
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l && l.length >= 10);
    const title = lines.reduce((longest, l) => (l.length > longest.length ? l : longest), "") || "Produit Temu";
    const price = extractPrice(text);

    return {
      id,
      title: title.length > 200 ? title.slice(0, 200) + "..." : title,
      image,
      price,
      url: absoluteUrl,
      addedAt: new Date().toISOString(),
      _mainImg: mainImg,
      _container: container,
    };
  }

  // ---------- Stockage ----------

  async function getFavorites() {
    const { favorites = [] } = await chrome.storage.local.get("favorites");
    return favorites;
  }

  async function isFavorite(id) {
    const favorites = await getFavorites();
    return favorites.some((p) => p.id === id);
  }

  async function toggleFavorite(product) {
    const favorites = await getFavorites();
    const exists = favorites.some((p) => p.id === product.id);
    const clean = { id: product.id, title: product.title, image: product.image, price: product.price, url: product.url, addedAt: product.addedAt };
    const updated = exists ? favorites.filter((p) => p.id !== product.id) : [...favorites, clean];
    await chrome.storage.local.set({ favorites: updated });
    return !exists;
  }

  async function removeFavorite(id) {
    const favorites = await getFavorites();
    const updated = favorites.filter((p) => p.id !== id);
    await chrome.storage.local.set({ favorites: updated });
  }

  // ---------- Bouton flottant ----------

  let floatingBtn = null;

  async function setupFloatingButton() {
    floatingBtn = document.createElement("button");
    floatingBtn.id = "temu-fav-button";
    document.body.appendChild(floatingBtn);

    if (isProductPage()) {
      await refreshFloatingButtonAsProductToggle();
      floatingBtn.addEventListener("click", async () => {
        const product = extractCurrentProductInfo();
        const added = await toggleFavorite(product);
        applyFloatingButtonState(added);
      });
    } else {
      await refreshFloatingButtonAsListOpener();
      floatingBtn.addEventListener("click", togglePanel);
    }
  }

  function applyFloatingButtonState(active) {
    floatingBtn.innerHTML = active ? "♥ Ajouté" : "♡ Favoris";
    floatingBtn.classList.toggle("temu-fav-active", active);
  }

  async function refreshFloatingButtonAsProductToggle() {
    const id = extractGoodsId(window.location.href);
    const active = await isFavorite(id);
    applyFloatingButtonState(active);
  }

  async function refreshFloatingButtonAsListOpener() {
    const favorites = await getFavorites();
    floatingBtn.innerHTML = `🛍 Mes favoris (${favorites.length})`;
    floatingBtn.classList.remove("temu-fav-active");
  }

  // ---------- Panneau "liste des favoris" (sur les pages non-produit) ----------

  let panelEl = null;

  function buildPanel() {
    panelEl = document.createElement("div");
    panelEl.id = "temu-fav-panel";
    panelEl.innerHTML = `
      <div id="temu-fav-panel-header">
        <span>Mes favoris</span>
        <button id="temu-fav-panel-close">×</button>
      </div>
      <div id="temu-fav-panel-list"></div>
    `;
    document.body.appendChild(panelEl);

    panelEl.querySelector("#temu-fav-panel-close").addEventListener("click", () => {
      panelEl.classList.remove("temu-fav-panel-open");
    });
  }

  async function renderPanelList() {
    const favorites = await getFavorites();
    const listEl = panelEl.querySelector("#temu-fav-panel-list");

    if (favorites.length === 0) {
      listEl.innerHTML = `<div id="temu-fav-panel-empty">Aucun favori pour le moment.</div>`;
      return;
    }

    listEl.innerHTML = favorites
      .slice()
      .reverse()
      .map(
        (item) => `
        <div class="temu-fav-panel-item" data-id="${encodeURIComponent(item.id)}">
          <img src="${item.image || ""}" alt="" onerror="this.style.visibility='hidden'" />
          <div class="temu-fav-panel-info">
            <a href="${item.url}" target="_blank">${item.title}</a>
            ${item.price ? `<div class="temu-fav-panel-price">${item.price}</div>` : ""}
          </div>
          <button class="temu-fav-panel-remove" title="Retirer">×</button>
        </div>
      `
      )
      .join("");

    listEl.querySelectorAll(".temu-fav-panel-remove").forEach((btn) => {
      btn.addEventListener("click", async (e) => {
        const item = e.target.closest(".temu-fav-panel-item");
        const id = decodeURIComponent(item.dataset.id);
        await removeFavorite(id);
        renderPanelList();
        refreshFloatingButtonAsListOpener();
      });
    });
  }

  async function togglePanel() {
    if (!panelEl) buildPanel();
    const willOpen = !panelEl.classList.contains("temu-fav-panel-open");
    if (willOpen) await renderPanelList();
    panelEl.classList.toggle("temu-fav-panel-open", willOpen);
  }

  // ---------- Injection des coeurs ----------

  function attachHeart(product) {
    const { _container: container, _mainImg: mainImg, id } = product;
    if (!container) return;
    if (processedProductIds.has(id)) return;

    if (container.querySelector(".temu-fav-card-heart")) {
      processedProductIds.add(id);
      return;
    }
    processedProductIds.add(id);

    const computedPosition = window.getComputedStyle(container).position;
    if (computedPosition === "static") {
      container.style.position = "relative";
    }

    const heart = document.createElement("button");
    heart.className = "temu-fav-card-heart";
    heart.innerHTML = "♡";
    heart.title = "Ajouter aux favoris";
    heart.dataset.productId = id;

    isFavorite(id).then((fav) => {
      if (fav) {
        heart.innerHTML = "♥";
        heart.classList.add("temu-fav-card-heart-active");
      }
    });

    heart.addEventListener(
      "click",
      async (e) => {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        const added = await toggleFavorite(product);
        heart.innerHTML = added ? "♥" : "♡";
        heart.classList.toggle("temu-fav-card-heart-active", added);
      },
      true // capture: on intercepte avant le handler de clic JS de la carte (navigation)
    );

    container.appendChild(heart);
  }

  function injectCardHearts() {
    findTooltipCards().forEach((card) => {
      try {
        const product = extractFromTooltipCard(card);
        if (product.id) attachHeart(product);
      } catch (err) {
        /* carte ignorée si structure inattendue */
      }
    });

    findLinkCards().forEach((link) => {
      try {
        const product = extractFromLinkCard(link);
        if (isProductPage() && product.id === extractGoodsId(window.location.href)) return;
        if (product.id) attachHeart(product);
      } catch (err) {
        /* carte ignorée si structure inattendue */
      }
    });
  }

  // ---------- Sync visuelle si les favoris changent ----------

  function syncCardHearts(favorites) {
    const ids = new Set(favorites.map((f) => f.id));
    document.querySelectorAll(".temu-fav-card-heart").forEach((heart) => {
      const active = ids.has(heart.dataset.productId);
      heart.innerHTML = active ? "♥" : "♡";
      heart.classList.toggle("temu-fav-card-heart-active", active);
    });
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || !changes.favorites) return;

    syncCardHearts(changes.favorites.newValue || []);

    if (isProductPage()) {
      refreshFloatingButtonAsProductToggle();
    } else {
      refreshFloatingButtonAsListOpener();
      if (panelEl && panelEl.classList.contains("temu-fav-panel-open")) {
        renderPanelList();
      }
    }
  });

  // ---------- Init ----------

  async function init() {
    await setupFloatingButton();
    injectCardHearts();
    updateModalState();

    let debounceTimer = null;
    const observer = new MutationObserver(() => {
      injectCardHearts();
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(updateModalState, 150);
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  init();
})();
