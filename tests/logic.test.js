import assert from "node:assert/strict";
import { test } from "node:test";
import { HIGHLIGHT_MS, arrange, initialState, isHighlighted, newDish, parseState, setStatus, statusOf, toggleSelect, useUp } from "../logic.js";

const NOW = Date.UTC(2026, 11, 22, 12, 0, 0);
const HOUR = 60 * 60 * 1000;

function dish(name, props = {}) {
  return { ...newDish(props.category ?? "main", name), ...props };
}
const names = (list) => list.map((d) => d.name);

test("並び順：選択中 → 冷凍あり → 冷凍なし、各グループは古い順・未選択が先頭", () => {
  const dishes = [
    dish("A", { frozen: true, lastSelectedAt: NOW - 48 * HOUR }),
    dish("B", { frozen: true, lastSelectedAt: null }),
    dish("C", { frozen: false, lastSelectedAt: NOW - 24 * HOUR }),
    dish("D", { frozen: false, lastSelectedAt: NOW - 72 * HOUR }),
    dish("E", { frozen: true, lastSelectedAt: NOW - 1 * HOUR }),
    dish("F", { frozen: true, lastSelectedAt: NOW - 2 * HOUR }),
    dish("副", { category: "side" }),
  ];
  const r = arrange(dishes, "main", NOW);
  assert.deepEqual(names(r.selected), ["E", "F"]);
  assert.deepEqual(names(r.frozen), ["B", "A"]);
  assert.deepEqual(names(r.fresh), ["D", "C"]);
  assert.deepEqual(names(arrange(dishes, "side", NOW).fresh), ["副"]);
});

test("未選択どうしは登録順のまま", () => {
  const r = arrange([dish("1"), dish("2"), dish("3")], "main", NOW);
  assert.deepEqual(names(r.fresh), ["1", "2", "3"]);
});

test("ちょうど12時間で強調が外れる", () => {
  assert.equal(isHighlighted(dish("x", { lastSelectedAt: NOW - HIGHLIGHT_MS + 1 }), NOW), true);
  assert.equal(isHighlighted(dish("x", { lastSelectedAt: NOW - HIGHLIGHT_MS }), NOW), false);
  assert.equal(isHighlighted(dish("x", { lastSelectedAt: null }), NOW), false);
});

test("選択すると日時が今になり冷凍ありになる", () => {
  const before = dish("x", { frozen: false, lastSelectedAt: NOW - 50 * HOUR });
  const after = toggleSelect(before, NOW);
  assert.equal(after.lastSelectedAt, NOW);
  assert.equal(after.frozen, true);
  assert.deepEqual(after.undo, { lastSelectedAt: NOW - 50 * HOUR, frozen: false });
});

test("選択中にもう一度タップすると選択前に戻る", () => {
  const before = dish("x", { frozen: false, lastSelectedAt: null });
  const selected = toggleSelect(before, NOW);
  const undone = toggleSelect(selected, NOW + 5 * 60 * 1000);
  assert.equal(undone.lastSelectedAt, null);
  assert.equal(undone.frozen, false);
  assert.equal(undone.undo, null);
});

test("12時間たった後のタップは取り消しではなく新しい選択", () => {
  const selected = toggleSelect(dish("x"), NOW);
  const again = toggleSelect(selected, NOW + HIGHLIGHT_MS);
  assert.equal(again.lastSelectedAt, NOW + HIGHLIGHT_MS);
  assert.equal(again.frozen, true);
});

test("parseState：未保存なら初期データ", () => {
  const r = parseState(null);
  assert.equal(r.ok, true);
  assert.deepEqual(
    r.state.dishes.map((d) => `${d.category}:${d.name}`),
    ["main:唐揚げ", "main:ハンバーグ", "side:ポテトサラダ", "side:ほうれん草のおひたし"],
  );
});

test("parseState：保存した内容を読み戻せる", () => {
  const state = initialState();
  const r = parseState(JSON.stringify(state));
  assert.equal(r.ok, true);
  assert.deepEqual(r.state, state);
});

test("parseState：壊れていたら ok:false（初期データで上書きしない）", () => {
  assert.equal(parseState("{broken").ok, false);
  assert.equal(parseState(JSON.stringify({ version: 2, dishes: [] })).ok, false);
  assert.equal(parseState(JSON.stringify({ version: 1, dishes: [{ name: "x" }] })).ok, false);
});

test("✗（使い切った）で在庫なしになる", () => {
  const d = useUp(dish("x", { frozen: true, lastSelectedAt: NOW - 48 * HOUR }));
  assert.equal(d.frozen, false);
  assert.equal(d.lastSelectedAt, NOW - 48 * HOUR);
  assert.equal(statusOf(d, NOW), "none");
});

test("編集モードで状態を直接選べる", () => {
  const base = dish("x", { frozen: false, lastSelectedAt: NOW - 48 * HOUR });
  const today = setStatus(base, "today", NOW);
  assert.equal(statusOf(today, NOW), "today");
  const stock = setStatus(today, "stock", NOW);
  assert.equal(statusOf(stock, NOW), "stock");
  assert.equal(stock.lastSelectedAt, NOW - HIGHLIGHT_MS);
  assert.equal(statusOf(setStatus(stock, "none", NOW), NOW), "none");
  assert.equal(setStatus(base, "stock", NOW).lastSelectedAt, NOW - 48 * HOUR);
});
