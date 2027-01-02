# Võ Lâm Idle Manager PC (`volam-idle-pc` / `PC Volam duckdns`)

Ứng dụng Desktop Windows bằng **Electron** (`^32.2.5`) quản lý 1–8 tab tài khoản cách ly phiên và chạy **AutoPilot v622** cho webgame `https://volamidle.vn/` (hiện tại `version = 1.0.23`, `appId = com.binhdvk29.volamidle.pc`).

## Cấu trúc chính
- `src/main/main.js`: Tiến trình Electron Main, quản lý cửa sổ, phiên `persist:tab_0..7` và `electron-updater` (GitHub Releases `binhdvk29-hub/volam-idle-pc`).
- `src/`: Mã nguồn renderer, quản lý đa tab, tài khoản JSON (`accounts.sample.json`), AutoPilot & Stealth Mode.
- `assets/`: Tài nguyên & biểu tượng (`assets/icon.ico`).
- `dist/`: Thư mục đầu ra bản cài NSIS / Portable `.exe`.
- `.github/`: Workflow build & phát hành tự động trên `windows-latest`.

## Lệnh chạy & build (PowerShell)
- Cài phụ thuộc: `npm install`
- Chạy thử local: `npm start` (`electron .`)
- Build `.exe` local (NSIS + Portable x64): `npm run dist`
- Phát hành bản mới: tăng `version` trong `package.json`, tạo tag `git tag v<version>` và push (chỉ push khi được người dùng duyệt).

## Quy ước quan trọng
- Giữ nguyên cơ chế cách ly `<webview partition="persist:tab_N">` để tránh trùng Cookie `volam_session` và lỗi `409`.
- Tự động đăng nhập `#accountGate` phải dừng khi gặp cảnh báo sai mật khẩu / rate limit để tránh HTTP 429.
- Không commit `node_modules/`, tệp tài khoản thật, hay file `.exe` build tạm trong `dist/`.
