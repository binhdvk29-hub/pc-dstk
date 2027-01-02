---
name: build-windows-exe
description: Code, cấu hình electron-builder và build file .exe qua GitHub Actions hoặc local.
---

# Quy trình Build Windows (.exe)
- Kiểm tra `package.json` mục `build` (`electron-builder`). Không dùng macro không tồn tại như `${target}` trong `artifactName`; dùng `${productName}-${version}-${arch}.${ext}`.
- Local: Kiểm tra `node -v` và `npm -v` trước khi chạy lệnh.
- GitHub Actions: Dùng `windows-latest`, chạy `npm ci` rồi `npx electron-builder --win --publish always` với `GH_TOKEN` và quyền `contents: write`.
