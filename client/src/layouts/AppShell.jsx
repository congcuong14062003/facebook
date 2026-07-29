import { useEffect, useMemo, useState } from "react";
import {
  Bell,
  Bookmark,
  House,
  LogOut,
  Menu,
  MessageCircle,
  Moon,
  ShieldCheck,
  Sun,
  UserRound,
  Users,
  UsersRound,
  X,
} from "lucide-react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import BrandLogo from "../components/common/BrandLogo";
import Avatar from "../components/common/Avatar";
import SearchBox from "../components/navigation/SearchBox";
import UserCard from "../components/common/UserCard";
import { useAuth } from "../store/AuthContext";
import { useTheme } from "../store/ThemeContext";
import { useToast } from "../store/ToastContext";
import { api, apiMessage } from "../services/api";
import { getSocket } from "../services/socket";

const navigation = [
  { to: "/", label: "Bảng tin", icon: House, end: true },
  { to: "/friends", label: "Bạn bè", icon: UsersRound },
  { to: "/messages", label: "Tin nhắn", icon: MessageCircle },
  { to: "/groups", label: "Nhóm cộng đồng", icon: Users },
  { to: "/saved", label: "Đã lưu", icon: Bookmark },
];

export default function AppShell() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { show } = useToast();
  const queryClient = useQueryClient();
  const location = useLocation();
  const [mobileMenu, setMobileMenu] = useState(false);
  const [accountMenu, setAccountMenu] = useState(false);

  const notifications = useQuery({
    queryKey: ["notifications", 1],
    queryFn: () => api.get("/notifications?limit=10").then((response) => response.data),
    refetchInterval: 60_000,
  });
  const friends = useQuery({
    queryKey: ["friends"],
    queryFn: () => api.get("/friends").then((response) => response.data.data),
  });
  const suggestions = useQuery({
    queryKey: ["friend-suggestions"],
    queryFn: () => api.get("/friends/suggestions?limit=4").then((response) => response.data.data),
  });

  useEffect(() => {
    setMobileMenu(false);
    setAccountMenu(false);
  }, [location.pathname]);

  useEffect(() => {
    const socket = getSocket();
    const onNotification = () => {
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      show("Bạn có thông báo mới", "info");
    };
    const onPresence = (payload) => {
      queryClient.setQueryData(["friends"], (current = []) =>
        current.map((friend) =>
          friend.id === payload.userId ? { ...friend, isOnline: payload.isOnline, lastActiveAt: payload.lastActiveAt } : friend,
        ),
      );
    };
    socket.on("notification:new", onNotification);
    socket.on("presence:update", onPresence);
    return () => {
      socket.off("notification:new", onNotification);
      socket.off("presence:update", onPresence);
    };
  }, [queryClient, show]);

  const onlineFriends = useMemo(
    () => (friends.data || []).filter((friend) => friend.isOnline).slice(0, 8),
    [friends.data],
  );
  const addFriend = useMutation({
    mutationFn: (id) => api.post(`/friends/${id}`),
    onSuccess: (_response, id) => {
      queryClient.setQueryData(["friend-suggestions"], (current = []) => current.filter((userItem) => userItem.id !== id));
      show("Đã gửi lời mời kết bạn");
    },
    onError: (error) => show(apiMessage(error), "error"),
  });

  const NavItems = () => (
    <>
      {navigation.map(({ to, label, icon: Icon, end }) => (
        <NavLink key={to} to={to} end={end} className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}>
          <Icon className="h-5 w-5" />
          <span>{label}</span>
        </NavLink>
      ))}
      {["ADMIN", "MODERATOR"].includes(user.role) && (
        <NavLink to="/admin" className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}>
          <ShieldCheck className="h-5 w-5" />
          <span>Quản trị</span>
        </NavLink>
      )}
    </>
  );

  return (
    <div className="min-h-screen">
      <header className="fixed inset-x-0 top-0 z-50 h-16 border-b border-slate-200/70 bg-white/90 backdrop-blur-xl dark:border-white/10 dark:bg-[#17161f]/90">
        <div className="mx-auto flex h-full max-w-[1500px] items-center gap-3 px-3 sm:px-5">
          <button onClick={() => setMobileMenu(true)} className="rounded-xl p-2 text-slate-600 hover:bg-slate-100 dark:hover:bg-white/10 lg:hidden" aria-label="Mở menu"><Menu className="h-6 w-6" /></button>
          <BrandLogo compact={false} />
          <div className="ml-3 hidden flex-1 sm:block"><SearchBox /></div>
          <div className="ml-auto flex items-center gap-1.5">
            <button onClick={toggleTheme} className="rounded-xl p-2.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10" aria-label={theme === "dark" ? "Bật giao diện sáng" : "Bật giao diện tối"}>
              {theme === "dark" ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
            </button>
            <Link to="/notifications" className="relative rounded-xl p-2.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10" aria-label="Thông báo">
              <Bell className="h-5 w-5" />
              {(notifications.data?.meta?.unread || 0) > 0 && <span className="absolute right-1 top-1 grid min-h-4 min-w-4 place-items-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white">{Math.min(notifications.data.meta.unread, 99)}</span>}
            </Link>
            <div className="relative">
              <button onClick={() => setAccountMenu((value) => !value)} className="ml-1 rounded-full" aria-label="Menu tài khoản"><Avatar user={user} size="sm" showStatus /></button>
              {accountMenu && (
                <div className="absolute right-0 top-12 w-64 rounded-2xl border border-slate-200 bg-white p-2 shadow-2xl dark:border-white/10 dark:bg-[#24222e]">
                  <Link to={`/profile/${user.username}`} className="flex items-center gap-3 rounded-xl p-3 hover:bg-slate-100 dark:hover:bg-white/10"><Avatar user={user} /><div className="min-w-0"><p className="truncate text-sm font-bold">{user.fullName}</p><p className="text-xs text-slate-500">Xem trang cá nhân</p></div></Link>
                  <Link to="/settings" className="nav-item"><UserRound className="h-5 w-5" /> Cài đặt tài khoản</Link>
                  <button onClick={logout} className="nav-item w-full text-red-600"><LogOut className="h-5 w-5" /> Đăng xuất</button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-[1500px] gap-6 px-3 pb-24 pt-20 sm:px-5 lg:pb-8">
        <aside className="sticky top-20 hidden h-[calc(100vh-6rem)] w-60 shrink-0 flex-col lg:flex">
          <nav className="space-y-1"><NavItems /></nav>
          <div className="mt-auto rounded-2xl bg-gradient-to-br from-brand-600 to-brand-800 p-4 text-white shadow-glow">
            <p className="text-sm font-bold">Kết nối tích cực</p>
            <p className="mt-1 text-xs leading-5 text-white/75">Chia sẻ điều có ích và tôn trọng mọi thành viên trong cộng đồng.</p>
          </div>
          <p className="mt-4 px-2 text-[11px] leading-5 text-slate-400">ConnectHub © 2026 · Quyền riêng tư · Điều khoản</p>
        </aside>

        <main className="min-w-0 flex-1"><Outlet /></main>

        <aside className="sticky top-20 hidden h-[calc(100vh-6rem)] w-72 shrink-0 overflow-y-auto xl:block">
          <section className="surface p-4">
            <div className="mb-2 flex items-center justify-between"><h2 className="text-sm font-bold">Đang hoạt động</h2><span className="text-xs text-emerald-500">{onlineFriends.length} online</span></div>
            {onlineFriends.length ? onlineFriends.map((friend) => <UserCard key={friend.id} user={friend} compact />) : <p className="py-5 text-center text-xs text-slate-500">Chưa có bạn bè đang online.</p>}
          </section>
          <section className="surface mt-4 p-4">
            <div className="mb-2 flex items-center justify-between"><h2 className="text-sm font-bold">Có thể bạn quen</h2><Link to="/friends" className="text-xs font-semibold text-brand-600">Xem tất cả</Link></div>
            {(suggestions.data || []).map((suggestion) => <UserCard key={suggestion.id} user={suggestion} compact primaryLabel="Kết bạn" loading={addFriend.isPending && addFriend.variables === suggestion.id} onPrimary={() => addFriend.mutate(suggestion.id)} />)}
          </section>
        </aside>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-50 flex h-16 items-center justify-around border-t border-slate-200 bg-white/95 px-2 backdrop-blur-xl dark:border-white/10 dark:bg-[#17161f]/95 lg:hidden">
        {navigation.slice(0, 5).map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} className={({ isActive }) => `flex min-w-14 flex-col items-center gap-1 rounded-xl px-2 py-1.5 text-[10px] font-semibold ${isActive ? "text-brand-600" : "text-slate-500"}`}>
            <Icon className="h-5 w-5" /><span>{label.split(" ")[0]}</span>
          </NavLink>
        ))}
      </nav>

      {mobileMenu && (
        <div className="fixed inset-0 z-[80] bg-slate-950/40 lg:hidden" onMouseDown={(event) => event.target === event.currentTarget && setMobileMenu(false)}>
          <aside className="h-full w-[min(320px,88vw)] animate-slide-up bg-white p-4 shadow-2xl dark:bg-[#1b1a24]">
            <div className="mb-6 flex items-center justify-between"><BrandLogo /><button onClick={() => setMobileMenu(false)} className="rounded-xl p-2 hover:bg-slate-100 dark:hover:bg-white/10" aria-label="Đóng menu"><X /></button></div>
            <div className="mb-5 sm:hidden"><SearchBox compact /></div>
            <nav className="space-y-1"><NavItems /></nav>
          </aside>
        </div>
      )}
    </div>
  );
}

