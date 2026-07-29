import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  Video,
  VideoOff,
} from "lucide-react";
import Avatar from "../components/common/Avatar";
import { connectSocket, getSocket } from "../services/socket";
import { useAuth } from "./AuthContext";
import { useToast } from "./ToastContext";

const CallContext = createContext(null);

const statusLabel = {
  PREPARING: "Đang chuẩn bị thiết bị…",
  INCOMING: "Cuộc gọi đến",
  RINGING: "Đang đổ chuông…",
  CONNECTING: "Đang kết nối…",
  ACTIVE: "Đã kết nối",
};

const endReasonLabel = {
  REJECTED: "Cuộc gọi đã bị từ chối",
  BUSY: "Người dùng đang bận",
  NO_ANSWER: "Không có người trả lời",
  DISCONNECTED: "Kết nối cuộc gọi đã mất",
};

const mediaErrorMessage = (error) => {
  if (["NotFoundError", "DevicesNotFoundError"].includes(error?.name)) {
    return "Không tìm thấy micro hoặc camera. Hãy kiểm tra thiết bị trong Cài đặt Windows.";
  }
  if (["NotAllowedError", "PermissionDeniedError"].includes(error?.name)) {
    return "Bạn cần cho phép ConnectHub truy cập micro/camera trong trình duyệt.";
  }
  if (["NotReadableError", "TrackStartError"].includes(error?.name)) {
    return "Micro hoặc camera đang được ứng dụng khác sử dụng.";
  }
  if (error?.name === "OverconstrainedError") {
    return "Thiết bị không hỗ trợ cấu hình âm thanh/video được yêu cầu.";
  }
  return error?.message || "Không thể mở micro hoặc camera.";
};

