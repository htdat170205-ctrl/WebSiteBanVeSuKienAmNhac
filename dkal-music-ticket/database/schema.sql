-- Chay file nay trong SSMS (Connect: .\SQLEXPRESS) -> Bam Execute (F5)
-- Tong cong 10 bang (dat tieu chi M2: ERD >= 8 bang)
IF DB_ID(N'DKAL_MusicTicket') IS NULL CREATE DATABASE DKAL_MusicTicket;
GO
USE DKAL_MusicTicket;
GO

-- Xoa bang theo thu tu khoa ngoai
IF OBJECT_ID('dbo.Payments','U')     IS NOT NULL DROP TABLE dbo.Payments;
IF OBJECT_ID('dbo.Tickets','U')      IS NOT NULL DROP TABLE dbo.Tickets;
IF OBJECT_ID('dbo.OrderItems','U')   IS NOT NULL DROP TABLE dbo.OrderItems;
IF OBJECT_ID('dbo.Orders','U')       IS NOT NULL DROP TABLE dbo.Orders;
IF OBJECT_ID('dbo.Zones','U')        IS NOT NULL DROP TABLE dbo.Zones;
IF OBJECT_ID('dbo.EventArtists','U') IS NOT NULL DROP TABLE dbo.EventArtists;
IF OBJECT_ID('dbo.Events','U')       IS NOT NULL DROP TABLE dbo.Events;
IF OBJECT_ID('dbo.Categories','U')   IS NOT NULL DROP TABLE dbo.Categories;
IF OBJECT_ID('dbo.Regions','U')      IS NOT NULL DROP TABLE dbo.Regions;
IF OBJECT_ID('dbo.Users','U')        IS NOT NULL DROP TABLE dbo.Users;
GO

-- 1. Bang Khu vuc (Regions)
CREATE TABLE dbo.Regions (
  RegionId   NVARCHAR(10)  NOT NULL PRIMARY KEY,
  Name       NVARCHAR(100) NOT NULL,
  ShortName  NVARCHAR(50)  NOT NULL
);

-- 2. Bang Danh muc dong nhac (Categories)
CREATE TABLE dbo.Categories (
  CategoryId NVARCHAR(30)  NOT NULL PRIMARY KEY,
  Name       NVARCHAR(100) NOT NULL
);

-- 3. Bang Nguoi dung & Phan quyen 3 vai tro: USER | ORGANIZER | ADMIN (Users)
CREATE TABLE dbo.Users (
  UserId       INT IDENTITY(1,1) PRIMARY KEY,
  FullName     NVARCHAR(120) NOT NULL,
  Email        NVARCHAR(150) NOT NULL UNIQUE,
  Phone        NVARCHAR(20)  NULL,
  PasswordHash NVARCHAR(200) NOT NULL,
  Role         NVARCHAR(20)  NOT NULL DEFAULT N'USER', -- USER | ORGANIZER | ADMIN
  RegionId     NVARCHAR(10)  NULL REFERENCES dbo.Regions(RegionId),
  CreatedAt    DATETIME2     NOT NULL DEFAULT SYSDATETIME()
);

-- 4. Bang Su kien am nhac (Events)
CREATE TABLE dbo.Events (
  EventId     NVARCHAR(20)   NOT NULL PRIMARY KEY,
  Title       NVARCHAR(300)  NOT NULL,
  Description NVARCHAR(1000) NULL,
  RegionId    NVARCHAR(10)   NOT NULL REFERENCES dbo.Regions(RegionId),
  CategoryId  NVARCHAR(30)   NOT NULL REFERENCES dbo.Categories(CategoryId),
  Venue       NVARCHAR(300)  NOT NULL,
  EventDate   DATETIME2      NOT NULL,
  Status      NVARCHAR(20)   NOT NULL DEFAULT N'AVAILABLE', -- HOT | AVAILABLE | ALMOST_FULL | SOLD_OUT
  StatusLabel NVARCHAR(50)   NOT NULL DEFAULT N'Đang mở bán',
  Featured    BIT            NOT NULL DEFAULT 0,
  ImageUrl    NVARCHAR(500)  NULL,
  OrganizerId INT            NULL REFERENCES dbo.Users(UserId)
);

-- 5. Bang Nghe si tham gia (EventArtists)
CREATE TABLE dbo.EventArtists (
  Id         INT IDENTITY(1,1) PRIMARY KEY,
  EventId    NVARCHAR(20)  NOT NULL REFERENCES dbo.Events(EventId) ON DELETE CASCADE,
  ArtistName NVARCHAR(100) NOT NULL
);

