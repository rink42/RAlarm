# 鬧鐘 PWA

這是一個可安裝的 PWA 鬧鐘，支援：

- 鬧鐘清單
- 取消後 5 分鐘再響
- 關閉停止響鈴
- 每個鬧鐘可選系統預設音與多個 mp3
- 每次響鈴時隨機挑選聲音

## 本機執行

直接用靜態伺服器開啟即可，例如：

```powershell
python -m http.server 4173 -d .
```

然後開啟：

- `http://127.0.0.1:4173`

## 一鍵部署到 GitHub

先在目前終端機設定 GitHub token：

```powershell
$env:GITHUB_TOKEN="你的新 token"
```

再執行：

```powershell
.\deploy.ps1 -RepoName "你的 repo 名稱" -UsePages
```

如果你的 Pages 需要其他分支，也可以指定：

```powershell
.\deploy.ps1 -RepoName "你的 repo 名稱" -Branch "main" -UsePages
```

## 注意

- 不要把 token 寫進檔案
- token 請用你自己的新 token
- 這個專案是純前端 PWA，GitHub Pages 可以直接部署
