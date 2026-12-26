"use strict";

/* 作業ログ→発信ネタ変換ボード
   AI APIは使わない。型当てはめのみ。未入力は［ ］で残し、捏造しない。 */

var STORAGE_KEY = "work-log-post-board-v1";

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function todayStr(d) {
  var t = d || new Date();
  var m = String(t.getMonth() + 1).padStart(2, "0");
  var day = String(t.getDate()).padStart(2, "0");
  return t.getFullYear() + "-" + m + "-" + day;
}

function clean(s, max) {
  return String(s == null ? "" : s).trim().slice(0, max || 200);
}

function normalizeLog(raw) {
  if (!raw || typeof raw !== "object") return null;
  var did = clean(raw.did, 200);
  if (!did) return null;
  var date = /^\d{4}-\d{2}-\d{2}$/.test(raw.date || "") ? raw.date : todayStr();
  return {
    id: typeof raw.id === "string" && raw.id ? raw.id : uid(),
    date: date,
    did: did,
    numbers: clean(raw.numbers, 200),
    failure: clean(raw.failure, 200),
    insight: clean(raw.insight, 200),
    next: clean(raw.next, 200),
    createdAt: typeof raw.createdAt === "number" ? raw.createdAt : Date.now()
  };
}

function sortLogs(logs) {
  return logs.slice().sort(function (a, b) {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    return b.createdAt - a.createdAt;
  });
}

/* 選択ログを古い順（記録の流れ順）にする */
function chronological(logs) {
  return logs.slice().sort(function (a, b) {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    return a.createdAt - b.createdAt;
  });
}

function hole(value, label) {
  return value ? value : "［" + label + "］";
}

function periodLabel(logs) {
  var c = chronological(logs);
  if (!c.length) return "";
  if (c.length === 1 || c[0].date === c[c.length - 1].date) return c[0].date;
  return c[0].date + "〜" + c[c.length - 1].date;
}

function logLines(logs, fields) {
  return chronological(logs).map(function (l) {
    var parts = fields.map(function (f) {
      if (f === "did") return l.did;
      if (f === "numbers") return l.numbers ? "数字: " + l.numbers : "";
      if (f === "failure") return l.failure ? "つまずき: " + l.failure : "";
      if (f === "insight") return l.insight ? "気づき: " + l.insight : "";
      if (f === "next") return l.next ? "次: " + l.next : "";
      return "";
    }).filter(Boolean);
    return "- " + l.date + " " + parts.join("／");
  }).join("\n");
}

function anyField(logs, field) {
  return chronological(logs).filter(function (l) { return l[field]; });
}

function buildNote(logs) {
  var c = chronological(logs);
  var titleBase = c[c.length - 1].did;
  var numbers = anyField(logs, "numbers");
  var failures = anyField(logs, "failure");
  var insights = anyField(logs, "insight");
  var nexts = anyField(logs, "next");
  var lines = [];
  lines.push("【タイトル案】" + titleBase + "｜" + periodLabel(logs) + "の実践記録");
  lines.push("（別の切り口: ［数字・失敗・気づきのどれを前面に出すか］）");
  lines.push("");
  lines.push("【冒頭】");
  lines.push("［誰の・どんな悩みから始めるか 1〜2行］");
  lines.push("この記事では、" + periodLabel(logs) + "にやったことと、その数字・つまずきをそのまま記録します。");
  lines.push("");
  lines.push("【やったこと】");
  lines.push(logLines(logs, ["did"]));
  lines.push("");
  lines.push("【数字】");
  lines.push(numbers.length
    ? numbers.map(function (l) { return "- " + l.date + " " + l.numbers; }).join("\n")
    : "［数字: PV・購入・作業時間など。なければ「数字はまだない」と正直に書く］");
  lines.push("");
  lines.push("【つまずいたこと】");
  lines.push(failures.length
    ? failures.map(function (l) { return "- " + l.date + " " + l.failure; }).join("\n")
    : "［つまずき: うまくいかなかったこと。なければ省略してよい］");
  lines.push("");
  lines.push("【気づき・次にやること】");
  if (insights.length) lines.push(insights.map(function (l) { return "- " + l.insight; }).join("\n"));
  else lines.push("- ［気づき: やってみて分かったこと］");
  if (nexts.length) lines.push(nexts.map(function (l) { return "- 次: " + l.next; }).join("\n"));
  else lines.push("- 次: ［次にやること1つ］");
  lines.push("");
  lines.push("【締め】");
  lines.push("［読んだ人が今日できる小さな一歩 1行］");
  lines.push("");
  lines.push("※［ ］を自分の言葉で埋めてください。数字は記録どおりか確認を。");
  return lines.join("\n");
}