-- 6. Bang Khu vuc hang ve / Zone Map (Zones)
CREATE TABLE dbo.Zones (
  ZoneId    INT IDENTITY(1,1) PRIMARY KEY,
  EventId   NVARCHAR(20)  NOT NULL REFERENCES dbo.Events(EventId) ON DELETE CASCADE,
  Code      NVARCHAR(30)  NOT NULL,
  Name      NVARCHAR(150) NOT NULL,
  Price     INT           NOT NULL,
  Capacity  INT           NOT NULL DEFAULT 100,
  Remaining INT           NOT NULL,
  Color     NVARCHAR(10)  NULL
);

-- 7. Bang Don dat ve & Giu cho 10 phut (Orders)
CREATE TABLE dbo.Orders (
  OrderId        NVARCHAR(30)  NOT NULL PRIMARY KEY,
  UserId         INT           NOT NULL REFERENCES dbo.Users(UserId),
  EventId        NVARCHAR(20)  NOT NULL REFERENCES dbo.Events(EventId),
  TotalAmount    INT           NOT NULL,
  Status         NVARCHAR(20)  NOT NULL DEFAULT N'PENDING', -- PENDING | PAID | EXPIRED | CANCELLED
  PaymentMethod  NVARCHAR(30)  NULL,                        -- VNPAY | MOMO
  HoldExpiresAt  DATETIME2     NOT NULL,                    -- Giu cho 10 phut
  CreatedAt      DATETIME2     NOT NULL DEFAULT SYSDATETIME(),
  PaidAt         DATETIME2     NULL
);

-- 8. Bang Chi tiet don hang (OrderItems)
CREATE TABLE dbo.OrderItems (
  OrderItemId INT IDENTITY(1,1) PRIMARY KEY,
  OrderId     NVARCHAR(30) NOT NULL REFERENCES dbo.Orders(OrderId) ON DELETE CASCADE,
  ZoneId      INT          NOT NULL REFERENCES dbo.Zones(ZoneId),
  Quantity    INT          NOT NULL,
  UnitPrice   INT          NOT NULL
);

-- 9. Bang Ve dien tu QR Code & Check-in tai cong (Tickets)
CREATE TABLE dbo.Tickets (
  TicketId     INT IDENTITY(1,1) PRIMARY KEY,
  TicketCode   NVARCHAR(50)  NOT NULL UNIQUE, -- Ma QR duy nhat (VD: DKAL-EVT01-XXXXXX)
  OrderId      NVARCHAR(30)  NOT NULL REFERENCES dbo.Orders(OrderId),
  UserId       INT           NOT NULL REFERENCES dbo.Users(UserId),
  EventId      NVARCHAR(20)  NOT NULL REFERENCES dbo.Events(EventId),
  ZoneId       INT           NOT NULL REFERENCES dbo.Zones(ZoneId),
  Status       NVARCHAR(20)  NOT NULL DEFAULT N'VALID', -- VALID | CHECKED_IN | CANCELLED
  CheckedInAt  DATETIME2     NULL,
  CheckedInBy  INT           NULL REFERENCES dbo.Users(UserId),
  IssuedAt     DATETIME2     NOT NULL DEFAULT SYSDATETIME()
);

-- 10. Bang Giao dich thanh toan (Payments)
CREATE TABLE dbo.Payments (
  PaymentId       INT IDENTITY(1,1) PRIMARY KEY,
  OrderId         NVARCHAR(30)  NOT NULL REFERENCES dbo.Orders(OrderId),
  Provider        NVARCHAR(30)  NOT NULL, -- VNPAY | MOMO
  TransactionRef  NVARCHAR(80)  NOT NULL,
  Amount          INT           NOT NULL,
  Status          NVARCHAR(20)  NOT NULL DEFAULT N'SUCCESS', -- SUCCESS | FAILED
  PaidAt          DATETIME2     NOT NULL DEFAULT SYSDATETIME()
);
GO

-- ==========================================================
-- DU LIEU MAU (SEED DATA)
-- ==========================================================
INSERT dbo.Regions VALUES
 (N'HCM',N'TP. Hồ Chí Minh',N'TP.HCM'),
 (N'HN', N'Hà Nội',         N'Hà Nội'),
 (N'DL', N'Đà Lạt',         N'Đà Lạt'),
 (N'DN', N'Đà Nẵng',        N'Đà Nẵng');

