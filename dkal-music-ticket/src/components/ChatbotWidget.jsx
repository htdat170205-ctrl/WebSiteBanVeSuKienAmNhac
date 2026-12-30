// [DKAL-15] Giao diện Hỏi đáp & Gợi ý sự kiện thông minh kết nối Service Chatbot AI RAG/LLM ([DKAL-24])
import React, { useState, useRef, useEffect } from 'react';
import {
  Bot,
  Send,
  X,
  Sparkles,
  MapPin,
  Calendar,
  ChevronRight,
  RotateCcw,
  Maximize2,
  Minimize2,
  ShieldAlert,
  Database,
  Loader2,
  Ticket,
} from 'lucide-react';

const formatVND = (amount) => new Intl.NumberFormat('vi-VN').format(Number(amount) || 0) + 'đ';

const DEFAULT_QUICK_PROMPTS = [
  { label: 'Giá vé VIP ở SG', question: 'Giá vé hạng VIP các concert ở SG là bao nhiêu?' },
  { label: 'Concert dưới 1tr ở TP.HCM', question: 'Ở SG (TP.HCM) có concert nào giá dưới 1 triệu?' },
  { label: 'Indie/Acoustic Đà Lạt', question: 'Gợi ý đêm nhạc Indie/Acoustic nhẹ nhàng ở Đà Lạt' },
  { label: 'Show Hà Nội còn vé', question: 'Ở HN có sự kiện nào đang mở bán còn vé không?' },
  { label: 'Giữ chỗ 10p & vé QR', question: 'Quy định giữ chỗ 10 phút và nhận vé điện tử QR như thế nào?' },
];

// Render text hỗ trợ **in đậm** và `mã` gọn nhẹ, an toàn (không dùng dangerouslySetInnerHTML)
function RichMessageText({ text }) {
  const lines = String(text || '').split('\n');
  const renderInline = (line) => {
    const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
    return parts.map((part, i) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return (
          <strong key={i} className="font-bold text-white">
            {part.slice(2, -2)}
          </strong>
        );
      }
      if (part.startsWith('`') && part.endsWith('`')) {
        return (
          <code
            key={i}
            className="px-1 py-0.5 rounded bg-slate-900/90 text-emerald-300 font-mono text-[11px]"
          >
            {part.slice(1, -1)}
          </code>
        );
      }
      return <React.Fragment key={i}>{part}</React.Fragment>;
    });
  };

  return (
    <div className="space-y-1">
      {lines.map((line, idx) =>
        line.trim() === '' ? (
          <div key={idx} className="h-1.5" />
        ) : (
          <p key={idx} className="leading-relaxed break-words">
            {renderInline(line)}
          </p>
        )
      )}
    </div>
  );
}

// Fallback cục bộ nếu backend API tạm chưa kết nối
function buildOfflineFallbackReply(question, events = []) {
  const q = question.toLowerCase();
  const isSG = q.includes('sg') || q.includes('sài gòn') || q.includes('hcm') || q.includes('hồ chí minh');
  const isHN = q.includes('hà nội') || /\bhn\b/.test(q);
  const isDL = q.includes('đà lạt') || /\bđl\b/.test(q) || q.includes('acoustic') || q.includes('indie');
  const isDN = q.includes('đà nẵng') || /\bđn\b/.test(q);

  let matched = events;
  if (isSG) matched = events.filter((e) => e.regionId === 'HCM');
  else if (isHN) matched = events.filter((e) => e.regionId === 'HN');
  else if (isDL) matched = events.filter((e) => e.regionId === 'DL' || e.category === 'ACOUSTIC');
  else if (isDN) matched = events.filter((e) => e.regionId === 'DN');

  const top = matched.slice(0, 3);
  return {
    answer:
      top.length > 0
        ? `⚠️ Hiện không kết nối được API máy chủ, mình tra cứu nhanh từ dữ liệu trên trình duyệt và tìm thấy **${matched.length} sự kiện** phù hợp:`
        : '⚠️ Hiện không kết nối được API máy chủ. Vui lòng bật backend (`npm start`) để dùng đầy đủ dịch vụ Chatbot AI RAG.',
    mode: 'OFFLINE_FALLBACK',
    model: 'local-cache',
    guardrail: { grounded: true, triggered: false, reason: null },
    normalizedQuery: {},
    suggestedEvents: top.map((e) => ({
      id: e.id,
      title: e.title,
      regionId: e.regionId,
      regionName: e.regionName,
      dateDisplay: e.dateDisplay,
      minPrice: e.minPrice,
      maxPrice: e.maxPrice,
      status: e.status,
      statusLabel: e.statusLabel,
      image: e.image,
      highlightZone: e.zones?.[0] || null,
    })),
    followUpPrompts: ['Giá vé VIP ở SG bao nhiêu?', 'Show Indie/Acoustic ở Đà Lạt'],
    latencyMs: 1,
  };
}

