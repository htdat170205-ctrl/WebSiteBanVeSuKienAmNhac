# 🎵 DKAL TICKET - Website Bán Vé Sự Kiện Âm Nhạc Theo Khu Vực Tích Hợp Chatbot AI

Dự án môn **Quản lý dự án Công nghệ thông tin** (Nhóm **DKAL**: **Đ**ạt • **K**hoa • **A**nh • **L**ộc).

---

## 📌 M1 (Sprint 1: 30/11 - 04/12): Khởi động dự án, khảo sát nghiệp vụ & Giao diện Trang chủ

### 1. Bảng ánh xạ các công việc trên Jira đã hoàn thành trong source code này:

| Mã Jira | Mã WBS | Tên công việc trên Jira | File triển khai trong dự án |
| :--- | :---: | :--- | :--- |
| **`DKAL-9`** | `1.2` | Xem trang chủ & sự kiện nổi bật | `src/App.jsx` |
| **`DKAL-25`** | `1.1` | Thiết kế UI trang chủ & bộ lọc khu vực | `src/App.jsx`, `src/index.css` |
| **`DKAL-32`** | `[1.1.1]` | Thiết kế Moodboard, phong cách giao diện sự kiện âm nhạc & sơ đồ sân khấu (Zone Map) | `src/App.jsx` (Modal Zone Map) |
| **`DKAL-33`** | `[1.1.2]` | Xây dựng sơ đồ trang (Sitemap) và luồng đặt vé, check-in QR của người dùng | `README.md` (Mục 2 bên dưới) |
| **`DKAL-34`** | `[1.1.3]` | Cắt giao diện Header, thanh chọn khu vực (Region Selector) & Hero Banner responsive | `src/App.jsx` |
| **`DKAL-35`** | `[1.2.1]` | Khảo sát nghiệp vụ bán vé sự kiện âm nhạc & lập Product Backlog cho 8 chức năng MVP | `README.md` (Mục 3 bên dưới) |
| **`DKAL-36`** | `[1.2.2]` | Thu thập dữ liệu mẫu sự kiện, sơ đồ khu vực, giá vé & bộ câu hỏi FAQ nguồn Chatbot | `src/data/mockEvents.js` |
| **`DKAL-37`** | `[1.2.3]` | Chọn công nghệ, dựng khung dự án Front-end (ReactJS) & Back-end (REST API) | `package.json`, `vite.config.js` |
| **`DKAL-54`** | `[1.2.4]` | Thiết kế giao diện danh sách thẻ sự kiện (Event Card) nổi bật theo khu vực *(Trần Tuấn Lộc)* | `src/App.jsx` |
| **`DKAL-58`** | `[1.2.5]` | Thiết kế thanh tìm kiếm & bộ lọc khu vực trang chủ *(Trần Tuấn Lộc)* | `src/App.jsx` |
| **`DKAL-59`** | `[1.2.6]` | Cắt giao diện Footer, thông tin liên hệ ban tổ chức & điều khoản đặt vé sự kiện *(Trần Tuấn Lộc)* | `src/App.jsx` |
| **`DKAL-60`** | `[1.2.7]` | Phân loại danh mục sự kiện âm nhạc trên trang chủ *(Trần Tuấn Lộc)* | `src/App.jsx`, `src/data/mockEvents.js` |
| **`DKAL-61`** | `[1.2.8]` | Hiển thị thông tin thời gian, địa điểm tổ chức, giá vé từ & nhãn trạng thái vé *(Trần Tuấn Lộc)* | `src/App.jsx` |
| **`DKAL-46`** | `Bug` | Sửa lỗi hiển thị vỡ khung thẻ sự kiện trên màn hình điện thoại (`< 375px`) khi tên concert quá dài | `src/App.jsx` (`line-clamp-2 break-words min-w-0`) |

---

