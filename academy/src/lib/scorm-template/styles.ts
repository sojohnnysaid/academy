// Shared stylesheet for generated courses (copied from
// content-src/ts-day0-onboarding/styles.css, plus .sources for citations).
export const stylesCss = `:root {
  --bg: #f7f8fa;
  --panel: #ffffff;
  --ink: #1a2233;
  --muted: #5b6474;
  --accent: #3b5bfd;
  --accent-soft: #e8ecff;
  --ok: #157f3d;
  --ok-soft: #e4f6ea;
  --bad: #b32d2d;
  --bad-soft: #fdecec;
  --warn: #8a6100;
  --warn-soft: #fff6dd;
  --border: #e3e7ee;
  --radius: 12px;
  --font: "DM Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
}

* { box-sizing: border-box; }

body {
  margin: 0;
  font-family: var(--font);
  background: var(--bg);
  color: var(--ink);
  line-height: 1.55;
}

.app {
  display: flex;
  min-height: 100vh;
}

/* Sidebar */
.sidebar {
  width: 280px;
  flex-shrink: 0;
  background: var(--panel);
  border-right: 1px solid var(--border);
  padding: 28px 20px;
  display: flex;
  flex-direction: column;
  gap: 28px;
  position: sticky;
  top: 0;
  height: 100vh;
}

.brand { display: flex; align-items: center; gap: 12px; }
.brand-mark {
  width: 40px; height: 40px;
  border-radius: 10px;
  background: var(--accent);
  color: #fff;
  font-weight: 700;
  font-size: 20px;
  display: flex; align-items: center; justify-content: center;
}
.brand-title { font-weight: 700; font-size: 14px; }
.brand-sub { font-size: 12px; color: var(--muted); }

.steps { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
.step-btn {
  display: flex; align-items: center; gap: 10px;
  width: 100%;
  padding: 10px 12px;
  border: none;
  background: transparent;
  border-radius: 8px;
  font: inherit;
  font-size: 14px;
  color: var(--muted);
  cursor: pointer;
  text-align: left;
}
.step-btn:hover { background: var(--bg); }
.step-dot {
  width: 8px; height: 8px;
  border-radius: 50%;
  background: var(--border);
  flex-shrink: 0;
}
#step-list li.active .step-btn { background: var(--accent-soft); color: var(--accent); font-weight: 600; }
#step-list li.active .step-dot { background: var(--accent); }

.progress-wrap { margin-top: auto; }
.progress-label {
  display: flex; justify-content: space-between;
  font-size: 12px; color: var(--muted);
  margin-bottom: 6px;
}
.progress-track { height: 8px; background: var(--border); border-radius: 4px; overflow: hidden; }
.progress-fill { height: 100%; width: 0%; background: var(--accent); border-radius: 4px; transition: width .3s ease; }

/* Content */
.content { flex: 1; padding: 48px 56px; max-width: 820px; }
.section h1 { font-size: 30px; margin: 0 0 12px; letter-spacing: -0.02em; }
.section h3 { margin: 0 0 8px; font-size: 16px; }
.lede { font-size: 17px; color: var(--muted); margin: 0 0 24px; }

.body-copy { margin-bottom: 24px; }
.body-copy p { margin: 0 0 14px; }
.body-copy ul, .body-copy ol { padding-left: 22px; margin: 0 0 16px; }
.body-copy li { margin-bottom: 6px; }
.body-copy code {
  background: var(--accent-soft);
  padding: 1px 6px;
  border-radius: 6px;
  font-size: 0.92em;
}

.feature-list { padding-left: 22px; margin: 0 0 20px; }
.feature-list li { margin-bottom: 6px; }

/* Sources */
.sources {
  background: var(--panel);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 14px 18px;
  margin-bottom: 24px;
  font-size: 13.5px;
}
.sources h4 { margin: 0 0 8px; font-size: 12px; text-transform: uppercase; letter-spacing: .05em; color: var(--muted); }
.sources ul { margin: 0; padding-left: 18px; }
.sources li { margin-bottom: 4px; }
.sources a { color: var(--accent); }

/* Checklist & confirmations */
.check-group { display: flex; flex-direction: column; gap: 12px; margin-bottom: 28px; }

.check-item {
  display: flex; align-items: flex-start; gap: 12px;
  background: var(--panel);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 14px 16px;
  cursor: pointer;
  transition: border-color .15s;
}
.check-item:hover { border-color: var(--accent); }
.check-item input { position: absolute; opacity: 0; pointer-events: none; }
.check-box {
  width: 22px; height: 22px;
  border: 2px solid var(--border);
  border-radius: 6px;
  flex-shrink: 0;
  margin-top: 2px;
  position: relative;
  transition: background .15s, border-color .15s;
}
.check-item input:checked + .check-box { background: var(--accent); border-color: var(--accent); }
.check-item input:checked + .check-box::after {
  content: "";
  position: absolute;
  left: 6px; top: 2px;
  width: 5px; height: 10px;
  border: solid #fff;
  border-width: 0 2px 2px 0;
  transform: rotate(45deg);
}
.check-text strong { display: block; font-size: 15px; }
.check-text em { display: block; font-style: normal; font-size: 13px; color: var(--muted); margin-top: 2px; }

.confirm-card {
  background: var(--panel);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 20px;
}
.confirm-card p { margin: 0 0 14px; color: var(--muted); font-size: 14.5px; }
.confirm-card .check-item { padding: 10px 12px; background: var(--bg); }

/* Quiz */
.quiz-q {
  background: var(--panel);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 20px;
  margin-bottom: 16px;
}
.radio-item {
  display: flex; align-items: center; gap: 10px;
  padding: 9px 10px;
  border-radius: 8px;
  font-size: 14.5px;
  cursor: pointer;
}
.radio-item:hover { background: var(--bg); }
.radio-item input { position: absolute; opacity: 0; pointer-events: none; }
.radio-dot {
  width: 18px; height: 18px;
  border: 2px solid var(--border);
  border-radius: 50%;
  flex-shrink: 0;
  position: relative;
  transition: border-color .15s;
}
.radio-item input:checked + .radio-dot { border-color: var(--accent); }
.radio-item input:checked + .radio-dot::after {
  content: "";
  position: absolute;
  inset: 3px;
  border-radius: 50%;
  background: var(--accent);
}

.q-feedback {
  margin-top: 10px;
  padding: 8px 12px;
  border-radius: 8px;
  font-size: 13.5px;
  font-weight: 600;
}
.q-feedback.ok { background: var(--ok-soft); color: var(--ok); }
.q-feedback.bad { background: var(--bad-soft); color: var(--bad); }

.quiz-actions { display: flex; align-items: center; gap: 16px; margin: 8px 0 24px; }
.quiz-score { font-weight: 600; padding: 8px 14px; border-radius: 8px; font-size: 14px; }
.quiz-score.ok { background: var(--ok-soft); color: var(--ok); }
.quiz-score.bad { background: var(--bad-soft); color: var(--bad); }
.quiz-score.warn { background: var(--warn-soft); color: var(--warn); }

/* Buttons & nav */
.btn {
  font: inherit;
  font-size: 14px;
  font-weight: 600;
  padding: 10px 18px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--panel);
  color: var(--ink);
  cursor: pointer;
  transition: background .15s, border-color .15s;
}
.btn:hover { border-color: var(--accent); }
.btn.primary { background: var(--accent); border-color: var(--accent); color: #fff; }
.btn.primary:hover { background: #2d49e0; }
.btn.big { padding: 14px 28px; font-size: 16px; }
.btn:disabled { opacity: .45; cursor: not-allowed; }

.nav-buttons {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 24px;
  padding-top: 20px;
  border-top: 1px solid var(--border);
}

/* Finish */
.finish-summary { list-style: none; padding: 0; margin: 0 0 8px; }
.finish-summary li {
  background: var(--panel);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 12px 16px;
  margin-bottom: 10px;
  font-size: 14.5px;
}
.finish-done { margin-top: 20px; font-weight: 600; color: var(--ok); font-size: 16px; }

@media (max-width: 760px) {
  .app { flex-direction: column; }
  .sidebar { width: 100%; height: auto; position: static; }
  .content { padding: 28px 20px; }
}
`;