function CallOverlay({
  call,
  localStream,
  remoteStream,
  muted,
  cameraOff,
  onAccept,
  onReject,
  onEnd,
  onToggleMute,
  onToggleCamera,
}) {
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const remoteAudioRef = useRef(null);

  useEffect(() => {
    if (localVideoRef.current) localVideoRef.current.srcObject = localStream;
  }, [localStream]);

  useEffect(() => {
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = remoteStream;
    if (remoteAudioRef.current) remoteAudioRef.current.srcObject = remoteStream;
  }, [remoteStream]);

  if (!call) return null;
  const incoming = call.status === "INCOMING";
  const videoCall = call.mode === "VIDEO";

  return (
    <div
      className="fixed inset-0 z-[120] grid place-items-center bg-slate-950/80 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label={videoCall ? "Cuộc gọi video" : "Cuộc gọi thoại"}
    >
      <div className="relative flex min-h-[440px] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-white/10 bg-[#17161f] text-white shadow-2xl">
        {videoCall && call.status !== "INCOMING" ? (
          <div className="relative min-h-0 flex-1 bg-black">
            {remoteStream ? (
              <video
                ref={remoteVideoRef}
                autoPlay
                playsInline
                className="h-full min-h-[360px] w-full object-cover"
              />
            ) : (
              <div className="grid h-full min-h-[360px] place-items-center">
                <Avatar user={call.peer} size="xl" />
              </div>
            )}
            {localStream && (
              <video
                ref={localVideoRef}
                autoPlay
                muted
                playsInline
                className="absolute bottom-4 right-4 h-36 w-28 rounded-2xl border border-white/20 bg-black object-cover shadow-xl sm:h-44 sm:w-36"
              />
            )}
          </div>
        ) : (
          <div className="grid flex-1 place-items-center px-6 py-12 text-center">
            <div>
              <div className={incoming || call.status === "RINGING" ? "animate-pulse" : ""}>
                <Avatar user={call.peer} size="xl" />
              </div>
              <h2 className="mt-5 text-2xl font-black">{call.peer?.fullName || "Người dùng"}</h2>
              <p className="mt-2 text-sm text-white/60">
                {videoCall ? "Cuộc gọi video" : "Cuộc gọi thoại"} · {statusLabel[call.status]}
              </p>
              {!videoCall && <audio ref={remoteAudioRef} autoPlay />}
            </div>
          </div>
        )}

        {videoCall && call.status !== "INCOMING" && (
          <div className="pointer-events-none absolute left-5 top-5">
            <p className="text-lg font-bold">{call.peer?.fullName}</p>
            <p className="text-sm text-white/60">{statusLabel[call.status]}</p>
          </div>
        )}

        <div className="flex items-center justify-center gap-3 border-t border-white/10 bg-black/30 px-4 py-5">
          {incoming ? (
            <>
              <button
                onClick={onReject}
                className="grid h-14 w-14 place-items-center rounded-full bg-red-500 hover:bg-red-600"
                aria-label="Từ chối cuộc gọi"
              >
                <PhoneOff className="h-6 w-6" />
              </button>
              <button
                onClick={onAccept}
                className="grid h-14 w-14 place-items-center rounded-full bg-emerald-500 hover:bg-emerald-600"
                aria-label="Chấp nhận cuộc gọi"
              >
                {videoCall ? <Video className="h-6 w-6" /> : <Phone className="h-6 w-6" />}
              </button>
            </>
          ) : (
            <>
              <button
                onClick={onToggleMute}
                className={`grid h-12 w-12 place-items-center rounded-full ${
                  muted ? "bg-white text-slate-900" : "bg-white/15 hover:bg-white/25"
                }`}
                aria-label={muted ? "Bật mic" : "Tắt mic"}
              >
                {muted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
              </button>
              {videoCall && (
                <button
                  onClick={onToggleCamera}
                  className={`grid h-12 w-12 place-items-center rounded-full ${
                    cameraOff ? "bg-white text-slate-900" : "bg-white/15 hover:bg-white/25"
                  }`}
                  aria-label={cameraOff ? "Bật camera" : "Tắt camera"}
                >
                  {cameraOff ? <VideoOff className="h-5 w-5" /> : <Video className="h-5 w-5" />}
                </button>
              )}
              <button
                onClick={onEnd}
                className="grid h-14 w-14 place-items-center rounded-full bg-red-500 hover:bg-red-600"
                aria-label="Kết thúc cuộc gọi"
              >
                <PhoneOff className="h-6 w-6" />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function CallProvider({ children }) {
  const { user } = useAuth();
  const { show } = useToast();
  const [call, setCall] = useState(null);
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const callRef = useRef(null);
  const localStreamRef = useRef(null);
  const peerConnectionRef = useRef(null);
  const pendingCandidatesRef = useRef([]);
  const preparingRef = useRef(false);

  const updateCall = useCallback((value) => {
    const next = typeof value === "function" ? value(callRef.current) : value;
    callRef.current = next;
    setCall(next);
    return next;
  }, []);

  const releaseResources = useCallback(() => {
    if (peerConnectionRef.current) {
      peerConnectionRef.current.onicecandidate = null;
      peerConnectionRef.current.ontrack = null;
      peerConnectionRef.current.onconnectionstatechange = null;
      peerConnectionRef.current.close();
      peerConnectionRef.current = null;
    }
    localStreamRef.current?.getTracks().forEach((track) => track.stop());
    localStreamRef.current = null;
    pendingCandidatesRef.current = [];
    preparingRef.current = false;
    setLocalStream(null);
    setRemoteStream(null);
    setMuted(false);
    setCameraOff(false);
  }, []);

  const finishLocally = useCallback(() => {
    releaseResources();
    updateCall(null);
  }, [releaseResources, updateCall]);

  const createPeerConnection = useCallback(
    (callId) => {
      if (peerConnectionRef.current) return peerConnectionRef.current;
      const connection = new RTCPeerConnection({
        iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
      });
      localStreamRef.current
        ?.getTracks()
        .forEach((track) => connection.addTrack(track, localStreamRef.current));
      connection.onicecandidate = (event) => {
        if (event.candidate) {
          getSocket().emit("call:signal", {
            callId,
            signal: {
              type: "candidate",
              candidate: event.candidate.toJSON(),
            },
          });
        }
      };
      connection.ontrack = (event) => {
        const stream = event.streams[0] || new MediaStream([event.track]);
        setRemoteStream(stream);
      };
      connection.onconnectionstatechange = () => {
        if (connection.connectionState === "connected") {
          updateCall((current) => current && { ...current, status: "ACTIVE" });
        }
        if (connection.connectionState === "failed") {
          getSocket().emit("call:end", { callId, reason: "CONNECTION_FAILED" });
          finishLocally();
          show("Không thể duy trì kết nối cuộc gọi", "error");
        }
      };
      peerConnectionRef.current = connection;
      return connection;
    },
    [finishLocally, show, updateCall],
  );

  const getMedia = useCallback(async (mode) => {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error("Trình duyệt không hỗ trợ truy cập micro hoặc camera");
    }
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: mode === "VIDEO",
      });
    } catch (error) {
      if (mode !== "VIDEO" || !["NotFoundError", "DevicesNotFoundError"].includes(error?.name)) {
        throw error;
      }
      stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: false,
      });
      show("Không tìm thấy camera, cuộc gọi sẽ tiếp tục bằng micro", "info");
    }
    localStreamRef.current = stream;
    setLocalStream(stream);
    return stream;
  }, [show]);

  const startCall = useCallback(
    async ({ conversationId, peer, mode = "AUDIO" }) => {
      if (callRef.current || preparingRef.current) {
        show("Bạn đang ở trong một cuộc gọi khác", "error");
        return;
      }
      preparingRef.current = true;
      updateCall({ id: null, conversationId, peer, mode, status: "PREPARING", direction: "OUTGOING" });
      try {
        await getMedia(mode);
        const socket = connectSocket();
        socket.timeout(10_000).emit(
          "call:start",
          { conversationId, mode },
          (timeoutError, response) => {
            if (timeoutError || !response?.success) {
              finishLocally();
              show(response?.message || "Không thể bắt đầu cuộc gọi", "error");
              return;
            }
            preparingRef.current = false;
            updateCall({
              id: response.data.callId,
              conversationId,
              peer,
              mode,
              status: "RINGING",
              direction: "OUTGOING",
            });
          },
        );
      } catch (error) {
        finishLocally();
        show(mediaErrorMessage(error), "error");
      }
    },
    [finishLocally, getMedia, show, updateCall],
  );

  const acceptCall = useCallback(async () => {
    const current = callRef.current;
    if (!current || current.status !== "INCOMING") return;
    updateCall({ ...current, status: "PREPARING" });
    try {
      await getMedia(current.mode);
      if (callRef.current?.id !== current.id) {
        finishLocally();
        return;
      }
      createPeerConnection(current.id);
      getSocket()
        .timeout(10_000)
        .emit("call:accept", { callId: current.id }, (timeoutError, response) => {
          if (timeoutError || !response?.success) {
            finishLocally();
            show(response?.message || "Không thể nhận cuộc gọi", "error");
            return;
          }
          updateCall((activeCall) => activeCall && { ...activeCall, status: "CONNECTING" });
        });
    } catch (error) {
      getSocket().emit("call:reject", { callId: current.id, reason: "MEDIA_DENIED" });
      finishLocally();
      show(mediaErrorMessage(error), "error");
    }
  }, [createPeerConnection, finishLocally, getMedia, show, updateCall]);

  const rejectCall = useCallback(() => {
    const current = callRef.current;
    if (!current?.id) return finishLocally();
    getSocket().emit("call:reject", { callId: current.id, reason: "REJECTED" });
    finishLocally();
  }, [finishLocally]);

  const endCall = useCallback(() => {
    const current = callRef.current;
    if (current?.id) getSocket().emit("call:end", { callId: current.id });
    finishLocally();
  }, [finishLocally]);

  const toggleMute = useCallback(() => {
    const audioTracks = localStreamRef.current?.getAudioTracks() || [];
    const nextMuted = !muted;
    audioTracks.forEach((track) => {
      track.enabled = !nextMuted;
    });
    setMuted(nextMuted);
  }, [muted]);

  const toggleCamera = useCallback(() => {
    const videoTracks = localStreamRef.current?.getVideoTracks() || [];
    const nextCameraOff = !cameraOff;
    videoTracks.forEach((track) => {
      track.enabled = !nextCameraOff;
    });
    setCameraOff(nextCameraOff);
  }, [cameraOff]);

  useEffect(() => {
    if (!user) {
      finishLocally();
      return undefined;
    }
    const socket = connectSocket();

    const onIncoming = (payload) => {
      if (callRef.current || preparingRef.current) {
        socket.emit("call:reject", { callId: payload.callId, reason: "BUSY" });
        return;
      }
      updateCall({
        id: payload.callId,
        conversationId: payload.conversationId,
        peer: payload.caller,
        mode: payload.mode,
        status: "INCOMING",
        direction: "INCOMING",
      });
    };

    const onAccepted = async ({ callId }) => {
      const current = callRef.current;
      if (!current || current.id !== callId) return;
      try {
        updateCall({ ...current, status: "CONNECTING" });
        const connection = createPeerConnection(callId);
        const offer = await connection.createOffer();
        await connection.setLocalDescription(offer);
        socket.emit("call:signal", {
          callId,
          signal: { type: "offer", sdp: offer.sdp },
        });
      } catch {
        endCall();
        show("Không thể thiết lập cuộc gọi", "error");
      }
    };

    const onSignal = async ({ callId, signal }) => {
      const current = callRef.current;
      if (!current || current.id !== callId) return;
      try {
        const connection = createPeerConnection(callId);
        if (signal.type === "candidate") {
          const candidate = new RTCIceCandidate(signal.candidate);
          if (connection.remoteDescription) await connection.addIceCandidate(candidate);
          else pendingCandidatesRef.current.push(candidate);
          return;
        }
        await connection.setRemoteDescription({
          type: signal.type,
          sdp: signal.sdp,
        });
        for (const candidate of pendingCandidatesRef.current) {
          await connection.addIceCandidate(candidate);
        }
        pendingCandidatesRef.current = [];
        if (signal.type === "offer") {
          const answer = await connection.createAnswer();
          await connection.setLocalDescription(answer);
          socket.emit("call:signal", {
            callId,
            signal: { type: "answer", sdp: answer.sdp },
          });
        }
      } catch {
        endCall();
        show("Kết nối âm thanh/video thất bại", "error");
      }
    };

    const onRejected = ({ callId, reason }) => {
      if (callRef.current?.id !== callId) return;
      finishLocally();
      show(endReasonLabel[reason] || "Cuộc gọi đã bị từ chối", "info");
    };

    const onEnded = ({ callId, reason }) => {
      if (callRef.current?.id !== callId) return;
      finishLocally();
      show(endReasonLabel[reason] || "Cuộc gọi đã kết thúc", "info");
    };

    socket.on("call:incoming", onIncoming);
    socket.on("call:accepted", onAccepted);
    socket.on("call:signal", onSignal);
    socket.on("call:rejected", onRejected);
    socket.on("call:ended", onEnded);
    return () => {
      socket.off("call:incoming", onIncoming);
      socket.off("call:accepted", onAccepted);
      socket.off("call:signal", onSignal);
      socket.off("call:rejected", onRejected);
      socket.off("call:ended", onEnded);
    };
  }, [createPeerConnection, endCall, finishLocally, show, updateCall, user]);

  useEffect(() => () => releaseResources(), [releaseResources]);

  const value = useMemo(
    () => ({ call, startCall, acceptCall, rejectCall, endCall }),
    [acceptCall, call, endCall, rejectCall, startCall],
  );

  return (
    <CallContext.Provider value={value}>
      {children}
      <CallOverlay
        call={call}
        localStream={localStream}
        remoteStream={remoteStream}
        muted={muted}
        cameraOff={cameraOff}
        onAccept={acceptCall}
        onReject={rejectCall}
        onEnd={endCall}
        onToggleMute={toggleMute}
        onToggleCamera={toggleCamera}
      />
    </CallContext.Provider>
  );
}

export const useCall = () => useContext(CallContext);
