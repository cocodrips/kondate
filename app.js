import { CATEGORIES, STORAGE_KEY, arrange, initialState, newDish, parseState, setStatus, statusOf, toggleSelect, useUp } from "./logic.js";

const board = document.getElementById("board");
const banner = document.getElementById("banner");
const tools = document.getElementById("tools");
const editButton = document.getElementById("edit");

let state = null;
let editing = false;

function save() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function el(tag, { dataset = {}, ...props } = {}, children = []) {
  const node = Object.assign(document.createElement(tag), props);
  for (const [k, v] of Object.entries(dataset)) node.dataset[k] = v;
  node.append(...children);
  return node;
}

function updateDish(id, fn) {
  state.dishes = state.dishes.map((d) => (d.id === id ? fn(d) : d));
  save();
  render();
}

// ---- 元に戻す（直前の1件だけ。保存はしない） ----

const STATUS = [
  ["today", "今日"],
  ["stock", "在庫"],
  ["none", "なし"],
];
const STATUS_LABEL = { today: "今日つくる", stock: "在庫あり", none: "在庫なし" };
const undoBar = document.getElementById("undo-bar");
const undoText = document.getElementById("undo-text");
let lastAction = null;
let undoTimer = null;

function hideUndo() {
  lastAction = null;
  undoBar.hidden = true;
  clearTimeout(undoTimer);
}

/** 1回の操作：変更前を覚えてから更新し、元に戻すバーを出す */
function act1(id, fn, label) {
  const before = state.dishes.find((d) => d.id === id);
  if (!before) return;
  updateDish(id, fn);
  const after = state.dishes.find((d) => d.id === id);
  const was = statusOf(before, Date.now());
  const now = statusOf(after, Date.now());
  lastAction = { id, before };
  undoText.textContent = label ? `${after.name} → ${label}` : was === "today" && now !== "today" ? `${after.name}：取り消し` : `${after.name} → ${STATUS_LABEL[now]}`;
  undoBar.hidden = false;
  clearTimeout(undoTimer);
  undoTimer = setTimeout(hideUndo, 8000);
}

document.getElementById("undo").addEventListener("click", () => {
  if (!lastAction) return;
  const { id, before } = lastAction;
  hideUndo();
  updateDish(id, () => before);
});

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    window.prompt("この内容をコピーしてください", text);
    return false;
  }
}

// ---- 描画 ----

function itemRow(dish, status) {
  const name = el("button", { type: "button", className: "name", textContent: dish.name, dataset: { act: "select", id: dish.id } });
  if (status === "today") {
    return el("li", { className: "item sel" }, [
      name,
      el("button", { type: "button", className: "done", textContent: "✓", ariaLabel: "作った（在庫ありへ）", dataset: { act: "done", id: dish.id } }),
    ]);
  }
  if (status === "none") return el("li", { className: "item" }, [name]);
  return el("li", { className: "item" }, [
    name,
    el("button", { type: "button", className: "used", textContent: "✕", ariaLabel: "使い切った", dataset: { act: "used", id: dish.id } }),
  ]);
}

// 左右＝主菜｜副菜、上下＝今日つくる／在庫あり／在庫なし。段の高さを左右でそろえる
const TIERS = [
  ["today", "今日つくる", "selected"],
  ["stock", "在庫あり", "frozen"],
  ["none", "在庫なし", "fresh"],
];

function viewGrid(now) {
  const lists = CATEGORIES.map(({ key }) => arrange(state.dishes, key, now));
  const cells = CATEGORIES.map(({ label }) => el("h2", { textContent: label }));
  for (const [status, label, field] of TIERS) {
    cells.push(el("div", { className: `tier ${status}`, textContent: label }));
    for (const l of lists) cells.push(el("ul", { className: "cell" }, l[field].map((d) => itemRow(d, status))));
  }
  return cells;
}

function statusButtons(d, now) {
  const cur = statusOf(d, now);
  return el(
    "div",
    { className: "status" },
    STATUS.map(([key, label]) =>
      el("button", { type: "button", textContent: label, ariaPressed: String(cur === key), dataset: { act: "status", status: key, id: d.id } }),
    ),
  );
}

