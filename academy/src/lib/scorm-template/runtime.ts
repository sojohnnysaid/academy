// Shared SCORM 2004 runtime for generated courses. This is the course.js from
// content-src/ts-day0-onboarding made course-agnostic: section order and the
// quiz answer key come from window.COURSE_CONFIG (injected into index.html by
// the builder) instead of hardcoded constants.
export const runtimeJs = `/* Agentic Academy generated course
 * SCORM 2004 (3rd Edition) runtime wiring + course UI logic.
 * Dependency-free vanilla JS. Degrades gracefully when no LMS API is present.
 * Course-specific data comes from window.COURSE_CONFIG.
 */
(function () {
  "use strict";

  var CFG = window.COURSE_CONFIG || {};

  // ---------- SCORM API discovery (window.parent chain + window.opener) ----------
  var API = null;

  function scanForAPI(win) {
    var tries = 0;
    while (win && tries < 50) {
      try {
        if (win.API_1484_11) return win.API_1484_11;
      } catch (e) { /* cross-origin frame; skip */ }
      if (win.parent === win) break;
      win = win.parent;
      tries++;
    }
    return null;
  }

  function findAPI() {
    var api = scanForAPI(window);
    if (!api && window.opener) api = scanForAPI(window.opener);
    return api;
  }

  function apiGet(el) {
    if (!API) return "";
    try { return API.GetValue(el); } catch (e) { return ""; }
  }

  function apiSet(el, val) {
    if (!API) return;
    try { API.SetValue(el, String(val)); } catch (e) { /* ignore */ }
  }

  function apiCommit() {
    if (!API) return;
    try { API.Commit(""); } catch (e) { /* ignore */ }
  }

  // ---------- Interactions: overwrite-by-id semantics ----------
  function findInteractionIndex(id) {
    var count = parseInt(apiGet("cmi.interactions._count"), 10);
    if (isNaN(count)) count = 0;
    for (var i = 0; i < count; i++) {
      if (apiGet("cmi.interactions." + i + ".id") === id) return i;
    }
    return count; // next free slot
  }

  function recordInteraction(id, type, learnerResponse, result, description) {
    if (!API) return;
    var n = findInteractionIndex(id);
    var p = "cmi.interactions." + n + ".";
    apiSet(p + "id", id);
    apiSet(p + "type", type);
    apiSet(p + "learner_response", learnerResponse);
    apiSet(p + "result", result);
    apiSet(p + "description", description.slice(0, 250));
  }

  // ---------- Course state ----------
  var SECTIONS = CFG.sections || [];
  var QUIZ_CORRECT = CFG.quizCorrect || {};

  var state = {
    section: SECTIONS[0] || "finish",
    checks: {},   // "checklist.slug" -> true
    quiz: {},     // "q1" -> "a"
    quizSubmitted: false,
    quizScore: 0, // fraction 0..1
    finished: false
  };

  var allCheckboxes = Array.prototype.slice.call(
    document.querySelectorAll('input[type="checkbox"][data-kind]')
  );
  var quizBlocks = Array.prototype.slice.call(document.querySelectorAll(".quiz-q"));

  // ---------- Suspend/restore ----------
  function saveSuspendData() {
    apiSet("cmi.suspend_data", JSON.stringify(state));
    if (!state.finished) apiSet("cmi.exit", "suspend");
  }

  function restoreState() {
    var raw = apiGet("cmi.suspend_data");
    if (!raw) return;
    try {
      var saved = JSON.parse(raw);
      if (saved && typeof saved === "object") {
        state.section = SECTIONS.indexOf(saved.section) >= 0 ? saved.section : SECTIONS[0];
        state.checks = saved.checks || {};
        state.quiz = saved.quiz || {};
        state.quizSubmitted = !!saved.quizSubmitted;
        state.quizScore = typeof saved.quizScore === "number" ? saved.quizScore : 0;
        state.finished = !!saved.finished;
      }
    } catch (e) { /* corrupt suspend data; start fresh */ }
  }

  // ---------- Progress / completion ----------
  function checkedCount() {
    var n = 0;
    allCheckboxes.forEach(function (cb) {
      var key = cb.dataset.kind + "." + cb.dataset.slug;
      if (state.checks[key]) n++;
    });
    return n;
  }

  function progressMeasure() {
    // Units: every checkbox + quiz submission
    var total = allCheckboxes.length + 1;
    var done = checkedCount() + (state.quizSubmitted ? 1 : 0);
    return total ? done / total : 0;
  }

  function allDone() {
    return checkedCount() === allCheckboxes.length && state.quizSubmitted;
  }

  function updateProgressUI() {
    var pct = Math.round(progressMeasure() * 100);
    document.getElementById("progress-pct").textContent = pct + "%";
    document.getElementById("progress-fill").style.width = pct + "%";
    apiSet("cmi.progress_measure", progressMeasure().toFixed(4));
    updateFinishUI();
  }

  function updateFinishUI() {
    var btn = document.getElementById("finish-btn");
    var status = document.getElementById("finish-status");
    var summary = document.getElementById("finish-summary");
    var remainingChecks = allCheckboxes.length - checkedCount();
    var items = [];
    if (allCheckboxes.length > 0) {
      items.push(remainingChecks === 0
        ? "\\u2705 All checklist items complete"
        : "\\u2B1C " + remainingChecks + " checklist item(s) remaining");
    }
    items.push(state.quizSubmitted
      ? "\\u2705 Quiz submitted \\u2014 score " + Math.round(state.quizScore * 100) + "%"
      : "\\u2B1C Quiz not yet submitted");
    summary.innerHTML = items.map(function (t) { return "<li>" + t + "</li>"; }).join("");

    if (state.finished) {
      btn.disabled = true;
      status.textContent = "All done \\u2014 your completion has been recorded.";
      document.getElementById("finish-done").hidden = false;
    } else if (allDone()) {
      btn.disabled = false;
      status.textContent = "Everything is complete. Click below to record your completion.";
    } else {
      btn.disabled = true;
      status.textContent = "Complete all checklist items and the quiz to finish the course.";
    }
  }

  function setCompletionValues() {
    var numQ = quizBlocks.length;
    var rawScore = Math.round(state.quizScore * numQ);
    apiSet("cmi.completion_status", "completed");
    apiSet("cmi.score.scaled", state.quizScore.toFixed(4));
    apiSet("cmi.score.raw", rawScore);
    apiSet("cmi.score.min", 0);
    apiSet("cmi.score.max", numQ);
    apiSet("cmi.success_status", state.quizScore >= 0.75 ? "passed" : "failed");
  }

  // ---------- Navigation ----------
  function goTo(section) {
    if (SECTIONS.indexOf(section) < 0) return;
    state.section = section;
    document.querySelectorAll(".section").forEach(function (sec) {
      sec.hidden = sec.dataset.section !== section;
    });
    document.querySelectorAll("#step-list li").forEach(function (li) {
      li.classList.toggle("active", li.dataset.section === section);
    });
    saveSuspendData();
    apiCommit();
  }

  // ---------- Checkboxes ----------
  function onCheckboxChange(cb) {
    var key = cb.dataset.kind + "." + cb.dataset.slug;
    state.checks[key] = cb.checked;
    recordInteraction(
      key,
      "true-false",
      cb.checked ? "true" : "false",
      cb.checked ? "correct" : "incorrect",
      cb.dataset.label
    );
    updateProgressUI();
    saveSuspendData();
    apiCommit();
  }

  // ---------- Quiz ----------
  function submitQuiz() {
    var answered = quizBlocks.every(function (block) {
      return !!document.querySelector('input[name="quiz.' + block.dataset.q + '"]:checked');
    });
    var scoreEl = document.getElementById("quiz-score");
    if (!answered) {
      scoreEl.hidden = false;
      scoreEl.className = "quiz-score warn";
      scoreEl.textContent = "Please answer all questions before submitting.";
      return;
    }

    var correct = 0;
    quizBlocks.forEach(function (block) {
      var q = block.dataset.q;
      var chosen = document.querySelector('input[name="quiz.' + q + '"]:checked').value;
      var isCorrect = chosen === QUIZ_CORRECT[q];
      if (isCorrect) correct++;
      state.quiz[q] = chosen;

      recordInteraction(
        "quiz." + q,
        "choice",
        chosen,
        isCorrect ? "correct" : "incorrect",
        block.dataset.label
      );

      var fb = block.querySelector(".q-feedback");
      fb.hidden = false;
      fb.className = "q-feedback " + (isCorrect ? "ok" : "bad");
      fb.textContent = isCorrect
        ? "Correct!"
        : "Not quite \\u2014 the best answer is option " + QUIZ_CORRECT[q].toUpperCase() + ".";
    });

    state.quizSubmitted = true;
    state.quizScore = correct / quizBlocks.length;

    scoreEl.hidden = false;
    scoreEl.className = "quiz-score " + (state.quizScore >= 0.75 ? "ok" : "bad");
    scoreEl.textContent = "Score: " + correct + "/" + quizBlocks.length +
      " (" + Math.round(state.quizScore * 100) + "%)" +
      (state.quizScore >= 0.75 ? " \\u2014 passed" : " \\u2014 below 75%, feel free to retake");
    document.getElementById("quiz-submit").textContent = "Retake quiz";

    if (allDone()) setCompletionValues();
    updateProgressUI();
    saveSuspendData();
    apiCommit();
  }

  // ---------- Finish ----------
  function finishCourse() {
    if (!allDone() || state.finished) return;
    state.finished = true;
    setCompletionValues();
    apiSet("cmi.exit", "normal");
    apiSet("cmi.suspend_data", JSON.stringify(state));
    apiCommit();
    if (API) {
      try { API.Terminate(""); } catch (e) { /* ignore */ }
      API = null; // no further calls after Terminate
    }
    updateFinishUI();
  }

  // ---------- Restore UI from state ----------
  function applyStateToUI() {
    allCheckboxes.forEach(function (cb) {
      var key = cb.dataset.kind + "." + cb.dataset.slug;
      cb.checked = !!state.checks[key];
    });
    Object.keys(state.quiz).forEach(function (q) {
      var input = document.querySelector('input[name="quiz.' + q + '"][value="' + state.quiz[q] + '"]');
      if (input) input.checked = true;
    });
    if (state.quizSubmitted) {
      var scoreEl = document.getElementById("quiz-score");
      scoreEl.hidden = false;
      scoreEl.className = "quiz-score " + (state.quizScore >= 0.75 ? "ok" : "bad");
      scoreEl.textContent = "Previous score: " + Math.round(state.quizScore * 100) + "%";
      document.getElementById("quiz-submit").textContent = "Retake quiz";
    }
    goTo(state.section);
    updateProgressUI();
  }

  // ---------- Init ----------
  function init() {
    API = findAPI();
    if (API) {
      try { API.Initialize(""); } catch (e) { API = null; }
    }
    if (API && apiGet("cmi.completion_status") === "unknown") {
      apiSet("cmi.completion_status", "incomplete");
    }
    restoreState();

    allCheckboxes.forEach(function (cb) {
      cb.addEventListener("change", function () { onCheckboxChange(cb); });
    });

    document.querySelectorAll("[data-goto]").forEach(function (btn) {
      btn.addEventListener("click", function () { goTo(btn.dataset.goto); });
    });

    document.getElementById("quiz-form").addEventListener("submit", function (e) {
      e.preventDefault();
      submitQuiz();
    });

    document.getElementById("finish-btn").addEventListener("click", finishCourse);

    window.addEventListener("beforeunload", function () {
      if (API && !state.finished) {
        saveSuspendData();
        apiCommit();
        try { API.Terminate(""); } catch (e) { /* ignore */ }
      }
    });

    applyStateToUI();
    apiCommit();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
`;
