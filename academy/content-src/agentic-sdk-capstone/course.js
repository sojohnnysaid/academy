/* Extensibility & the Agentic SDK — developer capstone. SCORM 2004 3rd Edition runtime (vanilla JS). */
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

  // ---------- Scored tasks (13) ----------
  var TASKS = [
    // 1: find the agent
    "agent.nav", "agent.open", "agent.copy-id",
    // 2: client API token
    "token.open-console", "token.api-tokens", "token.client-tab", "token.created", "token.copied",
    // 3: SDK wiring
    "code.token", "code.agent-id", "code.run",
    // 4: company app
    "app.invoke", "app.insert"
  ];
  var MAX_SCORE = TASKS.length;
  var PASS_THRESHOLD = 0.8;
  var AGENT_ID = "mho4lwzylcozgoc2";

  // ---------- State ----------
  var state = {
    section: 0,
    done: {},
    agentView: "home",      // home | library | detail
    tokenStep: "entry",     // entry | admin
    tokenTab: "indexing",   // indexing | client
    tokenDesc: "",
    tokenExpiry: "",
    replyInserted: false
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
        state.agentView = s.agentView || "home";
        state.tokenStep = s.tokenStep || "entry";
        state.tokenTab = s.tokenTab || "indexing";
        state.tokenDesc = s.tokenDesc || "";
        state.tokenExpiry = s.tokenExpiry || "";
        state.replyInserted = !!s.replyInserted;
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
  var SECTION_PREFIX = [null, "agent.", "token.", "code.", "app."];

  function sectionDone(idx) {
    var prefix = SECTION_PREFIX[idx];
    if (!prefix) return idx === 0;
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
      b.classList.toggle("done", s > 0 && s < 5 && sectionDone(s));
    });
    if (idx === 3) refreshS3();
    if (idx === 4) refreshS4();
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

  function countPill(elId, done, total, nextBtnId) {
    var el = document.getElementById(elId);
    el.textContent = done + " / " + total + " done";
    el.classList.toggle("all-done", done === total);
    document.getElementById(nextBtnId).disabled = done !== total;
  }

  // ================= Section 1: find the agent =================
  var navAgents = document.getElementById("nav-agents");
  var agentsHome = document.getElementById("agents-home");
  var agentsLibrary = document.getElementById("agents-library");
  var agentDetail = document.getElementById("agent-detail");
  var urlbar1 = document.getElementById("urlbar-1");
  var agentCard = document.getElementById("agent-support-copilot");
  var copyAgentIdBtn = document.getElementById("copy-agent-id");

  function refreshS1() {
    var done = ["agent.nav", "agent.open", "agent.copy-id"].filter(function (t) { return state.done[t]; }).length;
    countPill("coach-1-count", done, 3, "s1-next");

    agentsHome.hidden = state.agentView !== "home";
    agentsLibrary.hidden = state.agentView !== "library";
    agentDetail.hidden = state.agentView !== "detail";
    navAgents.classList.toggle("active", state.agentView !== "home");
    navAgents.classList.toggle("hot-nav", state.agentView === "home" && !state.done["agent.nav"]);
    agentCard.classList.toggle("hot-card", state.agentView === "library" && !state.done["agent.open"]);
    copyAgentIdBtn.classList.toggle("hot-btn2", state.agentView === "detail" && !state.done["agent.copy-id"]);

    urlbar1.textContent =
      state.agentView === "home" ? "app.agentic.com/" :
      state.agentView === "library" ? "app.agentic.com/chat/agents" :
      "app.agentic.com/chat/agents/" + AGENT_ID;
    urlbar1.classList.toggle("url-hot", state.agentView === "detail" && !state.done["agent.copy-id"]);

    if (state.done["agent.copy-id"]) {
      document.getElementById("agent-copy-hint").textContent = "✓ Agent ID copied. On to credentials.";
      copyAgentIdBtn.textContent = "Copied ✓";
    }
  }

  navAgents.addEventListener("click", function () {
    state.agentView = state.agentView === "home" ? "library" : state.agentView;
    completeTask("agent.nav", "performance", "opened",
      "Opened the Agents library from the left nav (/chat/agents)");
    refreshS1();
  });

  agentCard.addEventListener("click", function () {
    if (state.agentView !== "library") return;
    state.agentView = "detail";
    completeTask("agent.open", "performance", "opened",
      "Opened the Support Copilot agent (/chat/agents/" + AGENT_ID + ")");
    refreshS1();
  });

  copyAgentIdBtn.addEventListener("click", function () {
    try { navigator.clipboard && navigator.clipboard.writeText(AGENT_ID); } catch (e) {}
    completeTask("agent.copy-id", "fill-in", AGENT_ID,
      "Copied the agent ID from the /chat/agents/{agentId} URL");
    refreshS1();
  });

  // ================= Section 2: client API token =================
  var tokenEntry = document.getElementById("token-entry");
  var tokenAdmin = document.getElementById("token-admin");
  var urlbar2 = document.getElementById("urlbar-2");
  var adminAvatar = document.getElementById("admin-avatar");
  var usermenuPopup = document.getElementById("usermenu-popup");
  var openAdminBtn = document.getElementById("open-admin-console");
  var navApiTokens = document.getElementById("nav-api-tokens");
  var adminPlaceholder = document.getElementById("admin-placeholder");
  var apiAccessPage = document.getElementById("api-access-page");
  var clientTab = document.getElementById("client-tab");
  var tabIndexing = document.getElementById("tab-indexing");
  var tabClient = document.getElementById("tab-client");
  var addTokenBtn = document.getElementById("add-token-btn");
  var tokenModal = document.getElementById("token-modal");
  var modalCreate = document.getElementById("modal-create");
  var modalSuccess = document.getElementById("modal-success");
  var tokDesc = document.getElementById("tok-desc");
  var tokExpiry = document.getElementById("tok-expiry");
  var modalSave = document.getElementById("modal-save");
  var modalHint = document.getElementById("modal-hint");
  var copyTokenBtn = document.getElementById("copy-token");
  var modalClose = document.getElementById("modal-close");
  var scopeSelected = {};

  function refreshS2() {
    var ids = ["token.open-console", "token.api-tokens", "token.client-tab", "token.created", "token.copied"];
    var done = ids.filter(function (t) { return state.done[t]; }).length;
    countPill("coach-2-count", done, 5, "s2-next");

    tokenEntry.hidden = state.tokenStep !== "entry";
    tokenAdmin.hidden = state.tokenStep !== "admin";
    adminAvatar.classList.toggle("hot-avatar", state.tokenStep === "entry");

    var onApiPage = !!state.done["token.api-tokens"];
    adminPlaceholder.hidden = onApiPage;
    apiAccessPage.hidden = !onApiPage;
    navApiTokens.classList.toggle("active", onApiPage);
    navApiTokens.classList.toggle("hot-nav", state.tokenStep === "admin" && !onApiPage);

    var onClient = state.tokenTab === "client";
    tabIndexing.hidden = onClient;
    tabClient.hidden = !onClient;
    document.querySelectorAll(".token-tab").forEach(function (t) {
      t.classList.toggle("active", t.dataset.tab === state.tokenTab);
    });
    clientTab.classList.toggle("hot-tab", onApiPage && !state.done["token.client-tab"]);
    addTokenBtn.classList.toggle("hot-btn2", onClient && !state.done["token.created"]);

    urlbar2.textContent =
      state.tokenStep === "entry" ? "app.agentic.com/" :
      !onApiPage ? "app.agentic.com/admin" :
      onClient ? "app.agentic.com/admin/tokenManagement?tab=client" :
      "app.agentic.com/admin/tokenManagement";

    if (state.done["token.created"]) {
      document.getElementById("new-token-row").hidden = false;
      document.getElementById("new-token-desc").textContent = state.tokenDesc || "AcmeDesk agent integration";
      document.getElementById("new-token-expiry").textContent = state.tokenExpiry || "—";
    }
    if (state.done["token.copied"]) {
      copyTokenBtn.textContent = "Copied ✓";
      modalClose.disabled = false;
      document.getElementById("token-copy-hint").textContent = "✓ Stored safely (in this course, we'll hold it for you).";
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
    state.tokenStep = "admin";
    completeTask("token.open-console", "performance", "opened",
      "Opened the Admin console from the user menu");
    refreshS2();
  });

  navApiTokens.addEventListener("click", function () {
    completeTask("token.api-tokens", "performance", "opened",
      "Navigated to Admin console → Platform → API tokens (/admin/tokenManagement)");
    refreshS2();
  });

  clientTab.addEventListener("click", function () {
    if (apiAccessPage.hidden) return;
    state.tokenTab = "client";
    completeTask("token.client-tab", "performance", "client",
      "Switched to the Client API tokens tab (?tab=client)");
    refreshS2();
  });

  addTokenBtn.addEventListener("click", function () {
    tokenModal.hidden = false;
    modalCreate.hidden = false;
    modalSuccess.hidden = true;
    validateModal();
  });
  document.getElementById("modal-cancel").addEventListener("click", function () {
    tokenModal.hidden = true;
  });

  document.querySelectorAll(".scope-pill").forEach(function (pill) {
    pill.addEventListener("click", function () {
      var s = pill.dataset.scope;
      scopeSelected[s] = !scopeSelected[s];
      pill.classList.toggle("selected", !!scopeSelected[s]);
      validateModal();
    });
  });
  tokDesc.addEventListener("input", validateModal);
  tokExpiry.addEventListener("input", validateModal);

  function validateModal() {
    var descOk = tokDesc.value.trim().length >= 3;
    var agentsOk = !!scopeSelected.AGENTS;
    var expiryOk = /^\d{2}\/\d{2}\/\d{4}$/.test(tokExpiry.value.trim());
    modalSave.disabled = !(descOk && agentsOk && expiryOk);
    if (!agentsOk) modalHint.innerHTML = "AcmeDesk only calls agents — select the <strong>Agents</strong> scope, describe the token, and set an expiry.";
    else if (!descOk) modalHint.textContent = "Add a description your future self will recognize, e.g. \"AcmeDesk agent integration\".";
    else if (!expiryOk) modalHint.textContent = "Set an expiry in MM/DD/YYYY format — tokens should never live forever.";
    else modalHint.textContent = "Looks good. Save it — you'll see the token exactly once.";
  }

  modalSave.addEventListener("click", function () {
    state.tokenDesc = tokDesc.value.trim();
    state.tokenExpiry = tokExpiry.value.trim();
    modalCreate.hidden = true;
    modalSuccess.hidden = false;
    var scopes = Object.keys(scopeSelected).filter(function (s) { return scopeSelected[s]; });
    completeTask("token.created", "fill-in",
      "desc=" + state.tokenDesc + "; scopes=" + scopes.join("+") + "; expires=" + state.tokenExpiry,
      "Created a Client API token with the AGENTS scope");
    refreshS2();
  });

  copyTokenBtn.addEventListener("click", function () {
    completeTask("token.copied", "performance", "copied",
      "Copied the raw client API token (shown only once)");
    refreshS2();
  });

  modalClose.addEventListener("click", function () {
    tokenModal.hidden = true;
    refreshS2();
  });

  // ================= Section 3: code editor =================
  var pasteTokenBtn = document.getElementById("paste-token");
  var pasteAgentIdBtn = document.getElementById("paste-agent-id");
  var runCheckBtn = document.getElementById("run-check");
  var slotToken = document.getElementById("slot-token");
  var slotAgentId = document.getElementById("slot-agent-id");
  var terminal = document.getElementById("terminal");

  function refreshS3() {
    var done = ["code.token", "code.agent-id", "code.run"].filter(function (t) { return state.done[t]; }).length;
    countPill("coach-3-count", done, 3, "s3-next");

    var hasToken = !!state.done["token.copied"];
    pasteTokenBtn.disabled = !hasToken || !!state.done["code.token"];
    pasteAgentIdBtn.disabled = !state.done["agent.copy-id"] || !!state.done["code.agent-id"];
    runCheckBtn.disabled = !(state.done["code.token"] && state.done["code.agent-id"]) || !!state.done["code.run"];

    if (!hasToken && !state.done["code.token"]) pasteTokenBtn.title = "You need to copy the token in step 2 first";

    if (state.done["code.token"]) { slotToken.textContent = "agentic_api_0kx7…Wq2ZtR8mB4nLcVd"; slotToken.classList.add("filled"); }
    if (state.done["code.agent-id"]) { slotAgentId.textContent = AGENT_ID; slotAgentId.classList.add("filled"); }
    if (state.done["code.run"]) renderTerminal(true);
  }

  pasteTokenBtn.addEventListener("click", function () {
    completeTask("code.token", "performance", "pasted",
      "Pasted the client API token into AcmeDesk's .env.local as AGENTIC_API_TOKEN");
    refreshS3();
  });

  pasteAgentIdBtn.addEventListener("click", function () {
    completeTask("code.agent-id", "fill-in", AGENT_ID,
      "Pasted the Support Copilot agent ID into agenticAgent.ts");
    refreshS3();
  });

  function renderTerminal(instant) {
    var lines = [
      "$ npm run check:agentic",
      "> acmedesk@2.4.1 check:agentic",
      "> node scripts/check-agentic-integration.mjs",
      "",
      "✓ AGENTIC_API_TOKEN present (scope: AGENTS)",
      "✓ GET  https://acme-be.agentic.com/rest/api/v1/agents/" + AGENT_ID + "  200 OK",
      "✓ POST https://acme-be.agentic.com/rest/api/v1/agents/runs/wait      200 OK",
      "  → agent: \"Support Copilot\" responded in 3.2s",
      "",
      "Integration check passed. Ship it. 🚀"
    ];
    terminal.hidden = false;
    if (instant) { terminal.textContent = lines.join("\n"); return; }
    terminal.textContent = "";
    var i = 0;
    var t = setInterval(function () {
      terminal.textContent += lines[i] + "\n";
      i++;
      if (i >= lines.length) clearInterval(t);
    }, 260);
  }

  runCheckBtn.addEventListener("click", function () {
    renderTerminal(false);
    completeTask("code.run", "performance", "passed",
      "Ran the integration check: agentic.agents.createRun against the agent succeeded");
    setTimeout(refreshS3, 2800);
    refreshS3();
  });

  // ================= Section 4: AcmeDesk =================
  var askCopilotBtn = document.getElementById("ask-copilot");
  var copilotPanel = document.getElementById("copilot-panel");
  var copilotStatus = document.getElementById("copilot-status");
  var copilotBody = document.getElementById("copilot-body");
  var copilotActions = document.getElementById("copilot-actions");
  var insertReplyBtn = document.getElementById("insert-reply");
  var replyBox = document.getElementById("reply-box");
  var replyText = document.getElementById("reply-text");

  var COPILOT_REPLY = "Hi Maya — sorry about the login loop. This is a known state after a password reset when the old SSO session cookie is still cached. Two quick fixes: (1) sign out at sso.globex.com/logout, then log in fresh, or (2) clear cookies for *.acme.com. If it persists, our team can force-expire your session from our side — just reply here. — Acme Support";

  function refreshS4() {
    var done = ["app.invoke", "app.insert"].filter(function (t) { return state.done[t]; }).length;
    countPill("coach-4-count", done, 2, "s4-next");
    askCopilotBtn.classList.toggle("glow", !state.done["app.invoke"]);
    if (state.done["app.invoke"]) {
      copilotPanel.hidden = false;
      copilotBody.textContent = COPILOT_REPLY;
      copilotStatus.textContent = "run complete · 3.2s · agentic.agents.createRun";
      copilotActions.hidden = false;
    }
    if (state.replyInserted) {
      replyBox.hidden = false;
      replyText.textContent = COPILOT_REPLY;
      insertReplyBtn.disabled = true;
      insertReplyBtn.textContent = "Inserted ✓";
    }
  }

  askCopilotBtn.addEventListener("click", function () {
    if (state.done["app.invoke"]) return;
    copilotPanel.hidden = false;
    copilotBody.textContent = "";
    copilotStatus.textContent = "calling agentic.agents.createRun(…)";
    var i = 0;
    var t = setInterval(function () {
      i += 7;
      copilotBody.textContent = COPILOT_REPLY.slice(0, i);
      if (i >= COPILOT_REPLY.length) {
        clearInterval(t);
        copilotStatus.textContent = "run complete · 3.2s · agentic.agents.createRun";
        copilotActions.hidden = false;
      }
    }, 30);
    completeTask("app.invoke", "performance", "invoked",
      "Invoked the Support Copilot agent from AcmeDesk (POST /rest/api/v1/agents/runs/wait)");
    refreshS4();
  });

  insertReplyBtn.addEventListener("click", function () {
    state.replyInserted = true;
    completeTask("app.insert", "performance", "inserted",
      "Inserted the agent-drafted reply into the AcmeDesk ticket response");
    refreshS4();
  });

  // ---------- Finish ----------
  function renderFinishSummary() {
    var el = document.getElementById("finish-summary");
    var rows = [
      ["Find the Agent", "agent.", 3],
      ["Client API Token", "token.", 5],
      ["Wire the SDK", "code.", 3],
      ["Ship It", "app.", 2]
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
    setValue("cmi.exit", isComplete() ? "normal" : "suspend");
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
  showSection(state.section);

  window.addEventListener("beforeunload", function () {
    if (!initialized) return;
    if (!isComplete()) setValue("cmi.exit", "suspend");
    saveSuspend();
    commit();
    terminate();
  });
})();
