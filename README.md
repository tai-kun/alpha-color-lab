# Alpha Color Lab

背景色の上で指定した色に見える、アルファ付き CSS カラーを作成する Web アプリです。

入力欄には 1 行 1 色で入力できるほか、文章中に含まれる `#hex`、`rgb()`、`hsl()` などの明示的な色コードも検出できます。`black` や `red` などの色名は変換対象にしません。色の解析には [`color`](https://www.npmjs.com/package/color) を使用しています。

「最新の設定を保存」をオンにすると、背景色・アルファ値・入力テキストをブラウザのローカルストレージに保存し、次回アクセス時に復元します。

表示言語はブラウザの言語設定から日本語または英語を自動選択します。ヘッダーの言語選択から手動で変更することもできます。

## 開発

このプロジェクトは [mise](https://mise.jdx.dev/) で Node.js と pnpm のバージョンを管理しています。

```sh
mise trust
mise install
pnpm install
pnpm dev
```

本番ビルドの確認:

```sh
pnpm build
pnpm preview
```

## GitHub Pages

`main` ブランチへ push すると `.github/workflows/deploy.yml` がビルドと GitHub Pages へのデプロイを行います。リポジトリの Settings > Pages で、Source に **GitHub Actions** を選択してください。
