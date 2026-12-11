-- Chay file nay trong SSMS (Connect: .\SQLEXPRESS) hoac: sqlcmd -S .\SQLEXPRESS -E -C -i database\schema.sql
IF DB_ID(N'DKAL_MusicTicket') IS NULL CREATE DATABASE DKAL_MusicTicket;
GO
USE DKAL_MusicTicket;
GO
IF OBJECT_ID('dbo.Zones','U') IS NOT NULL DROP TABLE dbo.Zones;
IF OBJECT_ID('dbo.EventArtists','U') IS NOT NULL DROP TABLE dbo.EventArtists;
IF OBJECT_ID('dbo.Events','U') IS NOT NULL DROP TABLE dbo.Events;
IF OBJECT_ID('dbo.Categories','U') IS NOT NULL DROP TABLE dbo.Categories;
IF OBJECT_ID('dbo.Regions','U') IS NOT NULL DROP TABLE dbo.Regions;
GO
CREATE TABLE dbo.Regions (
  RegionId   NVARCHAR(10)  NOT NULL PRIMARY KEY,
  Name       NVARCHAR(100) NOT NULL,
  ShortName  NVARCHAR(50)  NOT NULL
);
CREATE TABLE dbo.Categories (
  CategoryId NVARCHAR(30)  NOT NULL PRIMARY KEY,
  Name       NVARCHAR(100) NOT NULL
);
CREATE TABLE dbo.Events (
  EventId     NVARCHAR(20)  NOT NULL PRIMARY KEY,
  Title       NVARCHAR(300) NOT NULL,
  RegionId    NVARCHAR(10)  NOT NULL REFERENCES dbo.Regions(RegionId),
  CategoryId  NVARCHAR(30)  NOT NULL REFERENCES dbo.Categories(CategoryId),
  Venue       NVARCHAR(300) NOT NULL,
  EventDate   DATETIME2     NOT NULL,
  Status      NVARCHAR(20)  NOT NULL,   -- HOT | AVAILABLE | ALMOST_FULL | SOLD_OUT
  StatusLabel NVARCHAR(50)  NOT NULL,
  Featured    BIT           NOT NULL DEFAULT 0,
  ImageUrl    NVARCHAR(500) NULL
);
CREATE TABLE dbo.EventArtists (
  Id         INT IDENTITY PRIMARY KEY,
  EventId    NVARCHAR(20)  NOT NULL REFERENCES dbo.Events(EventId),
  ArtistName NVARCHAR(100) NOT NULL
);
CREATE TABLE dbo.Zones (
  ZoneId    INT IDENTITY PRIMARY KEY,
  EventId   NVARCHAR(20)  NOT NULL REFERENCES dbo.Events(EventId),
  Code      NVARCHAR(30)  NOT NULL,
  Name      NVARCHAR(150) NOT NULL,
  Price     INT           NOT NULL,
  Remaining INT           NOT NULL,
  Color     NVARCHAR(10)  NULL
);
GO
INSERT dbo.Regions VALUES
 (N'HCM',N'TP. Hồ Chí Minh',N'TP.HCM'),(N'HN',N'Hà Nội',N'Hà Nội'),
 (N'DL',N'Đà Lạt',N'Đà Lạt'),(N'DN',N'Đà Nẵng',N'Đà Nẵng');
INSERT dbo.Categories VALUES
 (N'LIVE_CONCERT',N'Live Concert'),(N'ACOUSTIC',N'Indie & Acoustic'),(N'EDM',N'EDM & Festival'),
 (N'RAP_HIPHOP',N'Rap & Hip-hop'),(N'SYMPHONY',N'Giao hưởng & Nhạc kịch');
