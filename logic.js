// 画面に依存しない純粋関数（node --test でテストする）

export const STORAGE_KEY = "kondate.v1";
export const HIGHLIGHT_MS = 12 * 60 * 60 * 1000;
export const CATEGORIES = [
  { key: "main", label: "主菜" },
  { key: "side", label: "副菜" },
];

const INITIAL = [
  ["main", "唐揚げ"],
  ["main", "ハンバーグ"],
  ["side", "ポテトサラダ"],
  ["side", "ほうれん草のおひたし"],
];

export function newId() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function newDish(category, name) {
  return { id: newId(), name, category, frozen: false, lastSelectedAt: null, undo: null };
}

export function initialState() {
  return { version: 1, dishes: INITIAL.map(([category, name]) => newDish(category, name)) };
}

/** 選択から12時間未満なら強調表示 */
export function isHighlighted(dish, now) {
  return dish.lastSelectedAt != null && now - dish.lastSelectedAt < HIGHLIGHT_MS;
}

// 未選択（null）は一番古い扱い。同じなら元の登録順（Array.prototype.sort は安定）
const byOldest = (a, b) => (a.lastSelectedAt ?? 0) - (b.lastSelectedAt ?? 0);

/** カテゴリ内を「選択中 → 冷凍あり → 冷凍なし」に分ける */
export function arrange(dishes, category, now) {
  const list = dishes.filter((d) => d.category === category);
  const selected = list.filter((d) => isHighlighted(d, now)).sort((a, b) => b.lastSelectedAt - a.lastSelectedAt);
  const rest = list.filter((d) => !isHighlighted(d, now));
  return {
    selected,
    frozen: rest.filter((d) => d.frozen).sort(byOldest),
    fresh: rest.filter((d) => !d.frozen).sort(byOldest),
  };
}

/**
 * 行のタップ。選択中でなければ選択（日時を今に・冷凍ありに）、
 * 選択中ならもう一度のタップで選択前の状態に戻す。
 */
export function toggleSelect(dish, now) {
  if (isHighlighted(dish, now)) {
    const prev = dish.undo ?? { lastSelectedAt: null, frozen: dish.frozen };
    return { ...dish, lastSelectedAt: prev.lastSelectedAt, frozen: prev.frozen, undo: null };
  }
  return {
    ...dish,
    lastSelectedAt: now,
    frozen: true,
    undo: { lastSelectedAt: dish.lastSelectedAt, frozen: dish.frozen },
  };
}

function isValidDish(d) {
  return (
    d &&
    typeof d.id === "string" &&
    typeof d.name === "string" &&
    (d.category === "main" || d.category === "side") &&
    typeof d.frozen === "boolean" &&
    (d.lastSelectedAt === null || typeof d.lastSelectedAt === "number")
  );
}

/**
 * localStorage の文字列を読む。未保存（null）なら初期データ。
 * 壊れていたら ok:false を返し、呼び出し側は上書きせずに知らせる（データを消さないため）。
 */
export function parseState(raw) {
  if (raw == null) return { ok: true, state: initialState() };
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return { ok: false, error: "JSON として読めません" };
  }
  if (!data || data.version !== 1 || !Array.isArray(data.dishes)) {
    return { ok: false, error: "形式が違います" };
  }
  if (!data.dishes.every(isValidDish)) return { ok: false, error: "料理のデータが壊れています" };
  return {
    ok: true,
    state: { version: 1, dishes: data.dishes.map((d) => ({ ...d, undo: d.undo ?? null })) },
  };
}

/** 在庫ありの ✗：使い切った → 在庫なし */
export function useUp(dish) {
  return { ...dish, frozen: false, undo: null };
}

/**
 * 編集モードで状態を直接選ぶ。today / stock / none
 * 今日を外すときは lastSelectedAt を12時間前にずらす（並び順をなるべく変えない）。
 */
export function setStatus(dish, status, now) {
  if (status === "today") {
    if (isHighlighted(dish, now)) return { ...dish, frozen: true };
    return { ...dish, lastSelectedAt: now, frozen: true, undo: { lastSelectedAt: dish.lastSelectedAt, frozen: dish.frozen } };
  }
  const lastSelectedAt = isHighlighted(dish, now) ? now - HIGHLIGHT_MS : dish.lastSelectedAt;
  return { ...dish, lastSelectedAt, frozen: status === "stock", undo: null };
}

export function statusOf(dish, now) {
  if (isHighlighted(dish, now)) return "today";
  return dish.frozen ? "stock" : "none";
}
