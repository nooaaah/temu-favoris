// popup.js

const listEl = document.getElementById("favorites-list");
const emptyEl = document.getElementById("empty-state");
const countEl = document.getElementById("count");

function render(favorites) {
  countEl.textContent = favorites.length;

  if (favorites.length === 0) {
    emptyEl.classList.remove("hidden");
    listEl.innerHTML = "";
    return;
  }

  emptyEl.classList.add("hidden");

  listEl.innerHTML = favorites
    .slice()
    .reverse()
    .map(
      (item) => `
      <li class="fav-item" data-id="${encodeURIComponent(item.id)}">
        <img src="${item.image || ""}" alt="" onerror="this.style.visibility='hidden'" />
        <div class="fav-item-info">
          <a href="${item.url}" target="_blank">${item.title}</a>
          ${item.price ? `<div class="fav-item-price">${item.price}</div>` : ""}
        </div>
        <button class="fav-item-remove" title="Retirer">×</button>
      </li>
    `
    )
    .join("");
}

async function loadFavorites() {
  const { favorites = [] } = await chrome.storage.local.get("favorites");
  render(favorites);
}

listEl.addEventListener("click", async (e) => {
  if (!e.target.classList.contains("fav-item-remove")) return;

  const li = e.target.closest(".fav-item");
  const id = decodeURIComponent(li.dataset.id);

  const { favorites = [] } = await chrome.storage.local.get("favorites");
  const updated = favorites.filter((p) => p.id !== id);
  await chrome.storage.local.set({ favorites: updated });

  loadFavorites();
});

loadFavorites();
