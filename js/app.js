// ==========================================================================
// RezkaGo — Основна логіка порталу фільмів (Українська локалізація)
// ==========================================================================

(function () {
  const STORAGE_KEYS = {
    BOOKMARKS: "rezkago_bookmarks_v1",
    COMMENTS: "rezkago_comments_v1",
    VOTES: "rezkago_votes_v1",
    THEME: "rezkago_theme_v1"
  };

  function readJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function writeJSON(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch (_) {}
  }

  class RezkaGoApp {
    constructor() {
      this.bookmarks = new Set(readJSON(STORAGE_KEYS.BOOKMARKS, []));
      this.extraComments = readJSON(STORAGE_KEYS.COMMENTS, {});
      this.votes = readJSON(STORAGE_KEYS.VOTES, {});

      this.activeCategory = "all"; // all | movie | bookmarks
      this.searchQuery = "";
      this.filters = {
        genre: "all",
        voice: "all",
        quality: "all",
        sort: "popular"
      };

      this.currentWatchId = null;
      this.player = new window.RezkaPlayer();

      this.cacheDOM();
      this.initTheme();
      this.bindEvents();
      this.renderAll();
      this.handleHashRoute();
    }

    getAllItems() {
      return [...window.REZKAGO_CATALOG];
    }

    cacheDOM() {
      this.catalogSection = document.getElementById("catalogSection");
      this.watchSection = document.getElementById("watchSection");
      this.moviesGrid = document.getElementById("moviesGrid");
      this.sectionTitleText = document.getElementById("sectionTitleText");
      this.sectionSubtitle = document.getElementById("sectionSubtitle");

      this.navTabs = document.querySelectorAll(".nav-tab[data-cat]");
      this.countAll = document.getElementById("countAll");
      this.countMovies = document.getElementById("countMovies");
      this.countBookmarks = document.getElementById("countBookmarks");

      this.searchInput = document.getElementById("searchInput");
      this.searchClear = document.getElementById("searchClearBtn");

      this.filterGenre = document.getElementById("filterGenre");
      this.filterVoice = document.getElementById("filterVoice");
      this.filterQuality = document.getElementById("filterQuality");
      this.filterSort = document.getElementById("filterSort");
      this.filterResetBtn = document.getElementById("filterResetBtn");

      this.btnTheme = document.getElementById("btnThemeToggle");
      this.btnOpenPlusHeader = document.getElementById("btnOpenPlusHeader");
      this.btnStripPlus = document.getElementById("btnStripPlus");
      this.plusModal = document.getElementById("plusModal");
      this.btnClosePlusModal = document.getElementById("btnClosePlusModal");
      this.btnContinueFree480 = document.getElementById("btnContinueFree480");
      this.plusPayForm = document.getElementById("plusPayForm");
      this.plusCardFields = document.getElementById("plusCardFields");
      this.plusPayError = document.getElementById("plusPayError");
      this.btnPlusSubmit = document.getElementById("btnPlusSubmit");
      this.mockCardNumber = document.getElementById("mockCardNumber");
      this.mockCardExp = document.getElementById("mockCardExp");
      this.payMethodBtns = document.querySelectorAll(".pay-method-btn");

      // Елементи сторінки перегляду
      this.btnBackCatalog = document.getElementById("btnBackCatalog");
      this.breadcrumbTrail = document.getElementById("breadcrumbTrail");
      this.watchTitleRu = document.getElementById("watchTitleRu");
      this.watchOrigLine = document.getElementById("watchOrigLine");
      this.watchPosterImg = document.getElementById("watchPosterImg");
      this.btnWatchBookmark = document.getElementById("btnWatchBookmark");
      this.watchInfoTableBody = document.getElementById("watchInfoTableBody");
      this.watchSynopsisTitle = document.getElementById("watchSynopsisTitle");
      this.watchSynopsisText = document.getElementById("watchSynopsisText");
      this.playerHeaderTitle = document.getElementById("playerHeaderTitle");

      this.btnVoteLike = document.getElementById("btnVoteLike");
      this.btnVoteDislike = document.getElementById("btnVoteDislike");
      this.likeCountSpan = document.getElementById("likeCountSpan");
      this.dislikeCountSpan = document.getElementById("dislikeCountSpan");

      this.relatedGrid = document.getElementById("relatedGrid");
      this.commentForm = document.getElementById("commentForm");
      this.commentAuthorInput = document.getElementById("commentAuthorInput");
      this.commentVoiceSelect = document.getElementById("commentVoiceSelect");
      this.commentTextInput = document.getElementById("commentTextInput");
      this.commentsList = document.getElementById("commentsList");
    }

    initTheme() {
      const saved = localStorage.getItem(STORAGE_KEYS.THEME) || "dark";
      this.applyTheme(saved);
    }

    applyTheme(theme) {
      document.documentElement.setAttribute("data-theme", theme);
      localStorage.setItem(STORAGE_KEYS.THEME, theme);
      this.btnTheme.textContent = theme === "light" ? "🌙 Нічний режим" : "☀️ Денний режим";
    }

    bindEvents() {
      document.getElementById("brandLogo").addEventListener("click", () => {
        this.activeCategory = "all";
        this.closeWatchPage();
        this.renderAll();
      });

      this.navTabs.forEach((tab) => {
        tab.addEventListener("click", () => {
          this.activeCategory = tab.getAttribute("data-cat") || "all";
          this.closeWatchPage();
          this.renderAll();
        });
      });

      this.searchInput.addEventListener("input", () => {
        this.searchQuery = this.searchInput.value.trim();
        this.searchClear.classList.toggle("visible", this.searchQuery.length > 0);
        if (this.currentWatchId) {
          this.closeWatchPage(false);
        }
        this.renderCatalog();
      });

      this.searchClear.addEventListener("click", () => {
        this.searchInput.value = "";
        this.searchQuery = "";
        this.searchClear.classList.remove("visible");
        this.renderCatalog();
      });

      const onFilterChange = () => {
        this.filters.genre = this.filterGenre.value;
        this.filters.voice = this.filterVoice.value;
        this.filters.quality = this.filterQuality.value;
        this.filters.sort = this.filterSort.value;
        this.renderCatalog();
      };

      this.filterGenre.addEventListener("change", onFilterChange);
      this.filterVoice.addEventListener("change", onFilterChange);
      this.filterQuality.addEventListener("change", onFilterChange);
      this.filterSort.addEventListener("change", onFilterChange);

      this.filterResetBtn.addEventListener("click", () => {
        this.filterGenre.value = "all";
        this.filterVoice.value = "all";
        this.filterQuality.value = "all";
        this.filterSort.value = "popular";
        this.searchInput.value = "";
        this.searchQuery = "";
        this.searchClear.classList.remove("visible");
        onFilterChange();
      });

      this.btnTheme.addEventListener("click", () => {
        const cur = document.documentElement.getAttribute("data-theme") || "dark";
        this.applyTheme(cur === "dark" ? "light" : "dark");
      });

      this.btnBackCatalog.addEventListener("click", () => this.closeWatchPage());

      this.btnWatchBookmark.addEventListener("click", () => {
        if (!this.currentWatchId) return;
        this.toggleBookmark(this.currentWatchId);
        this.updateWatchBookmarkUI();
        this.updateCounts();
      });

      this.btnVoteLike.addEventListener("click", () => this.handleVote("like"));
      this.btnVoteDislike.addEventListener("click", () => this.handleVote("dislike"));

      this.commentForm.addEventListener("submit", (e) => {
        e.preventDefault();
        this.submitComment();
      });

      this.initPlusModalEvents();

      window.addEventListener("hashchange", () => this.handleHashRoute());
    }

    initPlusModalEvents() {
      const openModal = () => {
        this.plusPayError.classList.remove("visible");
        this.plusPayError.textContent = "";
        this.btnPlusSubmit.disabled = false;
        this.btnPlusSubmit.textContent = "👑 Оформити «Акаунт+» за 99 грн / міс";
        this.plusModal.classList.add("open");
      };

      const closeModal = () => {
        this.plusModal.classList.remove("open");
      };

      window.openRezkaPlusModal = openModal;

      this.btnOpenPlusHeader.addEventListener("click", openModal);
      this.btnStripPlus.addEventListener("click", openModal);
      this.btnClosePlusModal.addEventListener("click", closeModal);
      this.btnContinueFree480.addEventListener("click", closeModal);

      this.plusModal.addEventListener("click", (e) => {
        if (e.target === this.plusModal) closeModal();
      });

      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && this.plusModal.classList.contains("open")) {
          closeModal();
        }
      });

      this.payMethodBtns.forEach((btn) => {
        btn.addEventListener("click", () => {
          this.payMethodBtns.forEach((b) => b.classList.remove("active"));
          btn.classList.add("active");
          const method = btn.getAttribute("data-method");
          this.plusCardFields.classList.toggle("hidden", method !== "card");
          this.plusPayError.classList.remove("visible");
        });
      });

      this.mockCardNumber.addEventListener("input", () => {
        const digits = this.mockCardNumber.value.replace(/\D/g, "").slice(0, 16);
        this.mockCardNumber.value = digits.replace(/(\d{4})(?=\d)/g, "$1 ");
      });

      this.mockCardExp.addEventListener("input", () => {
        const digits = this.mockCardExp.value.replace(/\D/g, "").slice(0, 4);
        this.mockCardExp.value = digits.length > 2 ? `${digits.slice(0, 2)} / ${digits.slice(2)}` : digits;
      });

      this.plusPayForm.addEventListener("submit", (e) => {
        e.preventDefault();
        this.btnPlusSubmit.disabled = true;
        this.btnPlusSubmit.textContent = "⏳ З'єднання з платіжним шлюзом...";
        this.plusPayError.classList.remove("visible");

        setTimeout(() => {
          this.btnPlusSubmit.disabled = false;
          this.btnPlusSubmit.textContent = "👑 Оформити «Акаунт+» за 99 грн / міс";
          this.plusPayError.innerHTML =
            "⚠️ <strong>Оплата тимчасово недоступна (демо-режим).</strong><br>Платіжна система вимкнена на демонстраційному сайті — кошти (99 грн) не списуються, а якість <strong>720p HD</strong> залишається доступною лише власникам підписки «Акаунт+».";
          this.plusPayError.classList.add("visible");
        }, 550);
      });
    }

    handleHashRoute() {
      const hash = window.location.hash || "";
      if (hash.startsWith("#watch/")) {
        const id = decodeURIComponent(hash.replace("#watch/", ""));
        const found = this.getAllItems().find((m) => m.id === id);
        if (found) {
          this.openWatchPage(found.id, false);
          return;
        }
      }
      if (this.currentWatchId) {
        this.closeWatchPage(false);
      }
    }

    updateCounts() {
      const items = this.getAllItems();
      const moviesCount = items.filter((i) => i.type === "movie").length;
      const bmCount = items.filter((i) => this.bookmarks.has(i.id)).length;

      this.countAll.textContent = items.length;
      this.countMovies.textContent = moviesCount;
      this.countBookmarks.textContent = bmCount;

      this.navTabs.forEach((tab) => {
        const cat = tab.getAttribute("data-cat");
        tab.classList.toggle("active", cat === this.activeCategory && !this.currentWatchId);
      });
    }

    renderAll() {
      this.updateCounts();
      this.renderCatalog();
    }

    getFilteredItems() {
      let list = this.getAllItems();

      if (this.activeCategory === "movie") {
        list = list.filter((i) => i.type === "movie");
      } else if (this.activeCategory === "bookmarks") {
        list = list.filter((i) => this.bookmarks.has(i.id));
      }

      if (this.searchQuery) {
        const q = this.searchQuery.toLowerCase();
        list = list.filter((i) => {
          const hay = [
            i.titleUa,
            i.titleRu,
            i.titleOrig,
            String(i.year),
            i.director,
            ...(i.genres || []),
            ...(i.cast || [])
          ]
            .join(" ")
            .toLowerCase();
          return hay.includes(q);
        });
      }

      if (this.filters.genre !== "all") {
        list = list.filter((i) => i.genres.includes(this.filters.genre));
      }

      if (this.filters.voice !== "all") {
        list = list.filter((i) => i.voiceovers.some((v) => v.id === this.filters.voice));
      }

      if (this.filters.quality !== "all") {
        list = list.filter((i) => i.qualities.includes(this.filters.quality));
      }

      if (this.filters.sort === "imdb") {
        list.sort((a, b) => b.imdb - a.imdb);
      } else if (this.filters.sort === "kp") {
        list.sort((a, b) => b.kp - a.kp);
      } else if (this.filters.sort === "year") {
        list.sort((a, b) => b.year - a.year);
      }

      return list;
    }

    renderCatalog() {
      const titlesMap = {
        all: ["Фільми онлайн у HD", "Культові фільми з вибором українського дубляжу та озвучки «Кубик в Кубе» у 480p / 720p"],
        movie: ["Дивитися фільми онлайн", "Повнометражні фільми з українським дубляжем та озвучкою «Кубик в Кубе»"],
        bookmarks: ["Мої закладки", "Збережені вами фільми для швидкого доступу"]
      };

      const [heading, sub] = titlesMap[this.activeCategory] || titlesMap.all;
      this.sectionTitleText.textContent = this.searchQuery
        ? `Результати пошуку: «${this.searchQuery}»`
        : heading;
      this.sectionSubtitle.textContent = sub;

      const items = this.getFilteredItems();
      this.moviesGrid.innerHTML = "";

      if (items.length === 0) {
        this.renderEmptyState();
        return;
      }

      items.forEach((item) => {
        this.moviesGrid.appendChild(this.createMovieCard(item));
      });
    }

    renderEmptyState() {
      const box = document.createElement("div");
      box.className = "empty-state-box";
      box.style.gridColumn = "1 / -1";

      if (this.activeCategory === "bookmarks") {
        box.innerHTML = `
          <h3>У закладках поки порожньо</h3>
          <p>Натисніть на значок ☆ на картці будь-якого фільму або на сторінці плеєра, щоб зберегти його в закладки.</p>
          <div class="empty-actions">
            <button type="button" class="btn-primary" id="btnGoAllFromEmpty">Перейти до всіх фільмів</button>
          </div>
        `;
        this.moviesGrid.appendChild(box);
        document.getElementById("btnGoAllFromEmpty").addEventListener("click", () => {
          this.activeCategory = "all";
          this.renderAll();
        });
        return;
      }

      box.innerHTML = `
        <h3>Нічого не знайдено</h3>
        <p>Спробуйте скинути фільтри або змінити пошуковий запит.</p>
        <div class="empty-actions">
          <button type="button" class="btn-primary" id="btnResetFromEmpty">Скинути фільтри</button>
        </div>
      `;
      this.moviesGrid.appendChild(box);
      document.getElementById("btnResetFromEmpty").addEventListener("click", () => {
        this.filterResetBtn.click();
      });
    }

    createMovieCard(item) {
      const card = document.createElement("article");
      card.className = "movie-card";

      const displayTitle = item.titleUa || item.titleRu;
      const isSaved = this.bookmarks.has(item.id);
      const typeLabel = item.type === "series" ? "Серіал" : "Фільм";
      const typeClass = item.type === "series" ? "card-badge-type type-series" : "card-badge-type";

      card.innerHTML = `
        <div class="card-poster-wrap">
          <img src="${item.poster}" alt="${displayTitle} (${item.year})" loading="lazy" />
          <span class="${typeClass}">${typeLabel}</span>
          <span class="card-badge-quality">480p / 👑 720p+</span>
          <div class="card-ratings-overlay">
            <span class="rate-chip imdb"><span>IMDb</span> ${item.imdb.toFixed(1)}</span>
            <span class="rate-chip kp"><span>КП</span> ${item.kp.toFixed(1)}</span>
          </div>
          <div class="card-hover-play">
            <div class="play-circle">▶</div>
          </div>
          <button type="button" class="card-bookmark-btn ${isSaved ? "active" : ""}" title="У закладки">
            ${isSaved ? "★" : "☆"}
          </button>
        </div>
        <div class="card-body">
          <h2 class="card-title">${displayTitle}</h2>
          <div class="card-orig">${item.titleOrig} (${item.year})</div>
          <div class="card-meta-line">${item.year}, ${item.country} • ${item.genres.slice(0, 2).join(", ")}</div>
          <div class="card-voices">
            <span class="voice-mini-tag ua">UA: Українська</span>
            <span class="voice-mini-tag kubik">RU: Кубик в Кубе</span>
          </div>
        </div>
      `;

      const openFn = () => this.openWatchPage(item.id);
      card.querySelector(".card-poster-wrap").addEventListener("click", (e) => {
        if (e.target.closest(".card-bookmark-btn")) return;
        openFn();
      });
      card.querySelector(".card-title").addEventListener("click", openFn);

      const bmBtn = card.querySelector(".card-bookmark-btn");
      bmBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        const nowSaved = this.toggleBookmark(item.id);
        bmBtn.classList.toggle("active", nowSaved);
        bmBtn.textContent = nowSaved ? "★" : "☆";
        this.updateCounts();
        if (this.activeCategory === "bookmarks") this.renderCatalog();
      });

      return card;
    }

    toggleBookmark(id) {
      if (this.bookmarks.has(id)) {
        this.bookmarks.delete(id);
      } else {
        this.bookmarks.add(id);
      }
      writeJSON(STORAGE_KEYS.BOOKMARKS, Array.from(this.bookmarks));
      return this.bookmarks.has(id);
    }

    openWatchPage(id, pushHash = true) {
      const item = this.getAllItems().find((m) => m.id === id);
      if (!item) return;

      const displayTitle = item.titleUa || item.titleRu;
      this.currentWatchId = item.id;
      if (pushHash) {
        window.location.hash = `watch/${encodeURIComponent(item.id)}`;
      }

      this.catalogSection.classList.add("hidden");
      this.watchSection.classList.add("active");
      this.updateCounts();

      const catWord = item.type === "series" ? "Серіали" : "Фільми";
      this.breadcrumbTrail.textContent = `Головна / ${catWord} / ${item.genres[0] || "Кіно"} / ${displayTitle} (${item.year})`;

      this.watchTitleRu.textContent = `${displayTitle} (${item.year})`;
      this.watchOrigLine.textContent = `${item.titleOrig} • Вік: ${item.ageRating}`;
      this.watchPosterImg.src = item.poster;
      this.watchPosterImg.alt = displayTitle;

      this.updateWatchBookmarkUI();

      const voicesSummary = item.voiceovers.map((v) => `${v.name} [${v.lang}]`).join(", ");
      const qualitiesSummary = "480p SD (Безкоштовно), 👑 720p HD (Акаунт+ — 99 грн/міс)";

      this.watchInfoTableBody.innerHTML = `
        <tr>
          <th>Рейтинги:</th>
          <td>
            <div class="rating-badges-inline">
              <span class="rating-box">IMDb: <strong>${item.imdb.toFixed(2)}</strong> <small>(${item.imdbVotes})</small></span>
              <span class="rating-box">Кінопошук: <strong>${item.kp.toFixed(2)}</strong> <small>(${item.kpVotes})</small></span>
            </div>
          </td>
        </tr>
        <tr>
          <th>Слоган:</th>
          <td>${item.slogan || "—"}</td>
        </tr>
        <tr>
          <th>Дата виходу:</th>
          <td>${item.releaseDate || item.year + " р."}</td>
        </tr>
        <tr>
          <th>Країна:</th>
          <td>${item.country}</td>
        </tr>
        <tr>
          <th>Режисер:</th>
          <td>${item.director}</td>
        </tr>
        <tr>
          <th>Жанр:</th>
          <td>${item.genres.join(", ")}</td>
        </tr>
        <tr>
          <th>У якості:</th>
          <td><strong>${qualitiesSummary}</strong></td>
        </tr>
        <tr>
          <th>В озвучці:</th>
          <td><strong>${voicesSummary}</strong></td>
        </tr>
        <tr>
          <th>Тривалість:</th>
          <td>${item.duration}</td>
        </tr>
        <tr>
          <th>У ролях актори:</th>
          <td>${(item.cast || []).join(", ")}</td>
        </tr>
      `;

      const noun = item.type === "series" ? "серіал" : "фільм";
      this.watchSynopsisTitle.textContent = `Про що ${noun} «${displayTitle}»:`;
      this.watchSynopsisText.textContent = item.description;
      this.playerHeaderTitle.textContent = `Дивитися онлайн «${displayTitle}» (${item.year}) у 480p та 720p`;

      this.player.loadItem(item);
      this.updateVotesUI(item);
      this.renderRelated(item);
      this.renderComments(item);

      window.scrollTo({ top: 0, behavior: "smooth" });
    }

    closeWatchPage(clearHash = true) {
      this.player.stop();
      this.currentWatchId = null;
      this.watchSection.classList.remove("active");
      this.catalogSection.classList.remove("hidden");
      if (clearHash && window.location.hash.startsWith("#watch/")) {
        history.pushState("", document.title, window.location.pathname + window.location.search);
      }
      this.updateCounts();
    }

    updateWatchBookmarkUI() {
      const saved = this.bookmarks.has(this.currentWatchId);
      this.btnWatchBookmark.classList.toggle("active", saved);
      this.btnWatchBookmark.textContent = saved ? "★ У моїх закладках" : "☆ Додати в закладки";
    }

    handleVote(dir) {
      if (!this.currentWatchId) return;
      const prev = this.votes[this.currentWatchId];
      this.votes[this.currentWatchId] = prev === dir ? null : dir;
      writeJSON(STORAGE_KEYS.VOTES, this.votes);
      const item = this.getAllItems().find((m) => m.id === this.currentWatchId);
      if (item) this.updateVotesUI(item);
    }

    updateVotesUI(item) {
      const userVote = this.votes[item.id] || null;
      const likes = (item.likes || 100) + (userVote === "like" ? 1 : 0);
      const dislikes = (item.dislikes || 10) + (userVote === "dislike" ? 1 : 0);

      this.likeCountSpan.textContent = likes;
      this.dislikeCountSpan.textContent = dislikes;
      this.btnVoteLike.classList.toggle("voted", userVote === "like");
      this.btnVoteDislike.classList.toggle("voted", userVote === "dislike");
    }

    renderRelated(currentItem) {
      this.relatedGrid.innerHTML = "";
      const others = this.getAllItems().filter((m) => m.id !== currentItem.id);
      others.forEach((item) => {
        this.relatedGrid.appendChild(this.createMovieCard(item));
      });
    }

    renderComments(item) {
      const base = item.comments || [];
      const added = this.extraComments[item.id] || [];
      const all = [...added, ...base];

      this.commentsList.innerHTML = "";
      all.forEach((c) => {
        const div = document.createElement("div");
        div.className = "comment-item";
        div.innerHTML = `
          <div class="comment-head">
            <span class="comment-author">${this.escapeHTML(c.author)}</span>
            <span class="comment-meta">${this.escapeHTML(c.voiceTag || "Глядач")} • ${this.escapeHTML(c.date)}</span>
          </div>
          <div class="comment-text">${this.escapeHTML(c.text)}</div>
        `;
        this.commentsList.appendChild(div);
      });
    }

    submitComment() {
      if (!this.currentWatchId) return;
      const author = this.commentAuthorInput.value.trim() || "Гість";
      const text = this.commentTextInput.value.trim();
      const voiceTag = this.commentVoiceSelect.value;
      if (!text) return;

      if (!this.extraComments[this.currentWatchId]) {
        this.extraComments[this.currentWatchId] = [];
      }
      this.extraComments[this.currentWatchId].unshift({
        author,
        voiceTag,
        date: "Щойно",
        text
      });
      writeJSON(STORAGE_KEYS.COMMENTS, this.extraComments);

      this.commentTextInput.value = "";
      const item = this.getAllItems().find((m) => m.id === this.currentWatchId);
      if (item) this.renderComments(item);
    }

    escapeHTML(str) {
      return String(str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    window.rezkaGoApp = new RezkaGoApp();
  });
})();
