# 献立

主菜・副菜から「最近作っていないもの」を選ぶための、スマホ用の小さな献立アプリ。
https://kondate.ku-mu.com/

- 料理をタップすると選択（先頭に移動・色付き・冷凍ありになる）。12時間たつと元の並びに戻る
- 色付きの料理をもう一度タップすると取り消し
- 右端の ❄ / ○ で冷凍ストックの有無を切り替え
- ✎ で料理の追加・名前の変更・削除、データの書き出し・読み込み

データはその端末のブラウザ（localStorage）にだけ保存される。

## 開発

ビルドなしの HTML/CSS/JS。GitHub Pages（main ブランチ直下）で配信。

```sh
npm test          # node --test（logic.js の並び替え・選択・読み込み）
npm run serve     # http://localhost:8080
node scripts/make-icons.js   # アイコンの再生成
```

ファイルを変えたら `sw.js` の `CACHE` の番号を上げる（上げないとスマホに古い版が残る）。
