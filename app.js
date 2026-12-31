(function(){
  "use strict";

  var STORAGE_KEY_MY = "kinodnevnik_v1_my";
  var STORAGE_KEY_FRIEND = "kinodnevnik_v1_friend";
  var STORAGE_KEY_API = "kinodnevnik_v1_apikey";
  var DATA_VERSION = 1;
  var EXTERNAL_ENDPOINT = "https://kinopoiskapiunofficial.tech/api/v2.1/films/search-by-keyword";

  var Storage = {
    loadMovies: function(key){
      try{
        var raw = localStorage.getItem(key);
        if(!raw) return null;
        var parsed = JSON.parse(raw);
        if(!Array.isArray(parsed)) return null;
        return parsed.map(normalizeMovie);
      }catch(e){
        return null;
      }
    },
    saveMovies: function(key, list){
      try{
        localStorage.setItem(key, JSON.stringify(list));
        return true;
      }catch(e){
        return false;
      }
    },
    loadApiKey: function(){
      try{
        var k = localStorage.getItem(STORAGE_KEY_API);
        return (typeof k === "string" && k.trim()) ? k.trim() : "";
      }catch(e){
        return "";
      }
    },
    saveApiKey: function(key){
      try{
        if(key && String(key).trim()){
          localStorage.setItem(STORAGE_KEY_API, String(key).trim());
        }else{
          localStorage.removeItem(STORAGE_KEY_API);
        }
        return true;
      }catch(e){
        return false;
      }
    }
  };

  function normalizeEp(ep){
    if(ep === null || ep === undefined) return null;
    if(typeof ep !== "object") return null;
    var sn = parseInt(ep.sn, 10);
    var ch = parseInt(ep.ch, 10);
    if(isNaN(sn) || sn < 1) sn = 1;
    if(isNaN(ch) || ch < 0) ch = 0;
    return { sn: sn, ch: ch };
  }

  function normalizeMovie(m){
    m = (m && typeof m === "object") ? m : {};
    var out = {
      v: DATA_VERSION,
      id: typeof m.id === "string" && m.id ? m.id : genId(),
      t: typeof m.t === "string" ? m.t : "",
      y: (typeof m.y === "number" && isFinite(m.y)) ? Math.round(m.y) : null,
      p: safePosterUrl(m.p),
      s: (m.s === "plan") ? "plan" : "watched",
      r: (typeof m.r === "number" && m.r >= 1 && m.r <= 10) ? Math.round(m.r) : null,
      d: typeof m.d === "string" ? m.d : "",
      n: typeof m.n === "string" ? m.n.slice(0,2000) : ""
    };
    var ep = normalizeEp(m.ep);
    if(ep) out.ep = ep;
    if(typeof m.f === "string"){
      var f = m.f.trim().slice(0,15);
      if(f) out.f = f;
    }
    return out;
  }

  function safePosterUrl(u){
    if(typeof u !== "string") return "";
    var s = u.trim();
    if(!s) return "";
    if(/no-poster/i.test(s)) return "";
    if(/^https?:\/\//i.test(s)) return s;
    return "";
  }

  function genId(){
    return "m" + Date.now().toString(36) + Math.random().toString(36).slice(2,8);
  }

  function escapeHtml(str){
    return String(str == null ? "" : str)
      .replace(/&/g,"&amp;")
      .replace(/</g,"&lt;")
      .replace(/>/g,"&gt;")
      .replace(/"/g,"&quot;")
      .replace(/'/g,"&#39;");
  }

  function normalizeTitle(title){
    return String(title || "").trim().toLowerCase().replace(/\s+/g, " ");
  }

  function toYearNumber(y){
    if(y === null || y === undefined || y === "") return null;
    var n = parseInt(y, 10);
    return isNaN(n) ? null : n;
  }

  function findDuplicateMovie(title, year, excludeId){
    var normTitle = normalizeTitle(title);
    if(!normTitle) return null;
    var yNum = toYearNumber(year);
    for(var i = 0; i < myMovies.length; i++){
      var m = myMovies[i];
      if(excludeId && m.id === excludeId) continue;
      if(normalizeTitle(m.t) !== normTitle) continue;
      var mY = toYearNumber(m.y);
      if(yNum !== null && mY !== null && yNum !== mY) continue;
      return m;
    }
    return null;
  }

  var FRIEND_COLORS = [
    "#ffb020",
    "#3ddc84",
    "#5b8cff",
    "#a86bff",
    "#ff7a59",
    "#2ec4b6",
    "#e56b6f",
    "#f4a261"
  ];

  function friendColor(name){
    var s = String(name || "");
    var h = 0;
    for(var i = 0; i < s.length; i++){
      h = (h * 31 + s.charCodeAt(i)) % 100000;
    }
    return FRIEND_COLORS[h % FRIEND_COLORS.length];
  }

  function seedMovies(){
    return [
      {
        v: DATA_VERSION, id: genId(),
        t: "Интерстеллар", y: 2014,
        p: "", s: "watched", r: 10, d: "2024-03-14",
        n: "Масштабная история о времени, любви и космосе."
      },
      {
        v: DATA_VERSION, id: genId(),
        t: "Дюна", y: 2021,
        p: "", s: "watched", r: 8, d: "2024-05-02",
        n: "Визуально мощная экранизация, отличный звук и атмосфера."
      },
      {
        v: DATA_VERSION, id: genId(),
        t: "Бегущий по лезвию 2049", y: 2017,
        p: "", s: "plan", r: null, d: "",
        n: ""
      }
    ];
  }

  var myMovies = Storage.loadMovies(STORAGE_KEY_MY);
  if(myMovies === null){
    myMovies = seedMovies();
    Storage.saveMovies(STORAGE_KEY_MY, myMovies);
  }
  var friendMovies = Storage.loadMovies(STORAGE_KEY_FRIEND) || [];

  var state = {
    tab: "all",
    typeFilter: "all",
    query: "",
    editingId: null,
    editingTarget: "my",
    editingKind: "movie",
    externalLoading: false,
    externalResults: [],
    externalError: "",
    externalHint: "",
    externalQuery: ""
  };

  var els = {
    tabs: document.getElementById("tabs"),
    typeFilter: document.getElementById("typeFilter"),
    content: document.getElementById("content"),
    search: document.getElementById("search"),
    btnApiKey: document.getElementById("btnApiKey"),
    extResults: document.getElementById("extResults"),
    extHeadRight: document.getElementById("extHeadRight"),
    extStatus: document.getElementById("extStatus"),
    extList: document.getElementById("extList"),
    cntAll: document.getElementById("cntAll"),
    cntWatched: document.getElementById("cntWatched"),
    cntPlan: document.getElementById("cntPlan"),
    cntFriend: document.getElementById("cntFriend"),
    modalBackdrop: document.getElementById("modalBackdrop"),
    modalTitle: document.getElementById("modalTitle"),
    formError: document.getElementById("formError"),
    movieForm: document.getElementById("movieForm"),
    friendField: document.getElementById("friendField"),
    fFriend: document.getElementById("fFriend"),
    fTitle: document.getElementById("fTitle"),
    fYear: document.getElementById("fYear"),
    fStatus: document.getElementById("fStatus"),
    fRating: document.getElementById("fRating"),
    ratingHint: document.getElementById("ratingHint"),
    fDate: document.getElementById("fDate"),
    fPoster: document.getElementById("fPoster"),
    fReview: document.getElementById("fReview"),
    typeSwitch: document.getElementById("typeSwitch"),
    epFields: document.getElementById("epFields"),
    fSeason: document.getElementById("fSeason"),
    fEpisode: document.getElementById("fEpisode"),
    reviewCounter: document.getElementById("reviewCounter"),
    btnAdd: document.getElementById("btnAdd"),
    btnCancel: document.getElementById("btnCancel"),
    btnExport: document.getElementById("btnExport"),
    btnImport: document.getElementById("btnImport"),
    fileImport: document.getElementById("fileImport"),
    chkReviews: document.getElementById("chkReviews"),
    apiKeyBackdrop: document.getElementById("apiKeyBackdrop"),
    fApiKey: document.getElementById("fApiKey"),
    btnApiKeySave: document.getElementById("btnApiKeySave"),
    btnApiKeyClear: document.getElementById("btnApiKeyClear"),
    btnApiKeyCancel: document.getElementById("btnApiKeyCancel"),
    toast: document.getElementById("toast")
  };

  var toastTimer = null;
  function showToast(msg){
    els.toast.textContent = msg;
    els.toast.classList.add("show");
    if(toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function(){
      els.toast.classList.remove("show");
    }, 2200);
  }

  function showFormError(msg){
    els.formError.textContent = msg;
    els.formError.classList.add("show");
  }

  function clearFormError(){
    els.formError.textContent = "";
    els.formError.classList.remove("show");
  }

  function syncRatingField(){
    var isPlan = els.fStatus.value === "plan";
    els.fRating.disabled = isPlan;
    if(isPlan){
      els.fRating.value = "";
      els.ratingHint.style.display = "block";
    }else{
      els.ratingHint.style.display = "none";
    }
  }

  function setKind(kind){
    state.editingKind = (kind === "series") ? "series" : "movie";
    Array.prototype.forEach.call(els.typeSwitch.querySelectorAll("button[data-kind]"), function(b){
      if(b.getAttribute("data-kind") === state.editingKind) b.classList.add("active");
      else b.classList.remove("active");
    });
    els.epFields.style.display = (state.editingKind === "series") ? "" : "none";
  }

  function ratingClass(r){
    if(r === null) return "";
    if(r >= 8) return "high";
    if(r >= 5) return "mid";
    return "low";
  }

  function placeholderGradient(title){
    var str = String(title || "Без названия");
    var h = 0;
    for(var i = 0; i < str.length; i++){
      h = (h * 31 + str.charCodeAt(i)) % 360;
    }
    var h2 = (h + 55) % 360;
    return "linear-gradient(135deg,hsl(" + h + ",65%,42%),hsl(" + h2 + ",70%,28%))";
  }

  function firstLetter(title){
    var s = String(title || "").trim();
    if(!s) return "?";
    var ch = s.charAt(0);
    return ch.toUpperCase();
  }

  function isSafeHttpUrl(u){
    return /^https?:\/\//i.test(String(u || ""));
  }

  function getActiveList(){
    if(state.tab === "friend") return friendMovies;
    if(state.tab === "watched") return myMovies.filter(function(m){ return m.s === "watched"; });
    if(state.tab === "plan") return myMovies.filter(function(m){ return m.s === "plan"; });
    return myMovies.slice();
  }

  function filterByType(list){
    if(state.typeFilter === "movie") return list.filter(function(m){ return !m.ep; });
    if(state.typeFilter === "series") return list.filter(function(m){ return Boolean(m.ep); });
    return list;
  }

  function filterList(list){
    var q = state.query.trim().toLowerCase();
    if(!q) return list;
    return list.filter(function(m){
      return (m.t || "").toLowerCase().indexOf(q) !== -1;
    });
  }

  function render(){
    els.cntAll.textContent = String(myMovies.length);
    els.cntWatched.textContent = String(myMovies.filter(function(m){ return m.s === "watched"; }).length);
    els.cntPlan.textContent = String(myMovies.filter(function(m){ return m.s === "plan"; }).length);
    els.cntFriend.textContent = String(friendMovies.length);

    Array.prototype.forEach.call(els.tabs.querySelectorAll(".tab"), function(t){
      if(t.getAttribute("data-tab") === state.tab) t.classList.add("active");
      else t.classList.remove("active");
    });

    Array.prototype.forEach.call(els.typeFilter.querySelectorAll("button[data-type]"), function(b){
      if(b.getAttribute("data-type") === state.typeFilter) b.classList.add("active");
      else b.classList.remove("active");
    });

    var list = filterList(filterByType(getActiveList()));
    if(list.length === 0){
      var msg = state.query.trim()
        ? "Ничего не найдено по запросу «" + escapeHtml(state.query.trim()) + "»."
        : (state.tab === "friend"
            ? "Вкладка «От друга» пока пуста. Нажмите «+ Добавить фильм» или «Импорт .json», чтобы добавить фильмы."
            : "Здесь пока нет фильмов. Нажмите «+ Добавить фильм».");
      els.content.innerHTML = '<div class="empty">' + msg + '</div>';
      return;
    }

    var isFriend = (state.tab === "friend");
    var html = '<div class="grid">';
    for(var i = 0; i < list.length; i++){
      var m = list[i];
      var titleEsc = escapeHtml(m.t || "Без названия");
      var initialEsc = escapeHtml(firstLetter(m.t));
      var posterHtml;
      if(isSafeHttpUrl(m.p)){
        posterHtml =
          '<img src="' + escapeHtml(m.p) + '" alt="' + titleEsc + '" loading="lazy" ' +
          'referrerpolicy="no-referrer" ' +
          'onerror="this.style.display=\'none\';this.nextElementSibling.style.display=\'flex\'">' +
          '<div class="placeholder" style="display:none;background:' + placeholderGradient(m.t) + '">' +
          initialEsc + '</div>';
      }else{
        posterHtml =
          '<div class="placeholder" style="display:flex;background:' + placeholderGradient(m.t) + '">' +
          initialEsc + '</div>';
      }

      var badgeHtml = "";
      if(m.s === "watched" && m.r !== null){
        badgeHtml = '<div class="badge ' + ratingClass(m.r) + '">' + m.r + '/10</div>';
      }

      var statusText = (m.s === "plan") ? "В планах" : "Посмотрел";
      var statusHtml = '<div class="status-tag">' + statusText + '</div>';

      var epBadgeHtml = "";
      if(m.ep){
        var isDone = (m.s === "watched");
        var epText = (isDone ? "Досмотрел" : "Смотрю") + " · С" + m.ep.sn + " · Э" + m.ep.ch;
        epBadgeHtml = '<div class="ep-badge' + (isDone ? ' done' : '') + '">' + escapeHtml(epText) + '</div>';
      }

      var friendBadgeHtml = "";
      if(isFriend && typeof m.f === "string" && m.f.trim()){
        var friendName = m.f.trim();
        friendBadgeHtml =
          '<div class="friend-badge" style="background:' + friendColor(friendName) + '">' +
          escapeHtml(friendName) +
          '</div>';
      }

      var metaParts = [];
      if(m.y !== null) metaParts.push(String(m.y));
      if(m.d) metaParts.push(escapeHtml(m.d));
      var metaHtml = metaParts.length ? '<div class="meta">' + metaParts.join(" • ") + '</div>' : "";

      var reviewHtml = "";
      if(m.n && m.n.trim()){
        reviewHtml = '<div class="review">' + escapeHtml(m.n) + '</div>';
      }

      var actionsHtml = "";
      if(!isFriend){
        var canInc = m.ep && m.s === "plan";
        actionsHtml =
          '<div class="card-actions">' +
            '<button class="btn-small" data-action="edit" data-id="' + escapeHtml(m.id) + '">Изменить</button>' +
            '<button class="btn-small btn-danger" data-action="delete" data-id="' + escapeHtml(m.id) + '">Удалить</button>' +
            (canInc ? '<button class="btn-small btn-primary" data-action="inc-ep" data-id="' + escapeHtml(m.id) + '">+1 серия</button>' : '') +
          '</div>';
      }else{
        actionsHtml =
          '<div class="card-actions">' +
            '<button class="btn-small" data-action="edit-friend" data-id="' + escapeHtml(m.id) + '">Изменить</button>' +
            '<button class="btn-small btn-danger" data-action="delete-friend" data-id="' + escapeHtml(m.id) + '">Удалить</button>' +
          '</div>';
      }

      html +=
        '<div class="card" data-id="' + escapeHtml(m.id) + '">' +
          '<div class="poster">' + posterHtml + badgeHtml + statusHtml + epBadgeHtml + friendBadgeHtml + '</div>' +
          '<div class="card-body">' +
            '<div class="title">' + titleEsc + '</div>' +
            metaHtml +
            reviewHtml +
            actionsHtml +
          '</div>' +
        '</div>';
    }
    html += '</div>';
    els.content.innerHTML = html;
  }

  function buildMiniPoster(r){
    var title = r.t || "Без названия";
    var titleEsc = escapeHtml(title);
    var initial = escapeHtml(firstLetter(title));
    var grad = placeholderGradient(title);
    var ph =
      '<div class="mini-ph" style="background:' + grad + '">' +
        '<span class="mini-initial">' + initial + '</span>' +
      '</div>';

    if(isSafeHttpUrl(r.p)){
      return (
        '<img src="' + escapeHtml(r.p) + '" alt="' + titleEsc + '" loading="lazy" ' +
        'referrerpolicy="no-referrer" ' +
        'onerror="this.style.display=\'none\';this.nextElementSibling.style.display=\'flex\'">' +
        '<div class="mini-ph" style="display:none;background:' + grad + '">' +
          '<span class="mini-initial">' + initial + '</span>' +
        '</div>'
      );
    }
    return ph;
  }

  function renderExternalResults(){
    var show = false;
    var q = state.externalQuery.trim();
    if(q.length >= 2){
      if(state.externalError || state.externalLoading || state.externalHint || state.externalResults.length > 0){
        show = true;
      }
    }

    if(!show){
      els.extResults.classList.remove("open");
      els.extStatus.style.display = "none";
      els.extList.innerHTML = "";
      els.extHeadRight.textContent = "";
      return;
    }

    els.extResults.classList.add("open");
    els.extHeadRight.textContent = q ? ("запрос: " + escapeHtml(q)) : "";

    var statusEl = els.extStatus;
    if(state.externalError){
      statusEl.style.display = "block";
      statusEl.className = "ext-status err";
      statusEl.textContent = state.externalError;
    }else if(state.externalHint){
      statusEl.style.display = "block";
      statusEl.className = "ext-status";
      statusEl.textContent = state.externalHint;
    }else if(state.externalLoading){
      statusEl.style.display = "block";
      statusEl.className = "ext-status";
      statusEl.textContent = "Ищем в Kinopoisk API…";
    }else if(state.externalResults.length === 0){
      statusEl.style.display = "block";
      statusEl.className = "ext-status";
      statusEl.textContent = "Ничего не нашлось во внешнем поиске.";
    }else{
      statusEl.style.display = "none";
      statusEl.textContent = "";
    }

    var html = "";
    for(var i = 0; i < state.externalResults.length; i++){
      var r = state.externalResults[i];
      var title = r.t || "Без названия";
      var titleEsc = escapeHtml(title);
      var meta = (r.y !== null && r.y !== undefined) ? String(r.y) : "год не указан";
      var dup = findDuplicateMovie(r.t, r.y, null);

      var addHtml;
      if(dup){
        addHtml = '<button class="btn-small btn-disabled" type="button" disabled>Уже в списке</button>';
      }else{
        addHtml = '<button class="btn-small btn-primary" data-ext-add="' + i + '">+ Добавить</button>';
      }

      html +=
        '<div class="ext-row">' +
          '<div class="ext-mini">' + buildMiniPoster(r) + '</div>' +
          '<div class="ext-info">' +
            '<div class="ext-title">' + titleEsc + '</div>' +
            '<div class="ext-meta">' + meta + '</div>' +
          '</div>' +
          '<div class="ext-add">' + addHtml + '</div>' +
        '</div>';
    }
    els.extList.innerHTML = html;
  }

  async function searchMoviesExternal(query){
    var q = String(query || "").trim();
    var key = Storage.loadApiKey();
    if(!q) return { ok: true, items: [] };
    if(!key){
      return { ok: false, code: "no-key", message: "API-ключ не задан. Нажмите «API-ключ», чтобы вставить токен Kinopoisk API Unofficial." };
    }

    var url = EXTERNAL_ENDPOINT + "?keyword=" + encodeURIComponent(q) + "&page=1";
    var resp;
    try{
      resp = await fetch(url, {
        method: "GET",
        headers: {
          "X-API-KEY": key,
          "Content-Type": "application/json"
        }
      });
    }catch(e){
      return { ok: false, code: "network", message: "Ошибка сети. Не удалось связаться с Kinopoisk API." };
    }

    if(resp.status === 401){
      return { ok: false, code: "auth", message: "Неверный API-ключ (401). Проверьте токен в окне «API-ключ»." };
    }
    if(resp.status === 402 || resp.status === 429){
      return { ok: false, code: "limit", message: "Закончился лимит запросов (код " + resp.status + "). Попробуйте позже." };
    }
    if(!resp.ok){
      return { ok: false, code: "http", message: "Kinopoisk API вернул ошибку " + resp.status + "." };
    }

    var data;
    try{
      data = await resp.json();
    }catch(e){
      return { ok: false, code: "parse", message: "Не удалось разобрать ответ Kinopoisk API." };
    }

    var films = (data && Array.isArray(data.films)) ? data.films : [];
    var items = films.slice(0, 8).map(function(f){
      f = f || {};
      var year = null;
      if(f.year !== undefined && f.year !== null && String(f.year) !== ""){
        var yn = parseInt(f.year, 10);
        if(!isNaN(yn)) year = yn;
      }
      var poster = f.posterUrlPreview || f.posterUrl || "";
      return {
        t: f.nameRu || f.nameEn || "",
        y: year,
        p: safePosterUrl(poster)
      };
    });

    return { ok: true, items: items };
  }

  var externalTimer = null;
  var externalReqSeq = 0;

  function scheduleExternalSearch(){
    var q = state.query.trim();
    if(externalTimer) clearTimeout(externalTimer);

    if(q.length < 2){
      state.externalResults = [];
      state.externalError = "";
      state.externalHint = "";
      state.externalLoading = false;
      state.externalQuery = "";
      renderExternalResults();
      return;
    }

    state.externalQuery = q;
    state.externalResults = [];
    state.externalError = "";
    state.externalHint = "";
    state.externalLoading = true;
    renderExternalResults();

    externalTimer = setTimeout(function(){
      runExternalSearch(q);
    }, 450);
  }

  async function runExternalSearch(q){
    var seq = ++externalReqSeq;
    state.externalLoading = true;
    renderExternalResults();

    var result = await searchMoviesExternal(q);
    if(seq !== externalReqSeq) return;

    state.externalLoading = false;

    if(!result.ok){
      if(result.code === "no-key"){
        state.externalHint = result.message;
        state.externalError = "";
      }else{
        state.externalError = result.message;
        state.externalHint = "";
      }
      state.externalResults = [];
      renderExternalResults();
      return;
    }

    state.externalError = "";
    state.externalHint = "";
    state.externalResults = result.items;
    renderExternalResults();
  }

  function openModal(movie, target){
    state.editingTarget = target || "my";
    state.editingId = movie ? (movie.id || null) : null;
    var isFriendTarget = state.editingTarget === "friend";

    els.modalTitle.textContent = isFriendTarget
      ? (state.editingId ? "Изменить фильм от друга" : "Добавить от друга")
      : (state.editingId ? "Изменить фильм" : "Добавить фильм");

    els.friendField.style.display = isFriendTarget ? "block" : "none";
    els.fFriend.value = (movie && typeof movie.f === "string") ? movie.f : "";

    els.fTitle.value = movie ? (movie.t || "") : "";
    els.fYear.value = (movie && movie.y !== null && movie.y !== undefined) ? String(movie.y) : "";
    els.fStatus.value = movie ? (movie.s || "watched") : "watched";
    els.fRating.value = (movie && movie.r !== null && movie.r !== undefined) ? String(movie.r) : "";
    els.fDate.value = movie ? (movie.d || "") : "";
    els.fPoster.value = movie ? (movie.p || "") : "";
    els.fReview.value = movie ? (movie.n || "") : "";

    if(movie && movie.ep){
      els.fSeason.value = String(movie.ep.sn);
      els.fEpisode.value = String(movie.ep.ch);
      setKind("series");
    }else{
      els.fSeason.value = "";
      els.fEpisode.value = "";
      setKind("movie");
    }

    syncRatingField();
    clearFormError();
    updateCounter();
    els.modalBackdrop.classList.add("open");
    setTimeout(function(){ els.fTitle.focus(); }, 30);
  }

  function closeModal(){
    els.modalBackdrop.classList.remove("open");
    state.editingId = null;
    state.editingTarget = "my";
    clearFormError();
  }

  function updateCounter(){
    els.reviewCounter.textContent = els.fReview.value.length + " / 2000";
  }

  function readForm(){
    var title = els.fTitle.value.trim();
    if(!title){
      showFormError("Укажите название фильма");
      els.fTitle.focus();
      return null;
    }
    var yearRaw = els.fYear.value.trim();
    var year = null;
    if(yearRaw !== ""){
      var yn = parseInt(yearRaw, 10);
      if(isNaN(yn) || yn < 1888 || yn > 2100){
        showFormError("Год должен быть от 1888 до 2100");
        els.fYear.focus();
        return null;
      }
      year = yn;
    }
    var status = els.fStatus.value === "plan" ? "plan" : "watched";
    var rating = null;
    if(status === "watched"){
      var ratingRaw = els.fRating.value;
      if(ratingRaw !== ""){
        var rn = parseInt(ratingRaw, 10);
        if(isNaN(rn) || rn < 1 || rn > 10){
          showFormError("Оценка должна быть от 1 до 10");
          return null;
        }
        rating = rn;
      }
    }
    var posterRaw = els.fPoster.value.trim();
    var poster = "";
    if(posterRaw !== ""){
      if(!/^https?:\/\//i.test(posterRaw)){
        showFormError("URL постера должен начинаться с http:// или https://");
        els.fPoster.focus();
        return null;
      }
      poster = posterRaw;
    }

    var ep = null;
    if(state.editingKind === "series"){
      var seasonRaw = els.fSeason.value.trim();
      var episodeRaw = els.fEpisode.value.trim();
      if(seasonRaw === "" && episodeRaw === ""){
        ep = { sn: 1, ch: 1 };
      }else{
        var sn = seasonRaw === "" ? 1 : parseInt(seasonRaw, 10);
        var ch = episodeRaw === "" ? 1 : parseInt(episodeRaw, 10);
        if(isNaN(sn) || sn < 1){
          showFormError("Сезон должен быть числом от 1");
          els.fSeason.focus();
          return null;
        }
        if(isNaN(ch) || ch < 1){
          showFormError("Серия должна быть числом от 1");
          els.fEpisode.focus();
          return null;
        }
        ep = { sn: sn, ch: ch };
      }
    }

    var isFriendTarget = state.editingTarget === "friend";

    if(!isFriendTarget){
      var dup = findDuplicateMovie(title, year, state.editingId);
      if(dup){
        showFormError("Этот фильм уже есть в дневнике");
        els.fTitle.focus();
        return null;
      }
    }

    var review = els.fReview.value.slice(0, 2000);
    var movie = {
      v: DATA_VERSION,
      id: state.editingId || genId(),
      t: title,
      y: year,
      p: poster,
      s: status,
      r: status === "plan" ? null : rating,
      d: els.fDate.value || "",
      n: review
    };
    if(ep) movie.ep = ep;

    if(isFriendTarget){
      var friendName = els.fFriend.value.trim().slice(0, 15);
      if(friendName){
        movie.f = friendName;
      }
    }

    return movie;
  }

  function saveMovie(movie){
    var target = state.editingTarget;
    var list = (target === "friend") ? friendMovies : myMovies;

    if(state.editingId){
      for(var i = 0; i < list.length; i++){
        if(list[i].id === state.editingId){
          list[i] = movie;
          break;
        }
      }
    }else{
      list.unshift(movie);
    }

    if(target === "friend"){
      Storage.saveMovies(STORAGE_KEY_FRIEND, friendMovies);
    }else{
      Storage.saveMovies(STORAGE_KEY_MY, myMovies);
    }

    var wasEditing = !!state.editingId;
    closeModal();
    render();
    renderExternalResults();
    showToast(wasEditing ? "Фильм обновлён" : "Фильм добавлен");
  }

  function deleteMovie(id){
    if(!confirm("Удалить этот фильм из дневника?")) return;
    myMovies = myMovies.filter(function(m){ return m.id !== id; });
    Storage.saveMovies(STORAGE_KEY_MY, myMovies);
    render();
    renderExternalResults();
    showToast("Фильм удалён");
  }

  function deleteFriendMovie(id){
    if(!confirm("Удалить этот фильм из списка «От друга»?")) return;
    friendMovies = friendMovies.filter(function(m){ return m.id !== id; });
    Storage.saveMovies(STORAGE_KEY_FRIEND, friendMovies);
    render();
    showToast("Фильм удалён");
  }

  function findMyMovie(id){
    for(var i = 0; i < myMovies.length; i++){
      if(myMovies[i].id === id) return myMovies[i];
    }
    return null;
  }

  function findFriendMovie(id){
    for(var i = 0; i < friendMovies.length; i++){
      if(friendMovies[i].id === id) return friendMovies[i];
    }
    return null;
  }

  function incrementEpisode(id){
    var m = findMyMovie(id);
    if(!m || !m.ep) return;
    m.ep.ch = m.ep.ch + 1;
    Storage.saveMovies(STORAGE_KEY_MY, myMovies);
    render();
    showToast("Прогресс: С" + m.ep.sn + " · Э" + m.ep.ch);
  }

  function exportJson(){
    var includeReviews = els.chkReviews.checked;
    var data = myMovies.map(function(m){
      var out = {
        v: DATA_VERSION,
        id: m.id,
        t: m.t,
        y: m.y,
        p: m.p,
        s: m.s,
        r: m.r,
        d: m.d,
        n: includeReviews ? m.n : ""
      };
      if(m.ep) out.ep = { sn: m.ep.sn, ch: m.ep.ch };
      return out;
    });
    var blob = new Blob([JSON.stringify(data, null, 2)], {type: "application/json"});
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    var stamp = new Date().toISOString().slice(0,10);
    a.href = url;
    a.download = "kinodnevnik-" + stamp + ".json";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function(){ URL.revokeObjectURL(url); }, 1000);
    showToast("Экспортировано фильмов: " + data.length);
  }

  function handleImportFile(file){
    var reader = new FileReader();
    reader.onload = function(){
      try{
        var parsed = JSON.parse(String(reader.result));
        if(!Array.isArray(parsed)){
          showToast("Файл должен содержать массив фильмов");
          return;
        }
        var incoming = parsed.map(function(item){
          var m = normalizeMovie(item);
          m.id = genId();
          return m;
        });
        if(incoming.length === 0){
          showToast("В файле нет фильмов");
          return;
        }
        friendMovies = incoming;
        Storage.saveMovies(STORAGE_KEY_FRIEND, friendMovies);
        state.tab = "friend";
        state.query = "";
        els.search.value = "";
        scheduleExternalSearch();
        render();
        showToast("Загружено из файла: " + incoming.length);
      }catch(e){
        showToast("Не удалось прочитать JSON");
      }
    };
    reader.onerror = function(){
      showToast("Ошибка чтения файла");
    };
    reader.readAsText(file, "utf-8");
  }

  function openApiKeyModal(){
    els.fApiKey.value = Storage.loadApiKey();
    els.apiKeyBackdrop.classList.add("open");
    setTimeout(function(){ els.fApiKey.focus(); }, 30);
  }

  function closeApiKeyModal(){
    els.apiKeyBackdrop.classList.remove("open");
  }

  els.tabs.addEventListener("click", function(e){
    var btn = e.target.closest(".tab");
    if(!btn) return;
    state.tab = btn.getAttribute("data-tab");
    render();
  });

  els.typeFilter.addEventListener("click", function(e){
    var btn = e.target.closest("button[data-type]");
    if(!btn) return;
    state.typeFilter = btn.getAttribute("data-type");
    render();
  });

  els.typeSwitch.addEventListener("click", function(e){
    var btn = e.target.closest("button[data-kind]");
    if(!btn) return;
    setKind(btn.getAttribute("data-kind"));
  });

  els.search.addEventListener("input", function(){
    state.query = els.search.value;
    render();
    scheduleExternalSearch();
  });

  els.btnAdd.addEventListener("click", function(){
    var target = (state.tab === "friend") ? "friend" : "my";
    openModal(null, target);
  });

  els.btnCancel.addEventListener("click", closeModal);

  els.modalBackdrop.addEventListener("click", function(e){
    if(e.target === els.modalBackdrop) closeModal();
  });

  els.apiKeyBackdrop.addEventListener("click", function(e){
    if(e.target === els.apiKeyBackdrop) closeApiKeyModal();
  });

  document.addEventListener("keydown", function(e){
    if(e.key === "Escape"){
      if(els.modalBackdrop.classList.contains("open")) closeModal();
      if(els.apiKeyBackdrop.classList.contains("open")) closeApiKeyModal();
    }
  });

  els.fReview.addEventListener("input", updateCounter);

  els.fTitle.addEventListener("input", clearFormError);
  els.fYear.addEventListener("input", clearFormError);

  els.fStatus.addEventListener("change", syncRatingField);

  els.movieForm.addEventListener("submit", function(e){
    e.preventDefault();
    clearFormError();
    var movie = readForm();
    if(!movie) return;
    saveMovie(movie);
  });

  els.content.addEventListener("click", function(e){
    var btn = e.target.closest("button[data-action]");
    if(!btn) return;
    var action = btn.getAttribute("data-action");
    var id = btn.getAttribute("data-id");
    if(action === "edit"){
      var movie = findMyMovie(id);
      if(movie) openModal(movie, "my");
    }else if(action === "delete"){
      deleteMovie(id);
    }else if(action === "inc-ep"){
      incrementEpisode(id);
    }else if(action === "edit-friend"){
      var fm = findFriendMovie(id);
      if(fm) openModal(fm, "friend");
    }else if(action === "delete-friend"){
      deleteFriendMovie(id);
    }
  });

  els.extList.addEventListener("click", function(e){
    var btn = e.target.closest("button[data-ext-add]");
    if(!btn) return;
    var idx = parseInt(btn.getAttribute("data-ext-add"), 10);
    if(isNaN(idx) || idx < 0 || idx >= state.externalResults.length) return;
    var r = state.externalResults[idx];
    var target = (state.tab === "friend") ? "friend" : "my";
    if(target === "my" && findDuplicateMovie(r.t, r.y, null)){
      showToast("Этот фильм уже есть в дневнике");
      renderExternalResults();
      return;
    }
    openModal({
      id: null,
      t: r.t || "",
      y: (r.y !== null && r.y !== undefined) ? r.y : null,
      p: r.p || "",
      s: "plan",
      r: null,
      d: "",
      n: ""
    }, target);
    els.fStatus.value = "plan";
    syncRatingField();
  });

  els.btnExport.addEventListener("click", exportJson);

  els.btnImport.addEventListener("click", function(){
    els.fileImport.value = "";
    els.fileImport.click();
  });

  els.fileImport.addEventListener("change", function(){
    if(els.fileImport.files && els.fileImport.files[0]){
      handleImportFile(els.fileImport.files[0]);
    }
  });

  els.btnApiKey.addEventListener("click", openApiKeyModal);

  els.btnApiKeySave.addEventListener("click", function(){
    var key = els.fApiKey.value.trim();
    if(!key){
      showToast("Введите ключ или нажмите «Очистить»");
      els.fApiKey.focus();
      return;
    }
    Storage.saveApiKey(key);
    closeApiKeyModal();
    showToast("API-ключ сохранён");
    scheduleExternalSearch();
  });

  els.btnApiKeyClear.addEventListener("click", function(){
    Storage.saveApiKey("");
    els.fApiKey.value = "";
    closeApiKeyModal();
    showToast("API-ключ очищен");
    scheduleExternalSearch();
  });

  els.btnApiKeyCancel.addEventListener("click", closeApiKeyModal);

  render();
})();
