/* Inside the Agentic UI — interactive tour. SCORM 2004 3rd Edition runtime (vanilla JS). */
(function () {
  "use strict";

  // ---------- SCORM API discovery ----------
  function findAPI(win) {
    var tries = 0;
    while (win && tries < 500) {
      if (win.API_1484_11) return win.API_1484_11;
      if (win.parent === win) break;
      win = win.parent;
      tries++;
    }
    return null;
  }
  var api = null;
  try {
    api = findAPI(window);
    if (!api && window.opener) api = findAPI(window.opener);
  } catch (e) { api = null; }

  var initialized = false;
  function scormInit() {
    if (!api) return;
    try { api.Initialize(""); initialized = true; } catch (e) {}
  }
  function setValue(key, val) {
    if (!api || !initialized) return;
    try { api.SetValue(key, String(val)); } catch (e) {}
  }
  function getValue(key) {
    if (!api || !initialized) return "";
    try { return api.GetValue(key) || ""; } catch (e) { return ""; }
  }
  function commit() { if (api && initialized) { try { api.Commit(""); } catch (e) {} } }
  function terminate() { if (api && initialized) { try { api.Terminate(""); initialized = false; } catch (e) {} } }

  function interactionIndex(id) {
    var count = parseInt(getValue("cmi.interactions._count"), 10);
    if (isNaN(count)) count = 0;
    for (var i = 0; i < count; i++) {
      if (getValue("cmi.interactions." + i + ".id") === id) return i;
    }
    return count;
  }
  function recordInteraction(id, type, learnerResponse, result, description) {
    if (!api || !initialized) return;
    var n = interactionIndex(id);
    var p = "cmi.interactions." + n + ".";
    setValue(p + "id", id);
    setValue(p + "type", type);
    setValue(p + "timestamp", new Date().toISOString().replace(/\.\d+Z$/, ""));
    setValue(p + "learner_response", learnerResponse);
    setValue(p + "result", result);
    setValue(p + "description", String(description).slice(0, 240));
  }

  // ---------- Scored tasks ----------
  // Each task = 1 point. 14 total.
  var TASKS = [
    // Section 0: intro video
    "intro.video",
    // Section 1: home hotspots
    "home.nav", "home.greeting", "home.searchbox", "home.feed", "home.usermenu",
    // Section 2: search
    "search.typed", "search.suggestion",
    // Section 3: SERP hotspots
    "serp.tabs", "serp.result", "serp.filters",
    // Section 4: admin
    "admin.open-console", "admin.manage-models", "admin.enable-model", "admin.permissions-saved"
  ];
  var MAX_SCORE = TASKS.length;
  var PASS_THRESHOLD = 0.8;

  var HOTSPOT_INFO = {
    "home.nav": "<strong>Left navigation</strong> — the collapsible nav holds New chat, Search, Library, Agents, and People, plus your Projects, Meeting notes, and Chat history.",
    "home.greeting": "<strong>Personalized greeting</strong> — Agentic greets each user by name and time of day. The whole home page is personalized to you.",
    "home.searchbox": "<strong>The composer</strong> — one box to create, ask, or search anything across every app your company has connected. You'll type in it in the next section.",
    "home.feed": "<strong>The feed</strong> — Suggested, Recent, Mentions, and Trending content from across your company, surfaced before you even search.",
    "home.usermenu": "<strong>User menu</strong> — your avatar opens settings, Insights, and (for admins) the Admin console. Remember this one — you'll need it later.",
    "serp.tabs": "<strong>App tabs</strong> — filter results to a single datasource like Confluence, Slack, or Google Drive. 'All' blends everything, ranked by relevance to you.",
    "serp.result": "<strong>Result card anatomy</strong> — a 32px datasource icon, the title, a meta line (author · app · container · updated time), and a snippet with your query highlighted.",
    "serp.filters": "<strong>Filter column</strong> — appears on screens ≥800px wide. Facet counts show how many results each app contributed."
  };

  // ---------- State ----------
  var state = {
    section: 0,
    done: {},            // taskId -> true
    adminStep: "entry",  // entry | list | manage
    modelOn: false,
    depts: [],
    saved: false
  };

  function score() {
    var n = 0;
    TASKS.forEach(function (t) { if (state.done[t]) n++; });
    return n;
  }
  function isComplete() { return score() === MAX_SCORE; }

  function saveSuspend() { setValue("cmi.suspend_data", JSON.stringify(state)); }
  function restoreSuspend() {
    var raw = getValue("cmi.suspend_data");
    if (!raw) return;
    try {
      var s = JSON.parse(raw);
      if (s && typeof s === "object") {
        state.section = s.section || 0;
        state.done = s.done || {};
        state.adminStep = s.adminStep || "entry";
        state.modelOn = !!s.modelOn;
        state.depts = s.depts || [];
        state.saved = !!s.saved;
      }
    } catch (e) {}
  }

  function pushScore() {
    var scaled = score() / MAX_SCORE;
    setValue("cmi.score.raw", score());
    setValue("cmi.score.min", 0);
    setValue("cmi.score.max", MAX_SCORE);
    setValue("cmi.score.scaled", scaled.toFixed(4));
    setValue("cmi.progress_measure", scaled.toFixed(4));
    if (isComplete()) {
      setValue("cmi.completion_status", "completed");
      setValue("cmi.success_status", scaled >= PASS_THRESHOLD ? "passed" : "failed");
    } else {
      setValue("cmi.completion_status", "incomplete");
      setValue("cmi.exit", "suspend");
    }
  }

  function updateChrome() {
    var pct = Math.round((score() / MAX_SCORE) * 100);
    document.getElementById("score-pill").textContent = score() + " / " + MAX_SCORE + " pts";
    document.getElementById("progress-fill").style.width = pct + "%";
    document.getElementById("progress-pct").textContent = pct + "%";
  }

  function completeTask(id, type, response, description) {
    if (state.done[id]) return false;
    state.done[id] = true;
    recordInteraction(id, type || "performance", response || "completed", "correct", description || id);
    pushScore();
    updateChrome();
    saveSuspend();
    commit();
    return true;
  }

  // ---------- Navigation ----------
  var panels = Array.prototype.slice.call(document.querySelectorAll(".panel"));
  var stepBtns = Array.prototype.slice.call(document.querySelectorAll("#stepper button"));

  function sectionDone(idx) {
    var prefix = ["intro.", "home.", "search.", "serp.", "admin."][idx];
    if (!prefix) return true;
    return TASKS.filter(function (t) { return t.indexOf(prefix) === 0; })
      .every(function (t) { return state.done[t]; });
  }

  function showSection(idx) {
    idx = Math.max(0, Math.min(panels.length - 1, idx));
    state.section = idx;
    panels.forEach(function (p) { p.hidden = Number(p.dataset.panel) !== idx; });
    stepBtns.forEach(function (b) {
      var s = Number(b.dataset.section);
      b.classList.toggle("active", s === idx);
      b.classList.toggle("done", s < 5 && sectionDone(s));
    });
    hideTooltip();
    if (idx === 5) renderFinishSummary();
    saveSuspend();
    commit();
    window.scrollTo(0, 0);
  }

  stepBtns.forEach(function (b) {
    b.addEventListener("click", function () { showSection(Number(b.dataset.section)); });
  });
  document.querySelectorAll("[data-next]").forEach(function (b) {
    b.addEventListener("click", function () { showSection(state.section + 1); });
  });
  document.querySelectorAll("[data-prev]").forEach(function (b) {
    b.addEventListener("click", function () { showSection(state.section - 1); });
  });

  // ---------- Tooltip ----------
  var tooltip = document.getElementById("tooltip");
  function showTooltip(html, anchor) {
    tooltip.innerHTML = html + '<br /><button class="tt-close">Got it</button>';
    tooltip.hidden = false;
    var r = anchor.getBoundingClientRect();
    var top = r.bottom + 10;
    if (top + 140 > window.innerHeight) top = Math.max(10, r.top - 150);
    var left = Math.min(Math.max(10, r.left), window.innerWidth - 340);
    tooltip.style.top = top + "px";
    tooltip.style.left = left + "px";
    tooltip.querySelector(".tt-close").addEventListener("click", hideTooltip);
  }
  function hideTooltip() { tooltip.hidden = true; }

  // ---------- Section 0: intro video ----------
  var introVideo = document.getElementById("intro-video");
  var videoStatus = document.getElementById("video-status");
  function refreshVideoStatus() {
    if (state.done["intro.video"]) {
      videoStatus.textContent = "✓ Intro video complete — 1 point earned.";
    }
  }
  introVideo.addEventListener("ended", function () {
    completeTask("intro.video", "performance", "watched",
      "Watched the course intro video to completion");
    refreshVideoStatus();
    stepBtns[0].classList.add("done");
  });

  // ---------- Section 1 & 3: hotspot tours ----------
  function wireHotspots(panelIdx, prefix, countElId, nextBtnId) {
    var panel = document.querySelector('.panel[data-panel="' + panelIdx + '"]');
    var spots = Array.prototype.slice.call(panel.querySelectorAll("[data-hotspot]"));
    var countEl = document.getElementById(countElId);
    var nextBtn = document.getElementById(nextBtnId);

    function refresh() {
      var found = 0;
      spots.forEach(function (el) {
        var id = prefix + el.dataset.hotspot;
        var done = !!state.done[id];
        el.classList.toggle("found", done);
        el.classList.toggle("hot", !done);
        if (done) found++;
      });
      countEl.textContent = found + " / " + spots.length + (panelIdx === 1 ? " found" : " explored");
      countEl.classList.toggle("all-done", found === spots.length);
      nextBtn.disabled = found !== spots.length;
    }

    spots.forEach(function (el) {
      function activate(ev) {
        ev.stopPropagation();
        var id = prefix + el.dataset.hotspot;
        showTooltip(HOTSPOT_INFO[id] || id, el);
        completeTask(id, "performance", "clicked", "UI tour hotspot: " + id);
        refresh();
      }
      el.addEventListener("click", activate);
      el.addEventListener("keydown", function (ev) {
        if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); activate(ev); }
      });
    });

    return refresh;
  }
  var refreshHome = wireHotspots(1, "home.", "coach-1-count", "home-next");
  var refreshSerp = wireHotspots(3, "serp.", "coach-3-count", "serp-next");

  // ---------- Section 2: live search ----------
  var queryInput = document.getElementById("query-input");
  var autocomplete = document.getElementById("autocomplete");
  var typingHint = document.getElementById("typing-hint");
  var searchNext = document.getElementById("search-next");

  function refreshSearchSection() {
    var done = (state.done["search.typed"] ? 1 : 0) + (state.done["search.suggestion"] ? 1 : 0);
    var el = document.getElementById("coach-2-count");
    el.textContent = done + " / 2 done";
    el.classList.toggle("all-done", done === 2);
    searchNext.disabled = done !== 2;
  }

  queryInput.addEventListener("input", function () {
    var q = queryInput.value.trim();
    autocomplete.hidden = q.length < 2;
    if (q.length >= 3 && !state.done["search.typed"]) {
      completeTask("search.typed", "fill-in", q, "Typed a query into the Agentic search box");
      typingHint.textContent = "✓ Nice — as you type, Agentic suggests documents, people, filters, and recent queries. Now click a suggestion.";
      refreshSearchSection();
    }
  });

  autocomplete.querySelectorAll(".ac-row").forEach(function (row) {
    row.addEventListener("click", function () {
      completeTask("search.suggestion", "choice", row.dataset.suggest,
        "Selected an autocomplete suggestion (" + row.dataset.suggest + ")");
      autocomplete.hidden = true;
      queryInput.value = "time off policy";
      typingHint.textContent = "✓ Suggestion selected. In the real app this would take you straight to the result — here, continue to see the results page.";
      refreshSearchSection();
    });
  });

  // ---------- Section 4: Admin console ----------
  var adminEntry = document.getElementById("admin-entry");
  var adminAvatar = document.getElementById("admin-avatar");
  var usermenuPopup = document.getElementById("usermenu-popup");
  var openAdminBtn = document.getElementById("open-admin-console");
  var adminModels = document.getElementById("admin-models");
  var adminManage = document.getElementById("admin-manage");
  var anthropicKebab = document.getElementById("anthropic-kebab");
  var anthropicMenu = document.getElementById("anthropic-menu");
  var manageBtn = document.getElementById("manage-models-btn");
  var backBtn = document.getElementById("back-to-models");
  var claudeSwitch = document.getElementById("claude-switch");
  var msToggle = document.getElementById("ms-toggle");
  var msMenu = document.getElementById("ms-menu");
  var saveBtn = document.getElementById("save-models");
  var saveHint = document.getElementById("save-hint");
  var adminNext = document.getElementById("admin-next");
  var adminCoach = document.getElementById("admin-coach-text");

  function refreshAdminSection() {
    var done = ["admin.open-console", "admin.manage-models", "admin.enable-model", "admin.permissions-saved"]
      .filter(function (t) { return state.done[t]; }).length;
    var el = document.getElementById("coach-4-count");
    el.textContent = done + " / 4 done";
    el.classList.toggle("all-done", done === 4);
    adminNext.disabled = done !== 4;

    adminEntry.hidden = state.adminStep !== "entry";
    adminAvatar.classList.toggle("hot-avatar", state.adminStep === "entry");
    adminModels.hidden = state.adminStep !== "list";
    adminManage.hidden = state.adminStep !== "manage";

    // kebab pulses until Manage models is opened
    anthropicKebab.classList.toggle("hot-btn", !state.done["admin.manage-models"]);

    claudeSwitch.setAttribute("aria-checked", state.modelOn ? "true" : "false");
    msToggle.disabled = !state.modelOn;
    msToggle.textContent = (state.depts.length ? state.depts.length + " selected" : "All departments") + " ▾";
    msMenu.querySelectorAll("input").forEach(function (cb) {
      cb.checked = state.depts.indexOf(cb.value) !== -1;
    });

    var ready = state.modelOn && state.depts.indexOf("Engineering") !== -1 && state.depts.indexOf("Support") !== -1;
    saveBtn.disabled = !ready || state.saved;
    if (state.saved) {
      saveHint.textContent = "✓ Saved. Claude 4.5 Sonnet is now enabled for Engineering and Support only.";
      saveBtn.textContent = "Saved";
    } else if (ready) {
      saveHint.textContent = "Permissions look right — hit Save to apply.";
    } else if (state.modelOn) {
      saveHint.textContent = "Now open the Departments dropdown and select Engineering and Support.";
    }

    // reflect saved state back on the models list
    if (state.saved) {
      document.getElementById("anthropic-empty").hidden = true;
      document.getElementById("anthropic-row").hidden = false;
      adminCoach.innerHTML = "<strong>Mission accomplished.</strong> Back on the Models page, Anthropic now shows Claude 4.5 Sonnet enabled and restricted to 2 departments.";
    }
  }

  adminAvatar.addEventListener("click", function (ev) {
    ev.stopPropagation();
    usermenuPopup.hidden = !usermenuPopup.hidden;
  });
  document.addEventListener("click", function () { usermenuPopup.hidden = true; });

  openAdminBtn.addEventListener("click", function (ev) {
    ev.stopPropagation();
    usermenuPopup.hidden = true;
    state.adminStep = "list";
    completeTask("admin.open-console", "performance", "opened",
      "Opened the Admin console from the user menu");
    refreshAdminSection();
  });

  anthropicKebab.addEventListener("click", function (ev) {
    ev.stopPropagation();
    anthropicMenu.hidden = !anthropicMenu.hidden;
  });
  document.addEventListener("click", function () { anthropicMenu.hidden = true; });

  manageBtn.addEventListener("click", function (ev) {
    ev.stopPropagation();
    anthropicMenu.hidden = true;
    state.adminStep = "manage";
    completeTask("admin.manage-models", "performance", "opened",
      "Opened Manage models for the Anthropic creator in the Admin console");
    refreshAdminSection();
  });

  backBtn.addEventListener("click", function () {
    state.adminStep = "list";
    saveSuspend(); commit();
    refreshAdminSection();
  });

  claudeSwitch.addEventListener("click", function () {
    state.modelOn = !state.modelOn;
    if (state.modelOn) {
      completeTask("admin.enable-model", "true-false", "true",
        "Enabled the Claude 4.5 Sonnet model via the Status switch");
    }
    if (!state.modelOn) { state.depts = []; state.saved = false; }
    saveSuspend(); commit();
    refreshAdminSection();
  });

  msToggle.addEventListener("click", function (ev) {
    ev.stopPropagation();
    msMenu.hidden = !msMenu.hidden;
  });
  msMenu.addEventListener("click", function (ev) { ev.stopPropagation(); });
  document.addEventListener("click", function () { msMenu.hidden = true; });

  msMenu.querySelectorAll("input").forEach(function (cb) {
    cb.addEventListener("change", function () {
      var i = state.depts.indexOf(cb.value);
      if (cb.checked && i === -1) state.depts.push(cb.value);
      if (!cb.checked && i !== -1) state.depts.splice(i, 1);
      state.saved = false;
      saveSuspend(); commit();
      refreshAdminSection();
    });
  });

  saveBtn.addEventListener("click", function () {
    state.saved = true;
    msMenu.hidden = true;
    completeTask("admin.permissions-saved", "performance", state.depts.join(","),
      "Saved model permissions: Claude 4.5 Sonnet restricted to " + state.depts.join(" + "));
    refreshAdminSection();
  });

  // ---------- Finish ----------
  function renderFinishSummary() {
    var el = document.getElementById("finish-summary");
    var rows = [
      ["Intro video", "intro.", 1],
      ["Home & Navigation", "home.", 5],
      ["Search", "search.", 2],
      ["Results Page", "serp.", 3],
      ["Admin: Model permissions", "admin.", 4]
    ];
    var html = rows.map(function (r) {
      var got = TASKS.filter(function (t) { return t.indexOf(r[1]) === 0 && state.done[t]; }).length;
      var ok = got === r[2];
      return "<p><span class=\"" + (ok ? "ok" : "bad") + "\">" + (ok ? "✓" : "✗") + "</span> " +
        r[0] + ": " + got + "/" + r[2] + " pts</p>";
    }).join("");
    var pct = Math.round((score() / MAX_SCORE) * 100);
    html += "<p><strong>Total: " + score() + "/" + MAX_SCORE + " (" + pct + "%) — " +
      (score() / MAX_SCORE >= PASS_THRESHOLD ? "Passed" : "Below " + Math.round(PASS_THRESHOLD * 100) + "%: revisit the sections above") + "</strong></p>";
    el.innerHTML = html;
  }

  document.getElementById("finish-btn").addEventListener("click", function () {
    pushScore();
    if (isComplete()) {
      setValue("cmi.exit", "normal");
    } else {
      setValue("cmi.exit", "suspend");
    }
    saveSuspend();
    commit();
    terminate();
    document.getElementById("finish-note").hidden = false;
  });

  // ---------- Boot ----------
  scormInit();
  restoreSuspend();
  if (!isComplete()) setValue("cmi.exit", "suspend");
  updateChrome();
  refreshHome();
  refreshSerp();
  refreshSearchSection();
  refreshAdminSection();
  refreshVideoStatus();
  if (state.done["search.suggestion"]) queryInput.value = "time off policy";
  showSection(state.section);

  window.addEventListener("beforeunload", function () {
    if (!initialized) return;
    if (!isComplete()) setValue("cmi.exit", "suspend");
    saveSuspend();
    commit();
    terminate();
  });
})();
