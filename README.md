# 💎 VIP Tracker

A self-contained, static VIP deposit & ReDep tracking dashboard. No frameworks, no build step — just HTML, CSS and vanilla JavaScript. Perfect for GitHub Pages hosting with a custom domain.

## ✨ Features

- **Smart assignment parser** — paste your raw monthly assignment message (region headers, `—> Book (ON) - Budget <—` headers, NEW VIP amounts/ranges, ReDep rules, PAUSED books) and it builds the tracker automatically. Emoji and formatting noise are stripped.
- **Interactive tracker grid** — rows are VIPs/clients, columns are books. Cells show deposit amounts: **red = pending**, **green = done**. Click to toggle. Click the `＋` in an empty cell to assign a VIP to another book.
- **Region tabs** — All / Ontario / Alberta.
- **ReDep tracking** — each VIP row expands (🔄 button) into ReDep chips you can toggle individually, add or remove.
- **Progress dashboard** — overall % ring, VIP deposit and ReDep counters with money totals, per-book progress bars, end-of-month deadline countdown.
- **Book instructions panel** — parsed budget types, ReDep rules and special notes per book.
- **Month selector** — every month keeps its own independent data; flip back to review past months.
- **Search, filters & bulk actions** — search VIPs/books, filter pending/done/priority, mark a whole book done/pending in one click.
- **Priority flags, renaming & notes** — star VIPs, click a name to rename it to the real client, right-click a cell for a per-cell note, 💬 for a per-VIP note.
- **📝 To-Do digest view** — per book: the **exact dollar amounts still to send** (click a chip to mark it sent), $ sent vs $ left totals, VIPs still needing ReDeps, VIPs missing signups. **⧉ Copy digest** exports the whole to-do list as plain text.
- **🔗 Signup tracker** — per-VIP-per-book signup status (❌ Not signed up → ✉️ Link sent → ✅ Signed up). Pick a book and instantly see who still needs a signup link. Store the signup/referral URL per book and copy it in one click. Signup dots also show in the grid — **Shift+click any cell** to cycle a VIP's status.
- **⧉ Copy remaining amounts** — the `⧉ left` button in each book column header (and `⧉ copy` in To-Do) copies the unsent amounts for that book straight to your clipboard.
- **↩ Undo** — every change (toggles, bulk actions, deletes, parses) can be undone with **Ctrl+Z** or the Undo button. Fail-safe against misclicks.
- **Sorting & sticky column** — sort by name, pending-first, priority or amount; the VIP name column stays pinned while you scroll across books.
- **Keyboard shortcuts** — `/` search · `G` grid · `T` to-do · `S` signups · `1/2/3` regions · `P` paste assignments · `Ctrl+Z` undo · `Esc` close.
- **localStorage persistence** — everything is saved in your browser automatically. **Export/Import JSON** for backups or moving between devices (old backups migrate automatically).

## 🚀 Deploy to GitHub Pages

1. **Create a repository** on GitHub (e.g. `vip-tracker`).
2. **Push these files** to the repo root:
   ```bash
   git init
   git add .
   git commit -m "VIP Tracker"
   git branch -M main
   git remote add origin https://github.com/<your-username>/vip-tracker.git
   git push -u origin main
   ```
3. In the repo, go to **Settings → Pages**:
   - Source: **Deploy from a branch**
   - Branch: **main**, folder **/(root)** → Save.
4. Your site goes live at `https://<your-username>.github.io/vip-tracker/` within a minute or two.

### Custom domain

1. In **Settings → Pages → Custom domain**, enter your domain (e.g. `tracker.yourdomain.com`) and save — GitHub creates a `CNAME` file in the repo.
2. At your DNS provider, add a **CNAME record** pointing `tracker` (or your chosen subdomain) to `<your-username>.github.io`.
   - For an apex domain (`yourdomain.com`), add **A records** to GitHub Pages IPs: `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`.
3. Wait for DNS to propagate, then tick **Enforce HTTPS**.

## 📋 Using the tracker

1. Click **📋 Paste Assignments** and drop in the raw message you received, e.g.:
   ```
   ONTARIO

   —> MGM-S (ON) - Extended + Direct <—
   New VIPs - Direct: $2000, $2286, $2400, $2500, $2888
   ReDeps - Direct: Each of them get 2-3 ReDeps of $1200 - $1800 ($1500 avg)

   —> DraftKings-CTM (ON) - Direct Only <—
   NEW: $2,650, $2,480, $2,315
   ```
2. Hit **⚡ Parse & Preview**, check the breakdown, then **✔ Add to tracker**.
3. Work through the grid: click cells as you complete deposits, expand rows to tick off ReDeps.
4. **Export** a JSON backup regularly (data lives in the browser's localStorage — clearing site data clears the tracker).

> ⚠️ **Note:** data is stored per-browser via localStorage. Use Export/Import to move data between devices or as a backup.

## 📁 Structure

```
├── index.html        # Single-page app shell
├── css/styles.css    # Dark glassmorphism theme
└── js/
    ├── parser.js     # Raw assignment text → structured data
    ├── storage.js    # localStorage, months, export/import
    └── app.js        # Grid, dashboard, tabs, ReDeps, filters
```

No dependencies, no build. Open `index.html` locally and it just works.