const INITIAL_WELCOME_MESSAGE = {
  id: 'welcome',
  sender: 'bot',
  text:
    'Xin chào! Mình là **DKAL AI Assistant** kết nối trực tiếp dữ liệu sự kiện SQL Server 🎵.\n' +
    'Bạn có thể hỏi giá vé **VIP/SVIP** theo khu vực (hỗ trợ viết tắt `SG`, `HN`, `Đà Lạt`, `Đà Nẵng`), lọc theo **ngân sách**, **dòng nhạc / ca sĩ** hoặc hỏi **quy định giữ chỗ 10 phút & vé QR**.',
  mode: 'RAG_LOCAL',
  guardrail: { grounded: true, triggered: false },
  suggestedEvents: [],
  followUpPrompts: [],
};

export default function ChatbotWidget({ apiUrl, events = [], onSelectEvent }) {
  const [isOpen, setIsOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [engineLabel, setEngineLabel] = useState('SQL Server RAG');
  const [quickPrompts, setQuickPrompts] = useState(DEFAULT_QUICK_PROMPTS);
  const [messages, setMessages] = useState([INITIAL_WELCOME_MESSAGE]);

  const scrollEndRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading, isOpen]);

  // Lấy danh sách gợi ý & trạng thái engine từ backend [DKAL-24]
  useEffect(() => {
    if (!apiUrl) return;
    fetch(`${apiUrl}/chatbot/suggestions`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.engine) setEngineLabel(data.engine);
        if (Array.isArray(data?.suggestions) && data.suggestions.length > 0) {
          setQuickPrompts(data.suggestions);
        }
      })
      .catch(() => {
        // giữ danh sách gợi ý mặc định
      });
  }, [apiUrl]);

  const handleResetChat = () => {
    setMessages([INITIAL_WELCOME_MESSAGE]);
    setInput('');
  };

  const handleSend = async (customQuestion) => {
    const questionText = (customQuestion ?? input).trim();
    if (!questionText || loading) return;

    const userMsg = {
      id: `u-${Date.now()}`,
      sender: 'user',
      text: questionText,
    };

    const historyPayload = messages
      .filter((m) => m.id !== 'welcome')
      .slice(-6)
      .map((m) => ({ sender: m.sender, text: m.text }));

    setMessages((prev) => [...prev, userMsg]);
    if (!customQuestion) setInput('');
    setLoading(true);

    try {
      const res = await fetch(`${apiUrl}/chatbot/ask`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: questionText,
          history: historyPayload,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();

      setMessages((prev) => [
        ...prev,
        {
          id: `b-${Date.now()}`,
          sender: 'bot',
          text: data.answer,
          mode: data.mode,
          model: data.model,
          intent: data.intent,
          normalizedQuery: data.normalizedQuery || {},
          guardrail: data.guardrail || { grounded: true, triggered: false },
          sources: data.sources || [],
          suggestedEvents: data.suggestedEvents || [],
          followUpPrompts: data.followUpPrompts || [],
          latencyMs: data.latencyMs,
        },
      ]);
    } catch {
      const fallback = buildOfflineFallbackReply(questionText, events);
      setMessages((prev) => [
        ...prev,
        {
          id: `b-${Date.now()}`,
          sender: 'bot',
          text: fallback.answer,
          mode: fallback.mode,
          guardrail: fallback.guardrail,
          normalizedQuery: fallback.normalizedQuery,
          suggestedEvents: fallback.suggestedEvents,
          followUpPrompts: fallback.followUpPrompts,
          latencyMs: fallback.latencyMs,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenSuggestedEvent = (eventId) => {
    const found = events.find((e) => e.id === eventId);
    if (found && onSelectEvent) {
      onSelectEvent(found);
      if (window.innerWidth < 768) {
        setIsOpen(false);
      }
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-40">
      {isOpen ? (
        <div
          className={`${
            isExpanded ? 'w-[92vw] sm:w-[460px] h-[78vh] max-h-[680px]' : 'w-[92vw] sm:w-[400px] h-[560px]'
          } bg-slate-900 border border-slate-700/90 rounded-2xl shadow-2xl shadow-black/50 overflow-hidden flex flex-col transition-all duration-200`}
        >
          {/* Header */}
          <div className="px-4 py-3 bg-gradient-to-r from-violet-600 via-indigo-600 to-emerald-600 text-white flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-white/15 backdrop-blur flex items-center justify-center shrink-0">
                <Bot className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h4 className="text-xs font-extrabold truncate">Trợ Lý Chatbot AI (DKAL)</h4>
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-emerald-400/25 text-emerald-100 border border-emerald-300/30 shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 animate-pulse" />
                    RAG
                  </span>
                </div>
                <p className="text-[10px] text-indigo-100/90 truncate">
                  {engineLabel} • Chống ảo giác AI
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleResetChat}
                title="Làm mới cuộc trò chuyện"
                className="p-1.5 rounded-lg hover:bg-white/15 transition"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setIsExpanded((v) => !v)}
                title={isExpanded ? 'Thu gọn khung chat' : 'Mở rộng khung chat'}
                className="p-1.5 rounded-lg hover:bg-white/15 transition hidden sm:inline-flex"
              >
                {isExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                title="Đóng Chatbot"
                className="p-1.5 rounded-lg hover:bg-white/15 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Thanh gợi ý nhanh phía trên */}
          <div className="px-3 py-2 bg-slate-900/95 border-b border-slate-800 flex items-center gap-1.5 overflow-x-auto shrink-0">
            <Sparkles className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            {quickPrompts.map((item, idx) => (
              <button
                key={idx}
                type="button"
                disabled={loading}
                onClick={() => handleSend(item.question)}
                className="px-2.5 py-1 rounded-full bg-slate-800 hover:bg-emerald-500/20 hover:text-emerald-300 border border-slate-700 hover:border-emerald-500/40 text-[11px] font-medium text-slate-300 whitespace-nowrap transition shrink-0"
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* Nội dung tin nhắn */}
          <div className="flex-1 p-3 overflow-y-auto space-y-3 bg-slate-950 text-xs">
            {messages.map((m, idx) => {
              const isUser = m.sender === 'user';
              const isLast = idx === messages.length - 1;
              const nq = m.normalizedQuery || {};
              const hasNormalizedTags =
                nq.regionName || nq.categoryName || nq.tierFilter || nq.maxBudget || nq.minBudget || (nq.matchedArtists?.length > 0);

              return (
                <div key={m.id || idx} className="space-y-2">
                  <div className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-[90%] rounded-2xl px-3 py-2.5 ${
                        isUser
                          ? 'bg-emerald-500 text-slate-950 font-semibold rounded-br-sm'
                          : 'bg-slate-900 text-slate-200 border border-slate-800 rounded-bl-sm'
                      }`}
                    >
                      {/* Guardrail badge nếu kích hoạt chống ảo giác */}
                      {!isUser && m.guardrail?.triggered && (
                        <div className="mb-2 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[10px] font-semibold">
                          <ShieldAlert className="w-3 h-3 shrink-0" />
                          <span>Guardrail bảo vệ dữ liệu: {m.guardrail.reason}</span>
                        </div>
                      )}

                      {/* Tags chuẩn hóa truy vấn RAG (VD: SG -> TP. Hồ Chí Minh) */}
                      {!isUser && hasNormalizedTags && (
                        <div className="mb-2 flex flex-wrap gap-1">
                          {nq.regionName && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[10px] font-semibold">
                              📍 {nq.regionName}
                              {nq.matchedAlias && nq.matchedAlias.toLowerCase() !== nq.regionName.toLowerCase()
                                ? ` (${nq.matchedAlias.toUpperCase()})`
                                : ''}
                            </span>
                          )}
                          {nq.categoryName && (
                            <span className="px-1.5 py-0.5 rounded bg-violet-500/15 text-violet-300 border border-violet-500/30 text-[10px] font-semibold">
                              🎵 {nq.categoryName}
                            </span>
                          )}
                          {nq.tierFilter && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[10px] font-semibold">
                              🎫 Hạng {nq.tierFilter}
                            </span>
                          )}
                          {nq.maxBudget && (
                            <span className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30 text-[10px] font-semibold">
                              ≤ {formatVND(nq.maxBudget)}
                            </span>
                          )}
                          {nq.minBudget && (
                            <span className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30 text-[10px] font-semibold">
                              ≥ {formatVND(nq.minBudget)}
                            </span>
                          )}
                          {nq.matchedArtists?.map((a) => (
                            <span
                              key={a}
                              className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-300 border border-rose-500/30 text-[10px] font-semibold"
                            >
                              🎤 {a}
                            </span>
                          ))}
                        </div>
                      )}

                      {isUser ? (
                        <p className="leading-relaxed whitespace-pre-line">{m.text}</p>
                      ) : (
                        <RichMessageText text={m.text} />
                      )}

                      {/* Footer nguồn dữ liệu RAG & thời gian phản hồi */}
                      {!isUser && m.id !== 'welcome' && (
                        <div className="mt-2 pt-1.5 border-t border-slate-800/90 flex items-center justify-between text-[10px] text-slate-500">
                          <span className="inline-flex items-center gap-1">
                            <Database className="w-3 h-3 text-emerald-500" />
                            {m.mode === 'RAG_LLM'
                              ? `RAG + ${m.model || 'LLM'}`
                              : m.mode === 'OFFLINE_FALLBACK'
                                ? 'Chế độ ngoại tuyến'
                                : 'SQL Server RAG'}
                          </span>
                          {typeof m.latencyMs === 'number' && <span>{m.latencyMs}ms</span>}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Thẻ gợi ý sự kiện bấm được để mở ngay Chi tiết & Zone Map [DKAL-15] */}
                  {!isUser && Array.isArray(m.suggestedEvents) && m.suggestedEvents.length > 0 && (
                    <div className="space-y-2 pl-1">
                      {m.suggestedEvents.map((ev) => {
                        const isSoldOut = ev.status === 'SOLD_OUT';
                        return (
                          <div
                            key={ev.id}
                            className="rounded-xl bg-slate-900/95 border border-slate-800 hover:border-emerald-500/50 p-2.5 transition flex gap-2.5 items-center"
                          >
                            <img
                              src={ev.image}
                              alt={ev.title}
                              className={`w-14 h-14 rounded-lg object-cover shrink-0 ${
                                isSoldOut ? 'grayscale opacity-60' : ''
                              }`}
                            />
                            <div className="min-w-0 flex-1">
                              <p className="text-[11px] font-bold text-white line-clamp-1" title={ev.title}>
                                {ev.title}
                              </p>
                              <div className="flex items-center gap-2 text-[10px] text-slate-400 mt-0.5">
                                <span className="inline-flex items-center gap-0.5 text-emerald-400 font-semibold">
                                  <MapPin className="w-2.5 h-2.5" />
                                  {ev.regionName}
                                </span>
                                <span className="inline-flex items-center gap-0.5 truncate">
                                  <Calendar className="w-2.5 h-2.5" />
                                  {ev.dateDisplay}
                                </span>
                              </div>
                              <div className="mt-1 flex items-center justify-between gap-2">
                                <span className="text-[11px] font-extrabold text-emerald-400 truncate">
                                  {ev.highlightZone
                                    ? `${ev.highlightZone.name}: ${formatVND(ev.highlightZone.price)}`
                                    : `Từ ${formatVND(ev.minPrice)}`}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleOpenSuggestedEvent(ev.id)}
                                  className={`inline-flex items-center gap-0.5 px-2 py-1 rounded-lg text-[10px] font-bold shrink-0 transition ${
                                    isSoldOut
                                      ? 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                                      : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                                  }`}
                                >
                                  <Ticket className="w-3 h-3" />
                                  <span>{isSoldOut ? 'Xem' : 'Đặt vé'}</span>
                                  <ChevronRight className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Gợi ý câu hỏi tiếp theo cho tin nhắn bot mới nhất */}
                  {!isUser && isLast && Array.isArray(m.followUpPrompts) && m.followUpPrompts.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pl-1 pt-0.5">
                      {m.followUpPrompts.map((prompt, pIdx) => (
                        <button
                          key={pIdx}
                          type="button"
                          disabled={loading}
                          onClick={() => handleSend(prompt)}
                          className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-emerald-300 border border-slate-800 hover:border-emerald-500/40 text-[11px] transition text-left"
                        >
                          ↳ {prompt}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}

            {/* Đang truy xuất RAG */}
            {loading && (
              <div className="flex justify-start">
                <div className="inline-flex items-center gap-2 px-3 py-2 rounded-2xl bg-slate-900 border border-slate-800 text-slate-300 text-[11px]">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-400" />
                  <span>Đang truy xuất dữ liệu SQL Server & tổng hợp câu trả lời...</span>
                </div>
              </div>
            )}

            <div ref={scrollEndRef} />
          </div>

          {/* Ô nhập câu hỏi */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="p-2.5 bg-slate-900 border-t border-slate-800 flex items-center gap-2 shrink-0"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={loading}
              placeholder="Hỏi giá vé VIP ở SG, show dưới 1tr, Hà Anh Tuấn..."
              className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="p-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 transition shrink-0"
              title="Gửi câu hỏi"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="group flex items-center gap-2.5 px-4 py-3 rounded-full bg-gradient-to-r from-violet-600 via-indigo-600 to-emerald-600 hover:brightness-110 text-white font-bold text-xs shadow-xl shadow-indigo-500/30 transition hover:scale-105"
        >
          <span className="relative flex h-2.5 w-2.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-300 opacity-75" />
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-400" />
          </span>
          <Bot className="w-5 h-5" />
          <span>Hỏi Chatbot AI</span>
        </button>
      )}
    </div>
  );
}
