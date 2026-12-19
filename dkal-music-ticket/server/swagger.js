import swaggerUi from 'swagger-ui-express';

export const swaggerSpec = {
  openapi: '3.0.3',
  info: {
    title: 'DKAL Music Ticket API',
    version: '1.0.0',
    description:
      'RESTful API hệ thống bán vé sự kiện âm nhạc DKAL (Sự kiện & Khu vực, Tìm kiếm đa tiêu chí, Chi tiết sự kiện, Xác thực JWT/RBAC, Đặt vé & Check-in QR).',
    contact: {
      name: 'SV3 - Hoàng Thành Đạt (DKAL Team)',
    },
  },
  servers: [
    {
      url: 'http://localhost:5000',
      description: 'Local Development Server',
    },
  ],
  tags: [
    { name: 'Health', description: 'Kiểm tra trạng thái hệ thống & SQL Server' },
    { name: 'Regions', description: 'API Khu vực / Tỉnh thành phố' },
    { name: 'Categories', description: 'API Danh mục dòng nhạc' },
    { name: 'Events', description: 'API Danh sách, lọc, tìm kiếm đa tiêu chí & chi tiết sự kiện' },
    { name: 'Auth', description: 'Đăng ký, đăng nhập & hồ sơ người dùng (JWT/RBAC)' },
    { name: 'Orders & Tickets', description: 'Giữ chỗ, thanh toán & vé điện tử QR' },
    { name: 'Admin', description: 'Quản trị sự kiện, thống kê & check-in' },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
    schemas: {
      Region: {
        type: 'object',
        properties: {
          id: { type: 'string', example: 'HCM' },
          name: { type: 'string', example: 'TP. Hồ Chí Minh' },
          shortName: { type: 'string', example: 'TP.HCM' },
          count: { type: 'integer', example: 4 },
        },
      },
      Category: {
        type: 'object',
        properties: {
          id: { type: 'string', example: 'LIVE_CONCERT' },
          name: { type: 'string', example: 'Live Concert' },
        },
      },
      Zone: {
        type: 'object',
        properties: {
          zoneId: { type: 'integer', example: 1 },
          code: { type: 'string', example: 'VIP-A' },
          name: { type: 'string', example: 'SVIP Standing A' },
          price: { type: 'integer', example: 4500000 },
          capacity: { type: 'integer', example: 100 },
          remaining: { type: 'integer', example: 12 },
          soldCount: { type: 'integer', example: 88 },
          isSoldOut: { type: 'boolean', example: false },
          color: { type: 'string', example: '#10B981' },
        },
      },
      Event: {
        type: 'object',
        properties: {
          id: { type: 'string', example: 'EVT-01' },
          title: { type: 'string', example: 'ANH TRAI SAY HI CONCERT 2026 - ĐÊM NHẠC ĐỈNH CAO' },
          description: { type: 'string' },
          regionId: { type: 'string', example: 'HCM' },
          regionName: { type: 'string', example: 'TP. Hồ Chí Minh' },
          venue: { type: 'string', example: 'Khu đô thị Vạn Phúc City, TP. Thủ Đức, TP.HCM' },
          date: { type: 'string', format: 'date-time' },
          dateDisplay: { type: 'string', example: '19 Tháng 12, 2026 • 19:00' },
          category: { type: 'string', example: 'LIVE_CONCERT' },
          categoryName: { type: 'string', example: 'Live Concert' },
          status: { type: 'string', enum: ['HOT', 'AVAILABLE', 'ALMOST_FULL', 'SOLD_OUT'] },
          statusLabel: { type: 'string', example: 'Đang bán chạy' },
          featured: { type: 'boolean', example: true },
          image: { type: 'string', format: 'uri' },
          artists: { type: 'array', items: { type: 'string' } },
          zones: { type: 'array', items: { $ref: '#/components/schemas/Zone' } },
          minPrice: { type: 'integer', example: 800000 },
          maxPrice: { type: 'integer', example: 4500000 },
          totalCapacity: { type: 'integer', example: 900 },
          totalRemaining: { type: 'integer', example: 237 },
        },
      },
      SearchEventsResponse: {
        type: 'object',
        properties: {
          total: { type: 'integer', example: 4 },
          page: { type: 'integer', example: 1 },
          limit: { type: 'integer', example: 10 },
          totalPages: { type: 'integer', example: 1 },
          filters: { type: 'object' },
          events: { type: 'array', items: { $ref: '#/components/schemas/Event' } },
        },
      },
      RegionEventsResponse: {
        type: 'object',
        properties: {
          region: { $ref: '#/components/schemas/Region' },
          total: { type: 'integer', example: 4 },
          events: { type: 'array', items: { $ref: '#/components/schemas/Event' } },
          suggestedEvents: {
            type: 'array',
            description: 'Sự kiện nổi bật gợi ý ở khu vực khác khi khu vực hiện tại chưa có sự kiện.',
            items: { $ref: '#/components/schemas/Event' },
          },
        },
      },
      ErrorResponse: {
        type: 'object',
        properties: {
          error: { type: 'string', example: 'Không tìm thấy sự kiện.' },
        },
      },
    },
  },
  paths: {
    '/api/health': {
      get: {
        tags: ['Health'],
        summary: 'Kiểm tra kết nối API và SQL Server',
        responses: {
          200: { description: 'Kết nối thành công' },
          500: { description: 'Lỗi kết nối SQL Server' },
        },
      },
    },
    '/api/regions': {
      get: {
        tags: ['Regions'],
        summary: 'Lấy danh sách khu vực tỉnh/thành phố kèm số lượng sự kiện',
        parameters: [
          {
            name: 'q',
            in: 'query',
            description: 'Tìm kiếm khu vực theo tên hoặc mã (không phân biệt dấu)',
            schema: { type: 'string' },
          },
        ],
        responses: {
          200: {
            description: 'Danh sách khu vực',
            content: {
              'application/json': {
                schema: { type: 'array', items: { $ref: '#/components/schemas/Region' } },
              },
            },
          },
        },
      },
    },
    '/api/regions/{id}': {
      get: {
        tags: ['Regions'],
        summary: 'Lấy thông tin chi tiết một khu vực',
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string', example: 'HCM' } },
        ],
        responses: {
          200: {
            description: 'Thông tin khu vực',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Region' } } },
          },
          404: {
            description: 'Không tìm thấy khu vực',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
          },
        },
      },
    },
    '/api/regions/{id}/events': {
      get: {
        tags: ['Regions', 'Events'],
        summary: 'Lấy danh sách sự kiện theo khu vực (có gợi ý sự kiện nổi bật nếu rỗng)',
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string', example: 'HCM' } },
          { name: 'category', in: 'query', schema: { type: 'string' } },
          { name: 'q', in: 'query', schema: { type: 'string' } },
          { name: 'minPrice', in: 'query', schema: { type: 'integer' } },
          { name: 'maxPrice', in: 'query', schema: { type: 'integer' } },
          { name: 'sort', in: 'query', schema: { type: 'string', enum: ['date_asc', 'date_desc', 'price_asc', 'price_desc', 'featured'] } },
        ],
        responses: {
          200: {
            description: 'Danh sách sự kiện trong khu vực và gợi ý sự kiện lân cận',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/RegionEventsResponse' } } },
          },
          404: {
            description: 'Không tìm thấy khu vực',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
          },
        },
      },
    },
    '/api/categories': {
      get: {
        tags: ['Categories'],
        summary: 'Lấy danh sách dòng nhạc / thể loại sự kiện',
        responses: {
          200: {
            description: 'Danh sách thể loại',
            content: {
              'application/json': {
                schema: { type: 'array', items: { $ref: '#/components/schemas/Category' } },
              },
            },
          },
        },
      },
    },
    '/api/events': {
      get: {
        tags: ['Events'],
        summary: 'Lấy danh sách sự kiện (hỗ trợ lọc khu vực & tìm kiếm đa tiêu chí)',
        description:
          'Trả về mảng sự kiện (kèm `X-Total-Count` header). Nếu truyền `includeMeta=true`, trả về object gồm thông tin phân trang.',
        parameters: [
          { name: 'region', in: 'query', description: 'Mã khu vực (HCM, HN, DL, DN hoặc ALL)', schema: { type: 'string' } },
          { name: 'category', in: 'query', description: 'Mã thể loại (LIVE_CONCERT, ACOUSTIC, EDM, RAP_HIPHOP, SYMPHONY)', schema: { type: 'string' } },
          { name: 'q', in: 'query', description: 'Từ khóa tìm kiếm (tên show, nghệ sĩ, địa điểm, mô tả - không phân biệt dấu)', schema: { type: 'string' } },
          { name: 'artist', in: 'query', description: 'Lọc theo tên nghệ sĩ', schema: { type: 'string' } },
          { name: 'minPrice', in: 'query', description: 'Giá vé tối thiểu (VND)', schema: { type: 'integer' } },
          { name: 'maxPrice', in: 'query', description: 'Giá vé tối đa (VND)', schema: { type: 'integer' } },
          { name: 'dateFrom', in: 'query', description: 'Từ ngày (YYYY-MM-DD)', schema: { type: 'string', format: 'date' } },
          { name: 'dateTo', in: 'query', description: 'Đến ngày (YYYY-MM-DD)', schema: { type: 'string', format: 'date' } },
          { name: 'status', in: 'query', description: 'Trạng thái (HOT, AVAILABLE, ALMOST_FULL, SOLD_OUT)', schema: { type: 'string' } },
          { name: 'featured', in: 'query', description: 'Chỉ lấy sự kiện nổi bật', schema: { type: 'boolean' } },
          { name: 'sort', in: 'query', description: 'Sắp xếp kết quả', schema: { type: 'string', enum: ['date_asc', 'date_desc', 'price_asc', 'price_desc', 'featured'] } },
          { name: 'page', in: 'query', description: 'Số trang (mặc định 1)', schema: { type: 'integer', minimum: 1 } },
          { name: 'limit', in: 'query', description: 'Số phần tử mỗi trang (tối đa 100)', schema: { type: 'integer', minimum: 1, maximum: 100 } },
          { name: 'includeMeta', in: 'query', description: 'Trả về kèm metadata phân trang', schema: { type: 'boolean' } },
        ],
        responses: {
          200: {
            description: 'Danh sách sự kiện phù hợp',
            content: {
              'application/json': {
                schema: { type: 'array', items: { $ref: '#/components/schemas/Event' } },
              },
            },
          },
        },
      },
    },
    '/api/events/search': {
      get: {
        tags: ['Events'],
        summary: 'Tìm kiếm sự kiện đa tiêu chí (trả về kèm metadata phân trang)',
        parameters: [
          { name: 'q', in: 'query', description: 'Từ khóa tìm kiếm tên sự kiện, nghệ sĩ, địa điểm', schema: { type: 'string' } },
          { name: 'region', in: 'query', description: 'Mã khu vực', schema: { type: 'string' } },
          { name: 'category', in: 'query', description: 'Mã thể loại', schema: { type: 'string' } },
          { name: 'artist', in: 'query', description: 'Tên nghệ sĩ', schema: { type: 'string' } },
          { name: 'minPrice', in: 'query', description: 'Giá vé từ (VND)', schema: { type: 'integer' } },
          { name: 'maxPrice', in: 'query', description: 'Giá vé đến (VND)', schema: { type: 'integer' } },
          { name: 'dateFrom', in: 'query', description: 'Từ ngày (YYYY-MM-DD)', schema: { type: 'string', format: 'date' } },
          { name: 'dateTo', in: 'query', description: 'Đến ngày (YYYY-MM-DD)', schema: { type: 'string', format: 'date' } },
          { name: 'status', in: 'query', description: 'Trạng thái vé', schema: { type: 'string' } },
          { name: 'featured', in: 'query', schema: { type: 'boolean' } },
          { name: 'sort', in: 'query', schema: { type: 'string', enum: ['date_asc', 'date_desc', 'price_asc', 'price_desc', 'featured'] } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 10 } },
        ],
        responses: {
          200: {
            description: 'Kết quả tìm kiếm sự kiện',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/SearchEventsResponse' } },
            },
          },
        },
      },
    },
    '/api/events/{id}': {
      get: {
        tags: ['Events'],
        summary: 'Lấy chi tiết sự kiện & sơ đồ khu vực vé (zones)',
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string', example: 'EVT-01' } },
        ],
        responses: {
          200: {
            description: 'Chi tiết sự kiện',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Event' } } },
          },
          404: {
            description: 'Không tìm thấy sự kiện',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
          },
        },
      },
    },
    '/api/auth/register': {
      post: {
        tags: ['Auth'],
        summary: 'Đăng ký tài khoản mới',
        responses: { 200: { description: 'Đăng ký thành công' }, 400: { description: 'Thiếu thông tin' }, 409: { description: 'Email đã tồn tại' } },
      },
    },
    '/api/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Đăng nhập nhận Bearer Token',
        responses: { 200: { description: 'Đăng nhập thành công' }, 401: { description: 'Sai email hoặc mật khẩu' } },
      },
    },
    '/api/auth/me': {
      get: {
        tags: ['Auth'],
        summary: 'Lấy thông tin người dùng hiện tại',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Thông tin hồ sơ' }, 401: { description: 'Chưa xác thực' } },
      },
    },
    '/api/orders/hold': {
      post: {
        tags: ['Orders & Tickets'],
        summary: 'Giữ chỗ vé trong 10 phút',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Giữ chỗ thành công' }, 400: { description: 'Hết vé hoặc dữ liệu không hợp lệ' } },
      },
    },
    '/api/orders/{id}/pay': {
      post: {
        tags: ['Orders & Tickets'],
        summary: 'Thanh toán đơn hàng và xuất vé QR',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Thanh toán thành công' } },
      },
    },
    '/api/tickets/my': {
      get: {
        tags: ['Orders & Tickets'],
        summary: 'Lấy danh sách vé của tôi',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Danh sách vé QR' } },
      },
    },
    '/api/admin/events': {
      post: {
        tags: ['Admin'],
        summary: 'Tạo sự kiện mới (ADMIN / ORGANIZER)',
        security: [{ bearerAuth: [] }],
        responses: { 201: { description: 'Tạo sự kiện thành công' }, 403: { description: 'Không có quyền' } },
      },
    },
    '/api/admin/events/{id}': {
      put: {
        tags: ['Admin'],
        summary: 'Cập nhật thông tin sự kiện (ADMIN / ORGANIZER)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Cập nhật thành công' } },
      },
      delete: {
        tags: ['Admin'],
        summary: 'Xóa sự kiện (ADMIN)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Đã xóa' } },
      },
    },
  },
};

export function setupSwagger(app) {
  app.get('/api-docs.json', (_req, res) => {
    res.json(swaggerSpec);
  });
  app.use(
    '/api-docs',
    swaggerUi.serve,
    swaggerUi.setup(swaggerSpec, {
      customSiteTitle: 'DKAL Music Ticket - Swagger API Docs',
    })
  );
}