function buildX(logs) {
  var c = chronological(logs);
  var latest = c[c.length - 1];
  var numbers = anyField(logs, "numbers");
  var failures = anyField(logs, "failure");
  var insights = anyField(logs, "insight");
  var lines = [];
  if (c.length === 1) {
    lines.push("今日やったこと：" + latest.did);
  } else {
    lines.push(periodLabel(logs) + "の記録まとめ");
    lines.push(c.map(function (l) { return "・" + l.did; }).join("\n"));
  }
  if (numbers.length) lines.push("数字：" + numbers[numbers.length - 1].numbers);
  if (failures.length) lines.push("つまずき：" + failures[failures.length - 1].failure);
  if (insights.length) lines.push("気づき：" + insights[insights.length - 1].insight);
  else lines.push("気づき：［やってみて分かったこと1行］");
  lines.push("");
  lines.push("［同じことで止まっている人への一言／次にやること］");
  return lines.join("\n");
}

function buildThreads(logs) {
  var c = chronological(logs);
  var lines = [];
  lines.push("［冒頭: どんな場面で止まっていたか 1〜2行］");
  lines.push("");
  if (c.length === 1) {
    lines.push("今日は「" + c[0].did + "」をやりました。");
  } else {
    lines.push(periodLabel(logs) + "にやったこと:");
    lines.push(c.map(function (l) { return "・" + l.date + " " + l.did; }).join("\n"));
  }
  var numbers = anyField(logs, "numbers");
  var failures = anyField(logs, "failure");
  var insights = anyField(logs, "insight");
  var nexts = anyField(logs, "next");
  if (numbers.length) { lines.push(""); lines.push("数字は、" + numbers.map(function (l) { return l.numbers; }).join("／") + "。"); }
  if (failures.length) { lines.push(""); lines.push("正直につまずいたのは、" + failures[failures.length - 1].failure + "。"); }
  lines.push("");
  lines.push(insights.length
    ? "やってみて分かったのは、" + insights[insights.length - 1].insight + "。"
    : "やってみて分かったのは、［気づき1行］。");
  if (nexts.length) lines.push("次は「" + nexts[nexts.length - 1].next + "」をやります。");
  lines.push("");
  lines.push("みなさんは［同じ場面］のとき、どうしていますか？");
  return lines.join("\n");
}

function buildAiPrompt(logs) {
  var lines = [];
  lines.push("以下の作業ログをもとに、発信の下書きを作ってください。");
  lines.push("");
  lines.push("【作ってほしいもの】");
  lines.push("1. note記事の骨子（タイトル案3つ＋見出し構成＋各見出しで書くこと1行）");
  lines.push("2. X投稿の下書き（短く、数字と気づきを入れる）");
  lines.push("3. Threads投稿の下書き（経験を少し長めに、最後は質問で終える）");
  lines.push("");
  lines.push("【守ってほしいこと】");
  lines.push("- ログにない数字・経験・成果を作らないでください。足りない情報は［ ］で残すか、最後に質問として挙げてください。");
  lines.push("- 大げさな成果表現や、誰でも稼げるような断定はしないでください。");
  lines.push("- 本人の記録として自然な、等身大の言葉にしてください。");
  lines.push("- 同じ文の連投にならないよう、XとThreadsは言い回しを変えてください。");
  lines.push("");
  lines.push("【作業ログ（" + periodLabel(logs) + "）】");
  lines.push(logLines(logs, ["did", "numbers", "failure", "insight", "next"]));
  lines.push("");
  lines.push("【補足（任意で書き換え）】");
  lines.push("- 読んでほしい人: ［例: 仕事をしながら副業を始めた人］");
  lines.push("- 伝えたい一番の気づき: " + hole(anyField(logs, "insight").length ? anyField(logs, "insight")[anyField(logs, "insight").length - 1].insight : "", "気づき"));
  return lines.join("\n");
}

