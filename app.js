import { CATEGORIES, STORAGE_KEY, arrange, initialState, newDish, parseState, toggleSelect } from "./logic.js";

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

function itemRow(dish, selected) {
  const name = el("button", { type: "button", className: "name", textContent: dish.name, dataset: { act: "select", id: dish.id } });
  // 今日つくる料理には冷凍の印を出さない（12時間後に「冷凍あり」へ移る）
  if (selected) return el("li", { className: "item sel" }, [name]);
  return el("li", { className: "item" }, [
    name,
    el("button", {
      type: "button",
      className: "frz",
      textContent: dish.frozen ? "❄\uFE0E" : "○",
      ariaLabel: dish.frozen ? "冷凍あり" : "冷凍なし",
      ariaPressed: String(dish.frozen),
      dataset: { act: "frozen", id: dish.id },
    }),
  ]);
}

function viewColumn(category, now) {
  const { selected, frozen, fresh } = arrange(state.dishes, category, now);
  const list = el("ul");
  if (selected.length) list.append(el("li", { className: "group today", textContent: "今日つくる" }));
  for (const d of selected) list.append(itemRow(d, true));
  if (frozen.length) list.append(el("li", { className: "group frozen", textContent: "❄\uFE0E 冷凍あり" }));
  for (const d of frozen) list.append(itemRow(d, false));
  if (fresh.length) list.append(el("li", { className: "group", textContent: "冷凍なし" }));
  for (const d of fresh) list.append(itemRow(d, false));
  return list;
}

function editColumn(category, now) {
  const { selected, frozen, fresh } = arrange(state.dishes, category, now);
  const list = el("ul");
  for (const d of [...selected, ...frozen, ...fresh]) {
    list.append(
      el("li", { className: "edit-row" }, [
        el("input", { value: d.name, ariaLabel: "料理名", dataset: { act: "rename", id: d.id } }),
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
    ...CATEGORIES.map(({ key, label }) =>
      el("section", { className: "col" }, [el("h2", { textContent: label }), editing ? editColumn(key, now) : viewColumn(key, now)]),
    ),
  );
  tools.hidden = !editing;
  editButton.setAttribute("aria-pressed", String(editing));
}

// ---- 操作 ----

board.addEventListener("click", (e) => {
  const target = e.target.closest("[data-act]");
  if (!target) return;
  const { act, id } = target.dataset;
  if (act === "select") updateDish(id, (d) => toggleSelect(d, Date.now()));
  if (act === "frozen") updateDish(id, (d) => ({ ...d, frozen: !d.frozen }));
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
