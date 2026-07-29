# ConnectHub

ConnectHub là ứng dụng mạng xã hội full-stack dùng React 18, Express, Prisma,
SQLite và Socket.IO. Phiên bản local này không cần Docker và không cần cài
PostgreSQL.

## Chạy ứng dụng

Yêu cầu duy nhất: Node.js 20 trở lên và npm.

Lần đầu chạy, mở PowerShell thứ nhất:

```powershell
cd D:\project\facebook\server
npm install
npm start
```

`npm start` tự động:

- tạo database SQLite tại `server\prisma\dev.db`;
- đồng bộ cấu trúc database;
- tạo dữ liệu demo nếu database đang trống;
- chạy API tại `http://localhost:4000`.

Mở PowerShell thứ hai:

```powershell
cd D:\project\facebook\client
npm install
npm run dev
```

Mở `http://localhost:5173` để sử dụng.

Từ lần chạy sau chỉ cần:

```powershell
# Terminal 1
cd D:\project\facebook\server
npm start

# Terminal 2
cd D:\project\facebook\client
npm run dev
```

## Tài khoản demo

| Quyền | Email | Mật khẩu |
| --- | --- | --- |
| Người dùng | `minhanh@connecthub.vn` | `Demo@123` |
| Quản trị | `admin@connecthub.vn` | `Demo@123` |

Trang quản trị: `http://localhost:5173/admin`.

## Dữ liệu và cấu hình

- Dữ liệu nằm trong `server\prisma\dev.db` và không mất khi khởi động lại.
- Các giá trị local đã có mặc định an toàn cho môi trường phát triển.
- Có thể chỉnh cổng, JWT, Cloudinary hoặc SMTP trong `server\.env`.
- Nếu cấu hình Cloudinary để trống, file upload được lưu tại `server\uploads`.
- Khi triển khai production, phải thay JWT secret và dùng dịch vụ database,
  lưu trữ file, email phù hợp.

## Lệnh hữu ích

```powershell
cd server
npm run dev      # chạy server với tự động reload
npm test
npm run build

cd ..\client
npm run build
```

Endpoint kiểm tra server:
`http://localhost:4000/api/health`.