function buildStock(logs) {
  var lines = [];
  lines.push("【投稿ストック用メモ " + periodLabel(logs) + "】");
  lines.push("");
  lines.push("■ X用");
  lines.push(buildX(logs));
  lines.push("");
  lines.push("■ Threads用");
  lines.push(buildThreads(logs));
  lines.push("");
  lines.push("■ 元ログ");
  lines.push(logLines(logs, ["did", "numbers", "failure", "insight", "next"]));
  lines.push("");
  lines.push("※投稿ストック管理に貼って、間隔をあけて・言い換えて使ってください。");
  return lines.join("\n");
}

var BUILDERS = {
  note: { label: "note記事の骨子", note: "見出し構成の下書きです。［ ］を埋めて、自分の経験と数字で肉付けしてください。", build: buildNote },
  x: { label: "X投稿の下書き", note: "短い記録投稿の下書きです。文字数を見ながら削ってください。リンクは返信に置く運用がおすすめです。", build: buildX },
  threads: { label: "Threads投稿の下書き", note: "経験を少し長めに書き、最後は質問で終える型です。リンクは返信に置いてください。", build: buildThreads },
  ai: { label: "外部AIへの依頼文", note: "ChatGPTやClaudeなど普段使うAIに貼る依頼文です。捏造禁止の指示入り。貼る前に内容を確認してください。", build: buildAiPrompt },
  stock: { label: "投稿ストック用", note: "X用・Threads用・元ログをまとめたテキストです。投稿ストック管理などに貼って保管できます。", build: buildStock }
};

function sampleLogs() {
  var t = todayStr();
  var base = Date.now();
  return [
    normalizeLog({ date: t, did: "（サンプル）note記事の冒頭3行を書き直した", numbers: "作業25分、PVはまだ未確認", failure: "見出し案が10個出て選べなかった", insight: "結論を先に書くと手が止まらない", next: "明日、タイトルを3案に絞る", createdAt: base }),
    normalizeLog({ date: t, did: "（サンプル）投稿ストックを3件追加した", numbers: "ストック合計12件", failure: "", insight: "作業直後にメモするとネタが残る", next: "", createdAt: base + 1 })
  ];
}

/* ---------- ブラウザ側 ---------- */

function loadState() {
  try {
    var raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { logs: [], selected: [] };
    var parsed = JSON.parse(raw);
    var logs = (Array.isArray(parsed.logs) ? parsed.logs : []).map(normalizeLog).filter(Boolean);
    var ids = {};
    logs.forEach(function (l) { ids[l.id] = true; });
    var selected = (Array.isArray(parsed.selected) ? parsed.selected : []).filter(function (id) { return ids[id]; });
    return { logs: logs, selected: selected };
  } catch (e) {
    return { logs: [], selected: [] };
  }
}

function saveState(state) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* 保存失敗は黙って続行 */ }
}