INSERT dbo.Events VALUES
 (N'EVT-01',N'ANH TRAI SAY HI CONCERT 2026 - ĐÊM NHẠC ĐỈNH CAO',N'HCM',N'LIVE_CONCERT',N'Khu đô thị Vạn Phúc City, TP. Thủ Đức, TP.HCM','2026-12-19T19:00:00',N'HOT',N'Đang bán chạy',1,N'https://images.unsplash.com/photo-1540039155733-5bb30b53aa14?auto=format&fit=crop&w=1000&q=80'),
 (N'EVT-02',N'NHỮNG THÀNH PHỐ MƠ MÀNG - WINTER TOUR HÀ NỘI',N'HN',N'ACOUSTIC',N'Công viên Yên Sở, Hoàng Mai, Hà Nội','2026-12-24T16:30:00',N'AVAILABLE',N'Đang mở bán',1,N'https://images.unsplash.com/photo-1459749411175-04bf5292ceea?auto=format&fit=crop&w=1000&q=80'),
 (N'EVT-03',N'MÂY LANG THANG ĐÀ LẠT - ĐÊM NHẠC TRÊN ĐỒI THÔNG',N'DL',N'ACOUSTIC',N'Thung lũng Mây, Phường 7, TP. Đà Lạt','2026-12-20T17:00:00',N'ALMOST_FULL',N'Sắp hết vé',1,N'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1000&q=80'),
 (N'EVT-04',N'RAVVOLUTION ASIA EDM FESTIVAL 2026 - SAIGON EDITION',N'HCM',N'EDM',N'SECC Quận 7, TP. Hồ Chí Minh','2026-12-26T15:00:00',N'HOT',N'Đang bán chạy',0,N'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?auto=format&fit=crop&w=1000&q=80'),
 (N'EVT-05',N'RAP VIỆT ALL-STAR CONCERT 2026 - ĐÊM HỘI HIP-HOP',N'HCM',N'RAP_HIPHOP',N'Nhà thi đấu Quân Khu 7, Phú Nhuận, TP.HCM','2026-12-28T19:30:00',N'ALMOST_FULL',N'Sắp hết vé',0,N'https://images.unsplash.com/photo-1501386761578-eac5c94b800a?auto=format&fit=crop&w=1000&q=80'),
 (N'EVT-06',N'ĐÀ NẴNG BEACH COUNTDOWN MUSIC FESTIVAL 2027',N'DN',N'EDM',N'Công viên Biển Đông, Sơn Trà, TP. Đà Nẵng','2026-12-31T20:00:00',N'AVAILABLE',N'Đang mở bán',0,N'https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?auto=format&fit=crop&w=1000&q=80'),
 (N'EVT-07',N'STORII CONCERT 03: VẾT SƯỚT CỦA ÁNH SÁNG - HÀ NỘI',N'HN',N'SYMPHONY',N'Trung tâm Hội nghị Quốc gia, Nam Từ Liêm, Hà Nội','2027-01-03T20:00:00',N'SOLD_OUT',N'Đã hết vé (Sold Out)',0,N'https://images.unsplash.com/photo-1507676184212-d03ab07a01bf?auto=format&fit=crop&w=1000&q=80'),
 (N'EVT-08',N'SOUL OF THE FOREST - ĐÊM ACOUSTIC RỪNG THÔNG ĐÀ LẠT',N'DL',N'ACOUSTIC',N'Khu du lịch Hồ Tuyền Lâm, TP. Đà Lạt','2027-01-05T18:30:00',N'AVAILABLE',N'Đang mở bán',0,N'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=1000&q=80'),
 (N'EVT-09',N'HOZO SUPER FEST 2026 - LỄ HỘI ÂM NHẠC QUỐC TẾ TP.HCM',N'HCM',N'LIVE_CONCERT',N'Phố đi bộ Nguyễn Huệ, Quận 1, TP.HCM','2026-12-22T18:00:00',N'AVAILABLE',N'Đang mở bán',0,N'https://images.unsplash.com/photo-1429962714451-bb934ecdc4ec?auto=format&fit=crop&w=1000&q=80');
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
INSERT dbo.Zones(EventId,Code,Name,Price,Remaining,Color) VALUES
 (N'EVT-01',N'VIP-A',N'SVIP Standing A',4500000,12,'#10B981'),(N'EVT-01',N'GA-1',N'Fanzone GA 1',1800000,85,'#3B82F6'),(N'EVT-01',N'CAT-2',N'Khán đài tiêu chuẩn B',800000,140,'#8B5CF6'),
 (N'EVT-02',N'Mơ-VIP',N'Khu vực Mơ Màng (Sát sân khấu)',1500000,34,'#10B981'),(N'EVT-02',N'GA',N'Vé đứng tự do (General Admission)',650000,210,'#3B82F6'),
 (N'EVT-03',N'PINE-VIP',N'Bàn VIP Thông Reo',2200000,4,'#F59E0B'),(N'EVT-03',N'CLOUD-B',N'Khu Săn Mây B',900000,18,'#3B82F6'),(N'EVT-03',N'STD',N'Ghế gỗ tiêu chuẩn',500000,0,'#64748B'),
 (N'EVT-04',N'VVIP',N'VVIP Skydeck Table',5000000,5,'#10B981'),(N'EVT-04',N'GA',N'Raver Zone GA',950000,300,'#3B82F6'),
 (N'EVT-05',N'RAP-VIP',N'Hạng vé VIP Rap Fan',3200000,9,'#10B981'),(N'EVT-05',N'STAND-A',N'Khu đứng A',700000,42,'#3B82F6'),
 (N'EVT-06',N'VIP-BEACH',N'VIP Lounge Sát Biển',2500000,50,'#10B981'),(N'EVT-06',N'GA-COUPLE',N'Khu Đứng Pháo Hoa',450000,420,'#3B82F6'),
 (N'EVT-07',N'ROSE-VVIP',N'Hạng VVIP Rừng Thông',6000000,0,'#64748B'),(N'EVT-07',N'LIGHT-A',N'Khán đài A',1200000,0,'#64748B'),
 (N'EVT-08',N'FOREST-VIP',N'Hạng ghế VIP Hồ Tuyền Lâm',1800000,28,'#10B981'),(N'EVT-08',N'PINE-STD',N'Hạng Phổ thông Đồi Thông',550000,95,'#3B82F6'),
 (N'EVT-09',N'VIP-STAGE',N'Khu Fanzone Sát Sân Khấu',1500000,60,'#10B981'),(N'EVT-09',N'GA-STREET',N'Khu Phố Đi Bộ Tiêu Chuẩn',350000,500,'#3B82F6');
GO


-- Bảng Users cho Đăng ký / Đăng nhập (JWT/OAuth) & Phân quyền User / Organizer / Admin
IF OBJECT_ID('dbo.Users','U') IS NULL
CREATE TABLE dbo.Users(
  UserId       INT IDENTITY(1,1) PRIMARY KEY,
  FullName     NVARCHAR(120) NOT NULL,
  Email        NVARCHAR(150) NOT NULL UNIQUE,
  PasswordHash NVARCHAR(255) NULL,
  Role         NVARCHAR(20)  NOT NULL DEFAULT 'User' CHECK (Role IN ('User', 'Organizer', 'Admin')),
  AuthProvider NVARCHAR(20)  NOT NULL DEFAULT 'local',
  CreatedAt    DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME()
);
GO
