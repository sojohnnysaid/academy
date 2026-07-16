/* Agentic Skills GA — end-to-end journey + quiz. SCORM 2004 3rd Edition runtime (vanilla JS). */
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

  // ---------- Scored tasks (17) ----------
  var TASKS = [
    "lib.nav", "lib.card", "lib.add-menu",
    "gh.copy-url", "gh.preview", "gh.import", "gh.enable",
    "chat.slash", "chat.pick", "chat.send",
    "gov.nav", "gov.third-party", "gov.auto-enable",
    "quiz.q1", "quiz.q2", "quiz.q3", "quiz.q4"
  ];
  var MAX_SCORE = TASKS.length;
  var PASS_THRESHOLD = 0.8;
  var GH_URL = "https://github.com/acme-oss/sales-skills/tree/main/skills/account-brief";

  // ---------- State ----------
  var state = {
    section: 0,
    done: {},
    libView: "home",       // home | skills
    urlCopied: false,
    imported: false,
    enabled: false,
    chatPicked: false,
    chatSent: false,
    govPage: false,
    govTab: "setup",
    tpsEnabled: false,
    quiz: {}               // qid -> {picked, correct}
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
        Object.keys(state).forEach(function (k) {
          if (s[k] !== undefined) state[k] = s[k];
        });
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
    if (isComplete() || allQuizAnswered()) {
      var doneAll = Object.keys(state.done).length >= 13 && allQuizAnswered();
      setValue("cmi.completion_status", doneAll ? "completed" : "incomplete");
      setValue("cmi.success_status", scaled >= PASS_THRESHOLD ? "passed" : "failed");
    } else {
      setValue("cmi.completion_status", "incomplete");
      setValue("cmi.exit", "suspend");
    }
  }

  function allQuizAnswered() {
    return ["q1", "q2", "q3", "q4"].every(function (q) { return state.quiz[q]; });
  }

  function updateChrome() {
    var pct = Math.round((score() / MAX_SCORE) * 100);
    document.getElementById("score-pill").textContent = score() + " / " + MAX_SCORE + " pts";
    document.getElementById("progress-fill").style.width = pct + "%";
    document.getElementById("progress-pct").textContent = pct + "%";
  }

  function completeTask(id, type, response, description, result) {
    if (state.done[id] && result !== "incorrect") return false;
    if (state.done[id] === undefined || result === undefined) state.done[id] = result !== "incorrect";
    if (result === "incorrect") state.done[id] = false;
    recordInteraction(id, type || "performance", response || "completed",
      result || "correct", description || id);
    pushScore();
    updateChrome();
    saveSuspend();
    commit();
    return true;
  }

  // ---------- Navigation ----------
  var panels = Array.prototype.slice.call(document.querySelectorAll(".panel"));
  var stepBtns = Array.prototype.slice.call(document.querySelectorAll("#stepper button"));
  var SECTION_PREFIX = [null, "lib.", "gh.", "chat.", "gov.", "quiz."];

  function sectionDone(idx) {
    var prefix = SECTION_PREFIX[idx];
    if (!prefix) return idx === 0;
    if (prefix === "quiz.") return allQuizAnswered();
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
      b.classList.toggle("done", s > 0 && s < 6 && sectionDone(s));
    });
    if (idx === 2) refreshS2();
    if (idx === 3) refreshS3();
    if (idx === 4) refreshS4();
    if (idx === 5) refreshQuiz();
    if (idx === 6) renderFinishSummary();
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

  function countPill(elId, done, total, nextBtnId) {
    var el = document.getElementById(elId);
    el.textContent = done + " / " + total + " done";
    el.classList.toggle("all-done", done === total);
    document.getElementById(nextBtnId).disabled = done !== total;
  }

  // ================= Section 1: skill library =================
  var navSkills = document.getElementById("nav-skills");
  var settingsHome = document.getElementById("settings-home");
  var skillsLibrary = document.getElementById("skills-library");
  var urlbar1 = document.getElementById("urlbar-1");
  var existingSkill = document.getElementById("existing-skill");
  var addSkillBtn = document.getElementById("add-skill-btn");
  var addMenu = document.getElementById("add-menu");
  var tooltip = document.getElementById("tooltip");

  function refreshS1() {
    var done = ["lib.nav", "lib.card", "lib.add-menu"].filter(function (t) { return state.done[t]; }).length;
    countPill("coach-1-count", done, 3, "s1-next");
    settingsHome.hidden = state.libView !== "home";
    skillsLibrary.hidden = state.libView !== "skills";
    navSkills.classList.toggle("active", state.libView === "skills");
    navSkills.classList.toggle("hot-nav", state.libView === "home");
    document.getElementById("tab-preferences").classList.toggle("active", state.libView === "home");
    existingSkill.classList.toggle("hot-card", state.libView === "skills" && !state.done["lib.card"]);
    addSkillBtn.classList.toggle("hot-btn2", state.libView === "skills" && state.done["lib.card"] && !state.done["lib.add-menu"]);
    urlbar1.textContent = state.libView === "skills" ? "app.agentic.com/settings/skills" : "app.agentic.com/settings";
  }

  navSkills.addEventListener("click", function () {
    state.libView = "skills";
    completeTask("lib.nav", "performance", "opened",
      "Opened Settings → Skills (/settings/skills)");
    refreshS1();
  });

  existingSkill.addEventListener("click", function (ev) {
    ev.stopPropagation();
    tooltip.innerHTML = "<strong>Skill card</strong> — name, description, a per-user enable switch, and provenance. Skills imported from GitHub carry a GitHub badge and are checked daily for upstream changes.<br /><button class=\"tt-close\">Got it</button>";
    tooltip.hidden = false;
    var r = existingSkill.getBoundingClientRect();
    tooltip.style.top = (r.bottom + 10) + "px";
    tooltip.style.left = Math.max(10, r.left) + "px";
    tooltip.querySelector(".tt-close").addEventListener("click", function () { tooltip.hidden = true; });
    completeTask("lib.card", "performance", "inspected",
      "Inspected a skill card in the Settings → Skills library");
    refreshS1();
  });

  addSkillBtn.addEventListener("click", function (ev) {
    ev.stopPropagation();
    addMenu.hidden = !addMenu.hidden;
    completeTask("lib.add-menu", "performance", "opened",
      "Opened the Add menu: Upload a skill / Import from GitHub / Create with Assistant");
    refreshS1();
  });
  document.addEventListener("click", function () { addMenu.hidden = true; });
  document.getElementById("menu-github").addEventListener("click", function () {
    addMenu.hidden = true;
    showSection(2);
  });

  // ================= Section 2: GitHub import =================
  var copyGhUrl = document.getElementById("copy-gh-url");
  var openImport = document.getElementById("open-import");
  var importModal = document.getElementById("import-modal");
  var stepUrl = document.getElementById("import-step-url");
  var stepPreview = document.getElementById("import-step-preview");
  var ghUrlInput = document.getElementById("gh-url");
  var previewBtn = document.getElementById("preview-btn");
  var importBtn = document.getElementById("import-btn");
  var importedCard = document.getElementById("imported-card");
  var enableSkill2 = document.getElementById("enable-skill-2");
  var importToast = document.getElementById("import-toast");

  function refreshS2() {
    var done = ["gh.copy-url", "gh.preview", "gh.import", "gh.enable"].filter(function (t) { return state.done[t]; }).length;
    countPill("coach-2-count", done, 4, "s2-next");
    openImport.disabled = !state.urlCopied;
    copyGhUrl.classList.toggle("hot-btn2", !state.urlCopied);
    openImport.classList.toggle("hot-btn2", state.urlCopied && !state.imported);
    importedCard.hidden = !state.imported;
    enableSkill2.setAttribute("aria-checked", state.enabled ? "true" : "false");
    enableSkill2.classList.toggle("on", state.enabled);
    enableSkill2.classList.toggle("hot-btn2", state.imported && !state.enabled);
    if (state.urlCopied) {
      document.getElementById("gh-copy-hint").textContent = "✓ Copied. Now import it in Agentic below.";
      document.getElementById("import-hint").textContent = "Open the Add menu and import the skill.";
    }
    if (state.imported) document.getElementById("import-hint").textContent = "Imported — now flip the enable switch so you can use it in chat.";
    if (state.enabled) document.getElementById("import-hint").textContent = "✓ account-brief is enabled for you. Off to chat.";
  }

  copyGhUrl.addEventListener("click", function () {
    state.urlCopied = true;
    try { navigator.clipboard && navigator.clipboard.writeText(GH_URL); } catch (e) {}
    completeTask("gh.copy-url", "fill-in", GH_URL,
      "Copied the open-source skill URL from the GitHub repo");
    refreshS2();
  });

  openImport.addEventListener("click", function () {
    importModal.hidden = false;
    stepUrl.hidden = false;
    stepPreview.hidden = true;
    ghUrlInput.value = "";
    previewBtn.disabled = true;
  });
  document.getElementById("import-cancel").addEventListener("click", function () { importModal.hidden = true; });

  ghUrlInput.addEventListener("input", function () {
    previewBtn.disabled = ghUrlInput.value.trim().indexOf("github.com/acme-oss/sales-skills") === -1;
  });
  // convenience: paste on focus if user copied
  ghUrlInput.addEventListener("focus", function () {
    if (state.urlCopied && !ghUrlInput.value) {
      ghUrlInput.value = GH_URL;
      previewBtn.disabled = false;
    }
  });

  previewBtn.addEventListener("click", function () {
    stepUrl.hidden = true;
    stepPreview.hidden = false;
    completeTask("gh.preview", "performance", "previewed",
      "Previewed the SKILL.md (YAML frontmatter: name + description) before importing");
  });
  document.getElementById("preview-back").addEventListener("click", function () {
    stepUrl.hidden = false;
    stepPreview.hidden = true;
  });

  importBtn.addEventListener("click", function () {
    importModal.hidden = true;
    state.imported = true;
    importToast.hidden = false;
    setTimeout(function () { importToast.hidden = true; }, 2600);
    completeTask("gh.import", "performance", "imported",
      "Imported the account-brief skill from GitHub (checked daily for upstream changes)");
    refreshS2();
  });

  enableSkill2.addEventListener("click", function () {
    state.enabled = !state.enabled;
    if (state.enabled) {
      completeTask("gh.enable", "true-false", "true",
        "Enabled the imported account-brief skill on its card");
    }
    refreshS2();
  });

  // ================= Section 3: chat invocation =================
  var chatInput = document.getElementById("chat-input");
  var skillDropdown = document.getElementById("skill-dropdown");
  var pickAccountBrief = document.getElementById("pick-account-brief");
  var pillbox = document.getElementById("pillbox");
  var sendChat = document.getElementById("send-chat");
  var chatThread = document.getElementById("chat-thread");
  var assistantText = document.getElementById("assistant-text");
  var chatHint = document.getElementById("chat-hint");

  var ASSISTANT_REPLY = "Globex renewal brief (account-brief)\n\n• Snapshot: $240k ARR, renewal Aug 30, health yellow — support tickets up 40% QoQ\n• Open opps: Expansion to APAC team ($60k) stalled at security review\n• Last 3 calls: pricing pushback (Jun 30), SSO issue escalated (Jul 7), champion Maya promoted to Director (Jul 12)\n• Talking points: lead with SSO fix shipped in 4.2; congratulate Maya; propose multi-year with APAC bundled\n\nSources: Salesforce · Gong · Gmail";

  function refreshS3() {
    var done = ["chat.slash", "chat.pick", "chat.send"].filter(function (t) { return state.done[t]; }).length;
    countPill("coach-3-count", done, 3, "s3-next");
    sendChat.disabled = !state.chatPicked || state.chatSent;
    if (state.chatPicked) {
      pillbox.innerHTML = '<span class="skill-pill-inline"><img class="skill-glyph" src="assets/skill.svg" alt="" /> account-brief</span>';
      chatInput.placeholder = "prep the Globex renewal";
    }
    if (state.chatSent) {
      chatThread.hidden = false;
      assistantText.textContent = ASSISTANT_REPLY;
      chatHint.textContent = "✓ The Assistant followed the imported playbook — same skill, now with your company's live data behind it.";
    }
  }

  chatInput.addEventListener("input", function () {
    var v = chatInput.value;
    if (v.charAt(0) === "/") {
      skillDropdown.hidden = false;
      completeTask("chat.slash", "performance", "/",
        "Typed / in the composer to open the skill menu");
      refreshS3();
    } else {
      skillDropdown.hidden = true;
    }
  });

  pickAccountBrief.addEventListener("click", function () {
    skillDropdown.hidden = true;
    state.chatPicked = true;
    chatInput.value = "prep the Globex renewal";
    completeTask("chat.pick", "choice", "account-brief",
      "Selected the account-brief skill from the slash menu (inserted as a skill pill)");
    refreshS3();
  });

  sendChat.addEventListener("click", function () {
    if (!state.chatPicked || state.chatSent) return;
    state.chatSent = true;
    chatThread.hidden = false;
    assistantText.textContent = "";
    var i = 0;
    var t = setInterval(function () {
      i += 9;
      assistantText.textContent = ASSISTANT_REPLY.slice(0, i);
      if (i >= ASSISTANT_REPLY.length) clearInterval(t);
    }, 24);
    completeTask("chat.send", "performance", "sent",
      "Ran the account-brief skill in chat; Assistant applied the skill instructions");
    refreshS3();
  });

  // ================= Section 4: governance =================
  var navAdminSkills = document.getElementById("nav-admin-skills");
  var adminPlaceholder = document.getElementById("admin-skills-placeholder");
  var adminSkillsPage = document.getElementById("admin-skills-page");
  var urlbar4 = document.getElementById("urlbar-4");
  var manageTab = document.getElementById("manage-tab");
  var setupTab = document.getElementById("setup-tab");
  var atabSetup = document.getElementById("atab-setup");
  var atabManage = document.getElementById("atab-manage");
  var tpsEnabled = document.getElementById("tps-enabled");
  var tpsDisabled = document.getElementById("tps-disabled");
  var saveSetup = document.getElementById("save-setup");
  var autoEnableSwitch = document.getElementById("auto-enable-switch");

  function refreshS4() {
    var done = ["gov.nav", "gov.third-party", "gov.auto-enable"].filter(function (t) { return state.done[t]; }).length;
    countPill("coach-4-count", done, 3, "s4-next");
    adminPlaceholder.hidden = state.govPage;
    adminSkillsPage.hidden = !state.govPage;
    navAdminSkills.classList.toggle("active", state.govPage);
    navAdminSkills.classList.toggle("hot-nav", !state.govPage);
    urlbar4.textContent = state.govPage ? "app.agentic.com/admin/skills" : "app.agentic.com/admin";

    atabSetup.hidden = state.govTab !== "setup";
    atabManage.hidden = state.govTab !== "manage";
    setupTab.classList.toggle("active", state.govTab === "setup");
    manageTab.classList.toggle("active", state.govTab === "manage");
    manageTab.classList.toggle("hot-tab", state.done["gov.third-party"] && !state.done["gov.auto-enable"] && state.govTab === "setup");

    tpsEnabled.checked = state.tpsEnabled;
    tpsDisabled.checked = !state.tpsEnabled;
    saveSetup.disabled = !state.tpsEnabled || !!state.done["gov.third-party"];
    if (state.done["gov.third-party"]) document.getElementById("setup-hint").textContent = "✓ Saved — teammates can now import third-party skills from GitHub.";

    autoEnableSwitch.setAttribute("aria-checked", state.done["gov.auto-enable"] ? "true" : "false");
    autoEnableSwitch.classList.toggle("on", !!state.done["gov.auto-enable"]);
    if (state.done["gov.auto-enable"]) document.getElementById("manage-hint").textContent = "✓ Auto-enable on — the Assistant will trigger account-brief for every seller when it's relevant.";
  }

  navAdminSkills.addEventListener("click", function () {
    state.govPage = true;
    completeTask("gov.nav", "performance", "opened",
      "Opened Admin console → Skills (/admin/skills)");
    refreshS4();
  });

  tpsEnabled.addEventListener("change", function () { state.tpsEnabled = true; refreshS4(); });
  tpsDisabled.addEventListener("change", function () { state.tpsEnabled = false; refreshS4(); });

  saveSetup.addEventListener("click", function () {
    completeTask("gov.third-party", "true-false", "enabled",
      "Enabled Third-party skills: teammates can import skills authored outside the org from GitHub");
    refreshS4();
  });

  manageTab.addEventListener("click", function () { state.govTab = "manage"; refreshS4(); saveSuspend(); commit(); });
  setupTab.addEventListener("click", function () { state.govTab = "setup"; refreshS4(); });

  autoEnableSwitch.addEventListener("click", function () {
    completeTask("gov.auto-enable", "true-false", "true",
      "Turned on Auto-enable so the Assistant automatically triggers account-brief when relevant");
    refreshS4();
  });

  // ================= Section 5: quiz =================
  function refreshQuiz() {
    var answered = Object.keys(state.quiz).length;
    var el = document.getElementById("coach-5-count");
    el.textContent = answered + " / 4 done";
    el.classList.toggle("all-done", answered === 4);
    document.getElementById("s5-next").disabled = answered !== 4;

    document.querySelectorAll(".quiz-q").forEach(function (q) {
      var qid = q.dataset.q;
      var rec = state.quiz[qid];
      var fb = q.querySelector(".quiz-feedback");
      if (!rec) return;
      q.querySelectorAll(".quiz-opt").forEach(function (o) {
        o.disabled = true;
        o.classList.toggle("right", o.dataset.opt === q.dataset.answer);
        o.classList.toggle("wrong", o.dataset.opt === rec.picked && !rec.correct);
      });
      fb.hidden = false;
      fb.textContent = rec.correct ? "✓ Correct — 1 point." : "✗ Not quite — the highlighted answer is correct. No point this time.";
      fb.className = "quiz-feedback " + (rec.correct ? "ok" : "bad");
    });
  }

  document.querySelectorAll(".quiz-q").forEach(function (q) {
    var qid = q.dataset.q;
    q.querySelectorAll(".quiz-opt").forEach(function (opt) {
      opt.addEventListener("click", function () {
        if (state.quiz[qid]) return;
        var correct = opt.dataset.opt === q.dataset.answer;
        state.quiz[qid] = { picked: opt.dataset.opt, correct: correct };
        if (correct) state.done["quiz." + qid] = true;
        recordInteraction("quiz." + qid, "choice", opt.dataset.opt,
          correct ? "correct" : "incorrect",
          "Quiz: " + q.querySelector("p").textContent.slice(0, 120));
        pushScore();
        updateChrome();
        saveSuspend();
        commit();
        refreshQuiz();
        stepBtns[5].classList.toggle("done", allQuizAnswered());
      });
    });
  });

  // ---------- Finish ----------
  function renderFinishSummary() {
    var el = document.getElementById("finish-summary");
    var rows = [
      ["Skill Library", "lib.", 3],
      ["Import from GitHub", "gh.", 4],
      ["Use It in Chat", "chat.", 3],
      ["Govern It", "gov.", 3],
      ["Quiz", "quiz.", 4]
    ];
    var html = rows.map(function (r) {
      var got = TASKS.filter(function (t) { return t.indexOf(r[1]) === 0 && state.done[t]; }).length;
      var ok = got === r[2];
      return "<p><span class=\"" + (ok ? "ok" : "bad") + "\">" + (ok ? "✓" : "✗") + "</span> " +
        r[0] + ": " + got + "/" + r[2] + " pts</p>";
    }).join("");
    var pct = Math.round((score() / MAX_SCORE) * 100);
    html += "<p><strong>Total: " + score() + "/" + MAX_SCORE + " (" + pct + "%) — " +
      (score() / MAX_SCORE >= PASS_THRESHOLD ? "Passed" : "Below " + Math.round(PASS_THRESHOLD * 100) + "%") + "</strong></p>";
    el.innerHTML = html;
  }

  document.getElementById("finish-btn").addEventListener("click", function () {
    var scaled = score() / MAX_SCORE;
    setValue("cmi.score.raw", score());
    setValue("cmi.score.min", 0);
    setValue("cmi.score.max", MAX_SCORE);
    setValue("cmi.score.scaled", scaled.toFixed(4));
    setValue("cmi.progress_measure", "1.0000");
    setValue("cmi.completion_status", allQuizAnswered() ? "completed" : "incomplete");
    setValue("cmi.success_status", scaled >= PASS_THRESHOLD ? "passed" : "failed");
    setValue("cmi.exit", "normal");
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
  refreshS1();
  refreshS2();
  refreshS3();
  refreshS4();
  refreshQuiz();
  showSection(state.section);

  window.addEventListener("beforeunload", function () {
    if (!initialized) return;
    saveSuspend();
    commit();
    terminate();
  });
})();