function editColumn(category, now) {
  const { selected, frozen, fresh } = arrange(state.dishes, category, now);
  const list = el("ul");
  for (const d of [...selected, ...frozen, ...fresh]) {
    list.append(
      el("li", { className: "edit-row" }, [
        el("input", { value: d.name, ariaLabel: "料理名", dataset: { act: "rename", id: d.id } }),
        statusButtons(d, now),
        el("button", { type: "button", className: "del", textContent: "×", ariaLabel: "削除", dataset: { act: "delete", id: d.id } }),
      ]),
    );
  }
  list.append(
    el("li", { className: "edit-row add" }, [
      el("input", { placeholder: "＋ 追加", enterKeyHint: "done", ariaLabel: "料理を追加", dataset: { act: "add", category } }),
    ]),
  );
  return list;
}

function render() {
  if (!state) return;
  const now = Date.now();
  board.replaceChildren(
    ...(editing
      ? CATEGORIES.map(({ key, label }) => el("section", { className: "col" }, [el("h2", { textContent: label }), editColumn(key, now)]))
      : viewGrid(now)),
  );
  tools.hidden = !editing;
  editButton.setAttribute("aria-pressed", String(editing));
}

// ---- 操作 ----

board.addEventListener("click", (e) => {
  const target = e.target.closest("[data-act]");
  if (!target) return;
  const { act, id } = target.dataset;
  if (act === "select") act1(id, (d) => toggleSelect(d, Date.now()));
  if (act === "used") act1(id, useUp);
  if (act === "done") act1(id, (d) => setStatus(d, "stock", Date.now()), "在庫あり");
  if (act === "status") {
    const dish = state.dishes.find((d) => d.id === id);
    if (dish) {
      Object.assign(dish, setStatus(dish, target.dataset.status, Date.now()));
      save();
      // 名前の入力欄を消さないよう、ボタンの表示だけ更新する
      for (const b of target.parentElement.children) b.ariaPressed = String(b === target);
    }
  }
  if (act === "delete") {
    const dish = state.dishes.find((d) => d.id === id);
    if (dish && window.confirm(`「${dish.name}」を削除しますか？`)) {
      state.dishes = state.dishes.filter((d) => d.id !== id);
      save();
      render();
    }
  }
});

board.addEventListener("change", (e) => {
  const input = e.target;
  const { act, id, category } = input.dataset;
  const name = input.value.trim();
  if (act === "rename") {
    const dish = state.dishes.find((d) => d.id === id);
    if (!dish) return;
    if (!name) {
      input.value = dish.name; // 空にしたら元に戻す
      return;
    }
    // 再描画しない（次にタップした入力欄が消えてしまうため）
    dish.name = name;
    save();
  }
  if (act === "add" && name) {
    state.dishes = [...state.dishes, newDish(category, name)];
    save();
    render();
    // 続けて追加できるよう、同じ列の追加欄に戻す
    board.querySelector(`input[data-act="add"][data-category="${category}"]`)?.focus();
  }
});

board.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && e.target.matches("input") && !e.isComposing) e.target.blur();
});

editButton.addEventListener("click", () => {
  if (!state) return;
  editing = !editing;
  hideUndo();
  render();
});

document.getElementById("export").addEventListener("click", async () => {
  if (await copyText(JSON.stringify(state))) window.alert("データをコピーしました");
});

document.getElementById("import").addEventListener("click", () => {
  const text = window.prompt("書き出したデータを貼り付けてください");
  if (!text) return;
  const r = parseState(text);
  if (!r.ok) return window.alert(`読み込めませんでした（${r.error}）`);
  if (!window.confirm(`今のデータを、貼り付けた ${r.state.dishes.length} 品で置き換えますか？`)) return;
  state = r.state;
  save();
  render();
});

// 12時間たった強調を自動で戻す（編集中は入力が消えないよう再描画しない）
setInterval(() => !editing && render(), 60 * 1000);
document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && !editing && render());

// ---- 起動 ----

function showBroken(raw, error) {
  banner.hidden = false;
  banner.replaceChildren(
    el("div", { textContent: `保存データを読み込めませんでした（${error}）。データはまだ消していません。` }),
    el("button", { type: "button", textContent: "壊れたデータをコピー", onclick: () => copyText(raw) }),
    el("button", {
      type: "button",
      textContent: "初期データでやり直す",
      onclick: () => {
        if (!window.confirm("保存データを捨てて、初期データでやり直しますか？")) return;
        state = initialState();
        save();
        banner.hidden = true;
        render();
      },
    }),
  );
}

const raw = localStorage.getItem(STORAGE_KEY);
const loaded = parseState(raw);
if (loaded.ok) {
  state = loaded.state;
  if (raw == null) save();
  render();
} else {
  showBroken(raw, loaded.error);
}

if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js");