INSERT dbo.Categories VALUES
 (N'LIVE_CONCERT',N'Live Concert'),
 (N'ACOUSTIC',    N'Indie & Acoustic'),
 (N'EDM',         N'EDM & Festival'),
 (N'RAP_HIPHOP',  N'Rap & Hip-hop'),
 (N'SYMPHONY',    N'Giao hưởng & Nhạc kịch');

-- 3 tai khoan mau cho 3 vai tro (Mat khau mac dinh: 123456)
INSERT dbo.Users (FullName, Email, Phone, PasswordHash, Role, RegionId) VALUES
 (N'Nguyễn Đăng Khoa (Admin)',     N'admin@dkalticket.vn',     N'0901000001', N'123456', N'ADMIN',     N'HCM'),
 (N'Lê Tài Anh (Organizer)',       N'organizer@dkalticket.vn', N'0901000002', N'123456', N'ORGANIZER', N'HCM'),
 (N'Trần Tuấn Lộc (Khách hàng)',   N'user@dkalticket.vn',      N'0901000003', N'123456', N'USER',      N'HCM');

INSERT dbo.Events (EventId, Title, Description, RegionId, CategoryId, Venue, EventDate, Status, StatusLabel, Featured, ImageUrl, OrganizerId) VALUES
 (N'EVT-01',N'ANH TRAI SAY HI CONCERT 2026 - ĐÊM NHẠC ĐỈNH CAO',
  N'Đại nhạc hội quy tụ dàn nghệ sĩ hàng đầu với sân khấu 360 độ, âm thanh ánh sáng chuẩn quốc tế tại TP. Thủ Đức.',
  N'HCM',N'LIVE_CONCERT',N'Khu đô thị Vạn Phúc City, TP. Thủ Đức, TP.HCM','2026-12-19T19:00:00',N'HOT',N'Đang bán chạy',1,N'https://images.unsplash.com/photo-1540039155733-5bb30b53aa14?auto=format&fit=crop&w=1000&q=80',2),
 (N'EVT-02',N'NHỮNG THÀNH PHỐ MƠ MÀNG - WINTER TOUR HÀ NỘI',
  N'Lễ hội âm nhạc Indie & Acoustic ngoài trời ấm cúng mùa đông Hà Nội với hơn 5 giờ trình diễn liên tục.',
  N'HN',N'ACOUSTIC',N'Công viên Yên Sở, Hoàng Mai, Hà Nội','2026-12-24T16:30:00',N'AVAILABLE',N'Đang mở bán',1,N'https://images.unsplash.com/photo-1459749411175-04bf5292ceea?auto=format&fit=crop&w=1000&q=80',2),
 (N'EVT-03',N'MÂY LANG THANG ĐÀ LẠT - ĐÊM NHẠC TRÊN ĐỒI THÔNG',
  N'Thưởng thức những bản tình ca sâu lắng giữa rừng thông Đà Lạt trong không khí se lạnh cuối năm.',
  N'DL',N'ACOUSTIC',N'Thung lũng Mây, Phường 7, TP. Đà Lạt','2026-12-20T17:00:00',N'ALMOST_FULL',N'Sắp hết vé',1,N'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1000&q=80',2),
 (N'EVT-04',N'RAVVOLUTION ASIA EDM FESTIVAL 2026 - SAIGON EDITION',
  N'Đại tiệc EDM bùng nổ với các DJ top thế giới, hệ thống laser và pháo hoa sân khấu hoành tráng.',
  N'HCM',N'EDM',N'SECC Quận 7, TP. Hồ Chí Minh','2026-12-26T15:00:00',N'HOT',N'Đang bán chạy',0,N'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?auto=format&fit=crop&w=1000&q=80',2),
 (N'EVT-05',N'RAP VIỆT ALL-STAR CONCERT 2026 - ĐÊM HỘI HIP-HOP',
  N'Sân khấu hội tụ các HLV và thí sinh xuất sắc nhất làng Rap Việt với những bản hit triệu view.',
  N'HCM',N'RAP_HIPHOP',N'Nhà thi đấu Quân Khu 7, Phú Nhuận, TP.HCM','2026-12-28T19:30:00',N'ALMOST_FULL',N'Sắp hết vé',0,N'https://images.unsplash.com/photo-1501386761578-eac5c94b800a?auto=format&fit=crop&w=1000&q=80',2),
 (N'EVT-06',N'ĐÀ NẴNG BEACH COUNTDOWN MUSIC FESTIVAL 2027',
  N'Đêm nhạc đếm ngược chào năm mới 2027 bên bờ biển Đà Nẵng kèm màn trình diễn pháo hoa rực rỡ.',
  N'DN',N'EDM',N'Công viên Biển Đông, Sơn Trà, TP. Đà Nẵng','2026-12-31T20:00:00',N'AVAILABLE',N'Đang mở bán',0,N'https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?auto=format&fit=crop&w=1000&q=80',2),
 (N'EVT-07',N'STORII CONCERT 03: VẾT SƯỚT CỦA ÁNH SÁNG - HÀ NỘI',
  N'Đêm nhạc giao hưởng đặc biệt kết hợp giữa nhạc nhẹ đương đại và dàn nhạc giao hưởng Việt Nam.',
  N'HN',N'SYMPHONY',N'Trung tâm Hội nghị Quốc gia, Nam Từ Liêm, Hà Nội','2027-01-03T20:00:00',N'SOLD_OUT',N'Đã hết vé (Sold Out)',0,N'https://images.unsplash.com/photo-1507676184212-d03ab07a01bf?auto=format&fit=crop&w=1000&q=80',2),
 (N'EVT-08',N'SOUL OF THE FOREST - ĐÊM ACOUSTIC RỪNG THÔNG ĐÀ LẠT',
  N'Không gian âm nhạc mộc mạc ven hồ Tuyền Lâm, kết nối cảm xúc cùng những giọng ca Indie được yêu thích.',
  N'DL',N'ACOUSTIC',N'Khu du lịch Hồ Tuyền Lâm, TP. Đà Lạt','2027-01-05T18:30:00',N'AVAILABLE',N'Đang mở bán',0,N'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=1000&q=80',2),
 (N'EVT-09',N'HOZO SUPER FEST 2026 - LỄ HỘI ÂM NHẠC QUỐC TẾ TP.HCM',
  N'Lễ hội âm nhạc quốc tế thường niên lớn nhất TP.HCM ngay trung tâm phố đi bộ Nguyễn Huệ.',
  N'HCM',N'LIVE_CONCERT',N'Phố đi bộ Nguyễn Huệ, Quận 1, TP.HCM','2026-12-22T18:00:00',N'AVAILABLE',N'Đang mở bán',0,N'https://images.unsplash.com/photo-1429962714451-bb934ecdc4ec?auto=format&fit=crop&w=1000&q=80',2);