### 2. Sơ đồ trang (Sitemap) & Luồng đặt vé `[1.1.2]`
* **Trang chủ (`/`)**: Header chọn khu vực (`TP.HCM`, `Hà Nội`, `Đà Lạt`, `Đà Nẵng`) → Hero Banner concert tâm điểm → Thanh tìm kiếm & Bộ lọc khu vực/giá vé → Phân loại dòng nhạc (`Live Concert`, `Indie & Acoustic`, `EDM`, `Rap`, `Giao hưởng`) → Danh sách thẻ sự kiện (`Event Card`) → Footer & Widget Chatbot AI.
* **Luồng đặt vé & Check-in QR**: Chọn sự kiện theo khu vực → Xem sơ đồ sân khấu (`Zone Map`) → Chọn hạng vé & Khóa giữ chỗ tạm thời 10 phút → Thanh toán `VNPay/MoMo` → Nhận vé điện tử `QR Code` → Nhân viên quét QR Check-in tại cổng.

---

### 3. Khảo sát 8 chức năng MVP trong Product Backlog (`YC01 - YC08`) `[1.2.1]`
1. **`YC01` (`DKAL-1`)**: Giao diện Trang chủ & Bộ lọc khu vực thông minh.
2. **`YC02` (`DKAL-2`)**: Quản lý danh sách sự kiện, tìm kiếm đa tiêu chí & sơ đồ khu vực vé (`Zone Map`).
3. **`YC03` (`DKAL-3`)**: Chọn hạng vé, giữ chỗ tạm thời 10 phút chống bán trùng & thanh toán trực tuyến `VNPay/MoMo`.
4. **`YC04` (`DKAL-4`)**: Trợ lý ảo Chatbot AI (`RAG/LLM`) tư vấn sự kiện theo khu vực, gu nhạc, ngân sách.
5. **`YC05` (`DKAL-5`)**: Đăng ký, đăng nhập (`JWT/OAuth`), phân quyền 3 vai trò (`User / Organizer / Admin`) & Quản lý vé của tôi.
6. **`YC06` (`DKAL-6`)**: Admin & Organizer Dashboard, quét mã `QR Check-in` tại cổng & xuất báo cáo doanh thu Excel/CSV.
7. **`YC07` (`DKAL-7`)**: Hệ thống RESTful API & Cơ sở dữ liệu (`ERD >= 8 bảng`).
8. **`YC08` (`DKAL-8`)**: Kiểm thử tích hợp (`>= 40 test case`), UAT & triển khai Production (`v1.0`).

---

### 4. M2 (Sprint 2: 05/12 - 09/12): Cơ sở dữ liệu SQL Server 10 bảng, Kết nối API & Trang Chi tiết sự kiện

| Hạng mục Sprint 2 | File triển khai | Chi tiết |
| :--- | :--- | :--- |
| **Script SQL Server 10 bảng & Seed Data** | `database/schema.sql` | 10 bảng (`Regions`, `Categories`, `Users`, `Events`, `EventArtists`, `Zones`, `Orders`, `OrderItems`, `Tickets`, `Payments`), 3 tài khoản phân quyền (`ADMIN`, `ORGANIZER`, `USER`), 9 sự kiện & vé QR mẫu |
| **Kết nối Backend Express ↔ SQL Server** | `server/index.js` | Kết nối `.\SQLEXPRESS` (Windows Authentication / `msnodesqlv8`), endpoint `GET /api/health`, `/api/events`, `/api/events/:id`, `/api/regions` |
| **Trang Chi tiết sự kiện & Sơ đồ Zone Map** | `src/components/EventDetailView.jsx` | Hiển thị ảnh bìa, mô tả, Lineup nghệ sĩ, thời gian, địa điểm, khung giá vé & Sơ đồ khu vực sân khấu tương tác |

---

### 5. Hướng dẫn chạy dự án trên Visual Studio Code
```bash
npm install
npm start
```
Sau đó mở trình duyệt tại:
- Website: `http://localhost:5173`
- Kiểm tra kết nối SQL Server: `http://localhost:5000/api/health`
