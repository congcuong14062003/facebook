import { useRef, useState } from "react";
import { ImagePlus, LoaderCircle, Paperclip, X } from "lucide-react";
import { api, apiMessage } from "../../services/api";
import { absoluteMediaUrl } from "../../utils/format";
import { useToast } from "../../store/ToastContext";

export default function UploadMedia({
  value = [],
  onChange,
  accept = "image/*,video/*",
  multiple = true,
  compact = false,
}) {
  const inputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const { show } = useToast();

  const upload = async (event) => {
    const selected = [...event.target.files];
    if (!selected.length) return;
    const formData = new FormData();
    selected.forEach((file) => formData.append("files", file));
    setUploading(true);
    try {
      const response = await api.post("/uploads", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      const media = response.data.data.map((item) => ({
        ...item,
        type: item.resourceType === "video" ? "VIDEO" : "IMAGE",
      }));
      onChange(multiple ? [...value, ...media] : media.slice(0, 1));
    } catch (error) {
      show(apiMessage(error, "Không thể tải tệp"), "error");
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  };

  return (
    <div>
      <input
        ref={inputRef}
        className="hidden"
        type="file"
        accept={accept}
        multiple={multiple}
        onChange={upload}
        aria-label="Chọn ảnh hoặc video"
      />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={uploading}
        className={`inline-flex items-center gap-2 rounded-xl font-semibold text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10 ${
          compact ? "p-2" : "px-3 py-2 text-sm"
        }`}
      >
        {uploading ? <LoaderCircle className="h-5 w-5 animate-spin" /> : accept.includes("image") ? <ImagePlus className="h-5 w-5 text-emerald-500" /> : <Paperclip className="h-5 w-5" />}
        {!compact && (uploading ? "Đang tải..." : "Ảnh / video")}
      </button>
      {value.length > 0 && (
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {value.map((item, index) => (
            <div key={`${item.url}-${index}`} className="relative aspect-square overflow-hidden rounded-xl bg-slate-100 dark:bg-white/5">
              {item.type === "VIDEO" ? (
                <video src={absoluteMediaUrl(item.url)} className="h-full w-full object-cover" />
              ) : (
                <img src={absoluteMediaUrl(item.url)} alt="" className="h-full w-full object-cover" />
              )}
              <button
                type="button"
                onClick={() => onChange(value.filter((_, itemIndex) => itemIndex !== index))}
                className="absolute right-2 top-2 rounded-full bg-slate-950/70 p-1.5 text-white"
                aria-label="Gỡ tệp"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