INSERT dbo.EventArtists(EventId,ArtistName) VALUES
 (N'EVT-01',N'HIEUTHUHAI'),(N'EVT-01',N'Rhyder'),(N'EVT-01',N'Quang Hùng MasterD'),(N'EVT-01',N'Isaac'),(N'EVT-01',N'Đức Phúc'),
 (N'EVT-02',N'Vũ.'),(N'EVT-02',N'Ngọt'),(N'EVT-02',N'Chillies'),(N'EVT-02',N'Cá Hồi Hoang'),(N'EVT-02',N'Tlinh'),
 (N'EVT-03',N'Hà Anh Tuấn'),(N'EVT-03',N'Lê Hiếu'),(N'EVT-03',N'Bùi Anh Tuấn'),
 (N'EVT-04',N'Martin Garrix'),(N'EVT-04',N'Zedd'),(N'EVT-04',N'Hoaprox'),(N'EVT-04',N'DJ Mie'),
 (N'EVT-05',N'Karik'),(N'EVT-05',N'Suboi'),(N'EVT-05',N'JustaTee'),(N'EVT-05',N'B Ray'),(N'EVT-05',N'Double2T'),(N'EVT-05',N'MCK'),
 (N'EVT-06',N'Sơn Tùng M-TP'),(N'EVT-06',N'Tóc Tiên'),(N'EVT-06',N'Soobin Hoàng Sơn'),(N'EVT-06',N'Mono'),
 (N'EVT-07',N'Hà Anh Tuấn'),(N'EVT-07',N'Đen Vâu'),(N'EVT-07',N'Phan Mạnh Quỳnh'),
 (N'EVT-08',N'Hoàng Dũng'),(N'EVT-08',N'Nguyên Hà'),(N'EVT-08',N'Thịnh Suy'),
 (N'EVT-09',N'Mỹ Tâm'),(N'EVT-09',N'Binz'),(N'EVT-09',N'Wren Evans'),(N'EVT-09',N'Grey D');

