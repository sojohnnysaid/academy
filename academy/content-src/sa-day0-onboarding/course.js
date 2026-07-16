/* SA Day 0 Onboarding — SCORM 2004 3rd Edition runtime (vanilla JS) */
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
  } catch (e) {
    api = null;
  }

  var initialized = false;
  function scormInit() {
    if (!api) return;
    try {
      api.Initialize("");
      initialized = true;
    } catch (e) { /* preview mode: degrade gracefully */ }
  }
  function setValue(key, val) {
    if (!api || !initialized) return;
    try { api.SetValue(key, String(val)); } catch (e) {}
  }
  function getValue(key) {
    if (!api || !initialized) return "";
    try { return api.GetValue(key) || ""; } catch (e) { return ""; }
  }
  function commit() {
    if (!api || !initialized) return;
    try { api.Commit(""); } catch (e) {}
  }
  function terminate() {
    if (!api || !initialized) return;
    try { api.Terminate(""); initialized = false; } catch (e) {}
  }

  // Find an existing interaction index by id, or return the next free slot.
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
    setValue(p + "learner_response", learnerResponse);
    setValue(p + "result", result);
    setValue(p + "description", String(description).slice(0, 240));
  }

  // ---------- Course data ----------
  var QUIZ = {
    q1: { correct: "a", label: "A customer asks for an integration pattern you've never seen. First move?" },
    q2: { correct: "a", label: "You notice the SA onboarding doc has a stale step. What do you do?" },
    q3: { correct: "a", label: "How do SAs typically ramp on customer conversations?" },
    q4: { correct: "a", label: "What's the expectation about using Agentic internally?" }
  };
  var QUIZ_KEYS = ["q1", "q2", "q3", "q4"];
  var PASS_THRESHOLD = 0.75;

  // ---------- UI state ----------
  var state = {
    section: 0,
    checked: {},        // "checklist.dev-env": true, "confirm.ambiguity": true, ...
    quizAnswers: {},    // q1: "a", ...
    quizSubmitted: false,
    quizScore: 0        // raw correct count from last submit
  };

  var checkboxes = Array.prototype.slice.call(document.querySelectorAll('input[type="checkbox"][data-kind]'));
  var totalBoxes = checkboxes.length;

  function saveSuspend() {
    setValue("cmi.suspend_data", JSON.stringify(state));
  }
  function restoreSuspend() {
    var raw = getValue("cmi.suspend_data");
    if (!raw) return;
    try {
      var saved = JSON.parse(raw);
      if (saved && typeof saved === "object") {
        state.section = saved.section || 0;
        state.checked = saved.checked || {};
        state.quizAnswers = saved.quizAnswers || {};
        state.quizSubmitted = !!saved.quizSubmitted;
        state.quizScore = saved.quizScore || 0;
      }
    } catch (e) {}
  }

  // ---------- Progress / completion ----------
  function checkedCount() {
    var n = 0;
    checkboxes.forEach(function (cb) {
      if (state.checked[cb.dataset.kind + "." + cb.dataset.slug]) n++;
    });
    return n;
  }
  function progressMeasure() {
    // boxes + quiz submission each weigh equally per unit
    var units = totalBoxes + 1;
    var done = checkedCount() + (state.quizSubmitted ? 1 : 0);
    return done / units;
  }
  function updateProgressUI() {
    var pct = Math.round(progressMeasure() * 100);
    document.getElementById("progress-pct").textContent = pct + "%";
    document.getElementById("progress-fill").style.width = pct + "%";
  }
  function isCourseComplete() {
    return checkedCount() === totalBoxes && state.quizSubmitted;
  }
  function pushCompletionStatus() {
    setValue("cmi.progress_measure", progressMeasure().toFixed(4));
    if (isCourseComplete()) {
      setCompletionValues();
    } else {
      setValue("cmi.exit", "suspend");
    }
  }
  function setCompletionValues() {
    var scaled = state.quizScore / QUIZ_KEYS.length;
    setValue("cmi.completion_status", "completed");
    setValue("cmi.score.scaled", scaled.toFixed(4));
    setValue("cmi.score.raw", state.quizScore);
    setValue("cmi.score.min", 0);
    setValue("cmi.score.max", QUIZ_KEYS.length);
    setValue("cmi.success_status", scaled >= PASS_THRESHOLD ? "passed" : "failed");
  }

  // ---------- Navigation ----------
  var panels = Array.prototype.slice.call(document.querySelectorAll(".panel"));
  var stepItems = Array.prototype.slice.call(document.querySelectorAll("#steps li"));

  function showSection(idx) {
    idx = Math.max(0, Math.min(panels.length - 1, idx));
    state.section = idx;
    panels.forEach(function (p) { p.hidden = Number(p.dataset.panel) !== idx; });
    stepItems.forEach(function (li) {
      li.classList.toggle("active", Number(li.dataset.section) === idx);
    });
    if (idx === panels.length - 1) renderFinishSummary();
    saveSuspend();
    commit();
    window.scrollTo(0, 0);
  }

  stepItems.forEach(function (li) {
    li.addEventListener("click", function () { showSection(Number(li.dataset.section)); });
  });
  document.querySelectorAll("[data-next]").forEach(function (b) {
    b.addEventListener("click", function () { showSection(state.section + 1); });
  });
  document.querySelectorAll("[data-prev]").forEach(function (b) {
    b.addEventListener("click", function () { showSection(state.section - 1); });
  });

  // ---------- Checkboxes (checklist + confirm) ----------
  checkboxes.forEach(function (cb) {
    cb.addEventListener("change", function () {
      var id = cb.dataset.kind + "." + cb.dataset.slug;
      state.checked[id] = cb.checked;
      var label = cb.closest(".check-item").querySelector("span").textContent;
      recordInteraction(id, "true-false", cb.checked ? "true" : "false",
        cb.checked ? "correct" : "incorrect", label);
      pushCompletionStatus();
      updateProgressUI();
      saveSuspend();
      commit();
    });
  });

  // ---------- Quiz ----------
  var submitBtn = document.getElementById("submit-quiz");
  var quizNext = document.getElementById("quiz-next");
  var quizResult = document.getElementById("quiz-result");

  document.querySelectorAll('.quiz-q input[type="radio"]').forEach(function (r) {
    r.addEventListener("change", function () {
      state.quizAnswers[r.name] = r.value;
      saveSuspend();
      commit();
    });
  });

  function renderQuizFeedback() {
    var correct = 0;
    QUIZ_KEYS.forEach(function (q) {
      var block = document.querySelector('.quiz-q[data-q="' + q + '"]');
      var fb = block.querySelector(".q-feedback");
      var ans = state.quizAnswers[q];
      var right = ans === QUIZ[q].correct;
      if (right) correct++;
      fb.hidden = false;
      fb.textContent = right ? "✓ Correct" : "✗ Not quite — the best answer is \"" +
        block.querySelector('input[value="' + QUIZ[q].correct + '"]').nextElementSibling.textContent + "\"";
      fb.className = "q-feedback " + (right ? "ok" : "bad");
    });
    quizResult.hidden = false;
    var pct = Math.round((correct / QUIZ_KEYS.length) * 100);
    quizResult.textContent = "Score: " + correct + "/" + QUIZ_KEYS.length + " (" + pct + "%) — " +
      (correct / QUIZ_KEYS.length >= PASS_THRESHOLD ? "Passed" : "Below 75% — feel free to retake");
    return correct;
  }

  submitBtn.addEventListener("click", function () {
    var unanswered = QUIZ_KEYS.filter(function (q) { return !state.quizAnswers[q]; });
    if (unanswered.length) {
      quizResult.hidden = false;
      quizResult.textContent = "Please answer all questions before submitting.";
      return;
    }
    var correct = renderQuizFeedback();
    state.quizScore = correct;
    state.quizSubmitted = true;
    QUIZ_KEYS.forEach(function (q) {
      var ans = state.quizAnswers[q];
      recordInteraction("quiz." + q, "choice", ans,
        ans === QUIZ[q].correct ? "correct" : "incorrect", QUIZ[q].label);
    });
    pushCompletionStatus();
    updateProgressUI();
    submitBtn.textContent = "Retake quiz";
    quizNext.hidden = false;
    saveSuspend();
    commit();
  });

  // ---------- Finish ----------
  function renderFinishSummary() {
    var el = document.getElementById("finish-summary");
    var boxes = checkedCount();
    var lines = [];
    lines.push("Checklist & confirmations: " + boxes + "/" + totalBoxes + (boxes === totalBoxes ? " ✓" : " (incomplete)"));
    lines.push(state.quizSubmitted
      ? "Quiz: " + state.quizScore + "/" + QUIZ_KEYS.length + " (" + Math.round((state.quizScore / QUIZ_KEYS.length) * 100) + "%)"
      : "Quiz: not submitted");
    el.innerHTML = lines.map(function (l) { return "<p>" + l + "</p>"; }).join("");
  }

  document.getElementById("finish-btn").addEventListener("click", function () {
    if (isCourseComplete()) {
      setCompletionValues();
      setValue("cmi.progress_measure", "1");
      setValue("cmi.exit", "normal");
    } else {
      setValue("cmi.exit", "suspend");
    }
    saveSuspend();
    commit();
    terminate();
    document.getElementById("finish-note").hidden = false;
  });

  // ---------- Restore ----------
  function restoreUI() {
    checkboxes.forEach(function (cb) {
      cb.checked = !!state.checked[cb.dataset.kind + "." + cb.dataset.slug];
    });
    QUIZ_KEYS.forEach(function (q) {
      var ans = state.quizAnswers[q];
      if (ans) {
        var r = document.querySelector('input[name="' + q + '"][value="' + ans + '"]');
        if (r) r.checked = true;
      }
    });
    if (state.quizSubmitted) {
      renderQuizFeedback();
      submitBtn.textContent = "Retake quiz";
      quizNext.hidden = false;
    }
    updateProgressUI();
    showSection(state.section);
  }

  // ---------- Boot ----------
  scormInit();
  restoreSuspend();
  if (!isCourseComplete()) setValue("cmi.exit", "suspend");
  restoreUI();

  window.addEventListener("beforeunload", function () {
    if (!initialized) return;
    if (!isCourseComplete()) setValue("cmi.exit", "suspend");
    saveSuspend();
    commit();
    terminate();
  });
})();
