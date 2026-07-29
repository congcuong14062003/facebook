const rtf = new Intl.RelativeTimeFormat("vi", { numeric: "auto" });

export const relativeTime = (value) => {
  if (!value) return "";
  const timestamp = new Date(value).getTime();
  if (!Number.isFinite(timestamp)) return "";

  const seconds = Math.round((timestamp - Date.now()) / 1000);
  const ranges = [
    ["year", 31_536_000],
    ["month", 2_592_000],
    ["week", 604_800],
    ["day", 86_400],
    ["hour", 3_600],
    ["minute", 60],
  ];
  for (const [unit, size] of ranges) {
    if (Math.abs(seconds) >= size) return rtf.format(Math.round(seconds / size), unit);
  }
  return "vừa xong";
};

export const avatarUrl = (user) => user?.profile?.avatarUrl || user?.avatarUrl || null;

export const initials = (name = "?") =>
  name
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

export const absoluteMediaUrl = (url) => {
  if (!url || /^(https?:|data:|blob:)/.test(url)) return url;
  const apiUrl = import.meta.env.VITE_API_URL || "/api";
  const base = apiUrl.startsWith("http") ? new URL(apiUrl).origin : window.location.origin;
  return `${base}${url.startsWith("/") ? "" : "/"}${url}`;
};

export const privacyLabel = {
  PUBLIC: "Công khai",
  FRIENDS: "Bạn bè",
  ONLY_ME: "Chỉ mình tôi",
  FRIENDS_EXCEPT: "Bạn bè ngoại trừ",
  SPECIFIC: "Người được chọn",
};

export const reactionMeta = {
  LIKE: { emoji: "👍", label: "Thích", color: "text-blue-600" },
  LOVE: { emoji: "💜", label: "Yêu thích", color: "text-fuchsia-600" },
  HAHA: { emoji: "😆", label: "Haha", color: "text-amber-600" },
  WOW: { emoji: "😮", label: "Wow", color: "text-amber-600" },
  SAD: { emoji: "😢", label: "Buồn", color: "text-amber-600" },
  ANGRY: { emoji: "😠", label: "Phẫn nộ", color: "text-red-600" },
};