INSERT dbo.Zones(EventId,Code,Name,Price,Capacity,Remaining,Color) VALUES
 (N'EVT-01',N'VIP-A',N'SVIP Standing A',4500000,100,12,'#10B981'),(N'EVT-01',N'GA-1',N'Fanzone GA 1',1800000,300,85,'#3B82F6'),(N'EVT-01',N'CAT-2',N'Khán đài tiêu chuẩn B',800000,500,140,'#8B5CF6'),
 (N'EVT-02',N'Mơ-VIP',N'Khu vực Mơ Màng (Sát sân khấu)',1500000,120,34,'#10B981'),(N'EVT-02',N'GA',N'Vé đứng tự do (General Admission)',650000,400,210,'#3B82F6'),
 (N'EVT-03',N'PINE-VIP',N'Bàn VIP Thông Reo',2200000,50,4,'#F59E0B'),(N'EVT-03',N'CLOUD-B',N'Khu Săn Mây B',900000,120,18,'#3B82F6'),(N'EVT-03',N'STD',N'Ghế gỗ tiêu chuẩn',500000,150,0,'#64748B'),
 (N'EVT-04',N'VVIP',N'VVIP Skydeck Table',5000000,30,5,'#10B981'),(N'EVT-04',N'GA',N'Raver Zone GA',950000,600,300,'#3B82F6'),
 (N'EVT-05',N'RAP-VIP',N'Hạng vé VIP Rap Fan',3200000,80,9,'#10B981'),(N'EVT-05',N'STAND-A',N'Khu đứng A',700000,250,42,'#3B82F6'),
 (N'EVT-06',N'VIP-BEACH',N'VIP Lounge Sát Biển',2500000,100,50,'#10B981'),(N'EVT-06',N'GA-COUPLE',N'Khu Đứng Pháo Hoa',450000,800,420,'#3B82F6'),
 (N'EVT-07',N'ROSE-VVIP',N'Hạng VVIP Rừng Thông',6000000,60,0,'#64748B'),(N'EVT-07',N'LIGHT-A',N'Khán đài A',1200000,300,0,'#64748B'),
 (N'EVT-08',N'FOREST-VIP',N'Hạng ghế VIP Hồ Tuyền Lâm',1800000,80,28,'#10B981'),(N'EVT-08',N'PINE-STD',N'Hạng Phổ thông Đồi Thông',550000,200,95,'#3B82F6'),
 (N'EVT-09',N'VIP-STAGE',N'Khu Fanzone Sát Sân Khấu',1500000,150,60,'#10B981'),(N'EVT-09',N'GA-STREET',N'Khu Phố Đi Bộ Tiêu Chuẩn',350000,1000,500,'#3B82F6');

-- Don hang & Ve QR mau de Admin Dashboard co san doanh thu va test Check-in ngay
INSERT dbo.Orders (OrderId, UserId, EventId, TotalAmount, Status, PaymentMethod, HoldExpiresAt, PaidAt) VALUES
 (N'ORD-20261205-001', 3, N'EVT-01', 1800000, N'PAID', N'VNPAY', DATEADD(MINUTE, 10, SYSDATETIME()), SYSDATETIME()),
 (N'ORD-20261205-002', 3, N'EVT-02', 1300000, N'PAID', N'MOMO',  DATEADD(MINUTE, 10, SYSDATETIME()), SYSDATETIME());

INSERT dbo.OrderItems (OrderId, ZoneId, Quantity, UnitPrice) VALUES
 (N'ORD-20261205-001', 2, 1, 1800000),
 (N'ORD-20261205-002', 5, 2, 650000);

INSERT dbo.Tickets (TicketCode, OrderId, UserId, EventId, ZoneId, Status) VALUES
 (N'DKAL-EVT01-DEMO01', N'ORD-20261205-001', 3, N'EVT-01', 2, N'VALID'),
 (N'DKAL-EVT02-DEMO02', N'ORD-20261205-002', 3, N'EVT-02', 5, N'VALID'),
 (N'DKAL-EVT02-DEMO03', N'ORD-20261205-002', 3, N'EVT-02', 5, N'CHECKED_IN');

INSERT dbo.Payments (OrderId, Provider, TransactionRef, Amount, Status) VALUES
 (N'ORD-20261205-001', N'VNPAY', N'VNP202612050001', 1800000, N'SUCCESS'),
 (N'ORD-20261205-002', N'MOMO',  N'MOMO202612050002', 1300000, N'SUCCESS');
>>>>>>> origin/main
GO