function init() {
  var state = loadState();
  var currentTab = "note";
  var edited = false;

  var els = {
    form: document.getElementById("add-form"),
    date: document.getElementById("f-date"),
    did: document.getElementById("f-did"),
    numbers: document.getElementById("f-numbers"),
    failure: document.getElementById("f-failure"),
    insight: document.getElementById("f-insight"),
    next: document.getElementById("f-next"),
    addMessage: document.getElementById("add-message"),
    logList: document.getElementById("log-list"),
    logsEmpty: document.getElementById("logs-empty"),
    convertEmpty: document.getElementById("convert-empty"),
    convertArea: document.getElementById("convert-area"),
    tabNote: document.getElementById("tab-note"),
    output: document.getElementById("output"),
    charCount: document.getElementById("char-count"),
    copyMessage: document.getElementById("copy-message"),
    editor: document.getElementById("log-editor"),
    editForm: document.getElementById("log-form")
  };
  var editingId = null;

  els.date.value = todayStr();

  function selectedLogs() {
    var set = {};
    state.selected.forEach(function (id) { set[id] = true; });
    return state.logs.filter(function (l) { return set[l.id]; });
  }

  function renderOutput(force) {
    var logs = selectedLogs();
    var has = logs.length > 0;
    els.convertEmpty.hidden = has;
    els.convertArea.hidden = !has;
    if (!has) return;
    els.tabNote.textContent = BUILDERS[currentTab].note + "（選択中: " + logs.length + "件）";
    if (force || !edited) {
      els.output.value = BUILDERS[currentTab].build(logs);
      edited = false;
    }
    updateCount();
  }

  function updateCount() {
    var n = Array.from(els.output.value).length;
    var extra = currentTab === "x" ? (n > 140 ? "（Xの目安140字を超えています。削るか、長文投稿として使ってください）" : "（Xの目安140字以内です）") : "";
    els.charCount.textContent = n + "字" + extra;
  }

  function renderLogs() {
    var logs = sortLogs(state.logs);
    els.logsEmpty.hidden = logs.length > 0;
    els.logList.innerHTML = "";
    logs.forEach(function (log) {
      var row = document.createElement("div");
      row.className = "log-row";

      var checkLabel = document.createElement("label");
      checkLabel.className = "log-check";
      var check = document.createElement("input");
      check.type = "checkbox";
      check.checked = state.selected.indexOf(log.id) >= 0;
      check.setAttribute("aria-label", "このログを変換に使う");
      check.addEventListener("change", function () {
        if (check.checked) {
          if (state.selected.indexOf(log.id) < 0) state.selected.push(log.id);
        } else {
          state.selected = state.selected.filter(function (id) { return id !== log.id; });
        }
        edited = false;
        saveState(state);
        renderOutput(true);
      });
      checkLabel.appendChild(check);

      var body = document.createElement("div");
      body.className = "grow";
      var title = document.createElement("div");
      title.className = "l-title";
      title.textContent = log.did;
      var meta = document.createElement("div");
      meta.className = "l-meta";
      var metaParts = [log.date];
      if (log.numbers) metaParts.push("数字: " + log.numbers);
      if (log.failure) metaParts.push("つまずき: " + log.failure);
      if (log.insight) metaParts.push("気づき: " + log.insight);
      if (log.next) metaParts.push("次: " + log.next);
      meta.textContent = metaParts.join("／");
      body.appendChild(title);
      body.appendChild(meta);

      var editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.textContent = "編集";
      editBtn.addEventListener("click", function () { openEditor(log); });

      row.appendChild(checkLabel);
      row.appendChild(body);
      row.appendChild(editBtn);
      els.logList.appendChild(row);
    });
    renderOutput(false);
  }

  function openEditor(log) {
    editingId = log.id;
    document.getElementById("e-date").value = log.date;
    document.getElementById("e-did").value = log.did;
    document.getElementById("e-numbers").value = log.numbers;
    document.getElementById("e-failure").value = log.failure;
    document.getElementById("e-insight").value = log.insight;
    document.getElementById("e-next").value = log.next;
    if (typeof els.editor.showModal === "function") els.editor.showModal();
  }

  els.form.addEventListener("submit", function (ev) {
    ev.preventDefault();
    var log = normalizeLog({
      date: els.date.value,
      did: els.did.value,
      numbers: els.numbers.value,
      failure: els.failure.value,
      insight: els.insight.value,
      next: els.next.value
    });
    if (!log) return;
    state.logs.push(log);
    state.selected = [log.id];
    edited = false;
    saveState(state);
    els.did.value = ""; els.numbers.value = ""; els.failure.value = "";
    els.insight.value = ""; els.next.value = "";
    els.addMessage.textContent = "ログを追加し、変換の材料に選びました。下の型からコピーできます。";
    renderLogs();
    renderOutput(true);
  });

  document.querySelectorAll(".tab").forEach(function (tab) {
    tab.addEventListener("click", function () {
      currentTab = tab.getAttribute("data-tab");
      document.querySelectorAll(".tab").forEach(function (t) {
        t.setAttribute("aria-selected", t === tab ? "true" : "false");
        t.classList.toggle("active", t === tab);
      });
      edited = false;
      renderOutput(true);
    });
  });
  var firstTab = document.querySelector('.tab[data-tab="note"]');
  if (firstTab) firstTab.classList.add("active");

  els.output.addEventListener("input", function () { edited = true; updateCount(); });

  document.getElementById("btn-regenerate").addEventListener("click", function () {
    edited = false;
    renderOutput(true);
    els.copyMessage.textContent = "型に戻しました。";
  });

  document.getElementById("btn-copy").addEventListener("click", function () {
    var text = els.output.value;
    function done() { els.copyMessage.textContent = "コピーしました。貼る前に［ ］と数字を確認してください。"; }
    function fallback() {
      els.output.focus();
      els.output.select();
      try {
        if (document.execCommand("copy")) { done(); return; }
      } catch (e) { /* 下の案内へ */ }
      els.copyMessage.textContent = "自動コピーできませんでした。テキストを選択して手動でコピーしてください。";
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, fallback);
    } else {
      fallback();
    }
  });

  document.getElementById("btn-select-latest").addEventListener("click", function () {
    var logs = sortLogs(state.logs);
    state.selected = logs.length ? [logs[0].id] : [];
    edited = false;
    saveState(state);
    renderLogs();
    renderOutput(true);
  });

  document.getElementById("btn-clear-selection").addEventListener("click", function () {
    state.selected = [];
    edited = false;
    saveState(state);
    renderLogs();
  });

  document.getElementById("btn-sample").addEventListener("click", function () {
    var samples = sampleLogs();
    samples.forEach(function (s) { state.logs.push(s); });
    state.selected = samples.map(function (s) { return s.id; });
    edited = false;
    saveState(state);
    els.addMessage.textContent = "サンプル（架空の例）を2件入れました。不要になったら編集から削除してください。";
    renderLogs();
    renderOutput(true);
  });

  document.getElementById("btn-export-json").addEventListener("click", function () {
    var blob = new Blob([JSON.stringify({ logs: state.logs, selected: state.selected }, null, 2)], { type: "application/json" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "work-log-post-board-" + todayStr() + ".json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  });

  document.getElementById("file-import").addEventListener("change", function (ev) {
    var file = ev.target.files && ev.target.files[0];
    ev.target.value = "";
    if (!file) return;
    file.text().then(function (text) {
      var parsed = JSON.parse(text);
      var logs = (Array.isArray(parsed.logs) ? parsed.logs : []).map(normalizeLog).filter(Boolean);
      if (!logs.length) throw new Error("empty");
      state.logs = logs;
      var ids = {};
      logs.forEach(function (l) { ids[l.id] = true; });
      state.selected = (Array.isArray(parsed.selected) ? parsed.selected : []).filter(function (id) { return ids[id]; });
      edited = false;
      saveState(state);
      els.addMessage.textContent = "JSONを読み込みました（" + logs.length + "件）。以前のログは置き換えられました。";
      renderLogs();
      renderOutput(true);
    }).catch(function () {
      els.addMessage.textContent = "読み込めませんでした。このツールで書き出したJSONを選んでください。";
    });
  });

  els.editForm.addEventListener("submit", function () {
    var log = state.logs.filter(function (l) { return l.id === editingId; })[0];
    if (!log) return;
    var updated = normalizeLog({
      id: log.id,
      createdAt: log.createdAt,
      date: document.getElementById("e-date").value,
      did: document.getElementById("e-did").value,
      numbers: document.getElementById("e-numbers").value,
      failure: document.getElementById("e-failure").value,
      insight: document.getElementById("e-insight").value,
      next: document.getElementById("e-next").value
    });
    if (!updated) return;
    state.logs = state.logs.map(function (l) { return l.id === editingId ? updated : l; });
    edited = false;
    saveState(state);
    renderLogs();
    renderOutput(true);
  });

  document.getElementById("e-delete").addEventListener("click", function () {
    state.logs = state.logs.filter(function (l) { return l.id !== editingId; });
    state.selected = state.selected.filter(function (id) { return id !== editingId; });
    edited = false;
    saveState(state);
    els.editor.close();
    renderLogs();
    renderOutput(true);
  });

  document.querySelectorAll("[data-close]").forEach(function (btn) {
    btn.addEventListener("click", function () { els.editor.close(); });
  });

  renderLogs();
}

if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", init);
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    normalizeLog: normalizeLog,
    sortLogs: sortLogs,
    buildNote: buildNote,
    buildX: buildX,
    buildThreads: buildThreads,
    buildAiPrompt: buildAiPrompt,
    buildStock: buildStock,
    sampleLogs: sampleLogs
  };
}
