import { useState } from "react";
import { Check, Copy, Download, ExternalLink, Loader2, Send, Smartphone } from "lucide-react";
import { toast } from "sonner";
import type { Video } from "@/lib/types";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const UPLOAD_URL: Record<string, { url: string; name: string }> = {
  TikTok: { url: "https://www.tiktok.com/tiktokstudio/upload", name: "TikTok" },
  "Instagram Reels": { url: "https://www.instagram.com/", name: "Instagram" },
  "YouTube Shorts": { url: "https://www.youtube.com/upload", name: "YouTube" },
};

const caption = (v: Video) => `${v.description}\n\n${v.hashtags.map((h) => `#${h}`).join(" ")}`.trim();

// "Ready to post": real MP4 + caption, shared to the phone's TikTok app (Web Share) or uploaded in a real TikTok window.
export function PostDialog({ v, open, onOpenChange }: { v: Video; open: boolean; onOpenChange: (o: boolean) => void }) {
  const [copied, setCopied] = useState(false);
  const [sharing, setSharing] = useState(false);
  const target = UPLOAD_URL[v.params.platform] ?? UPLOAD_URL.TikTok;
  const fileName = `${v.track_title.replace(/\W+/g, "-")}-${v.highlight.rank}.mp4`;
  const copy = async () => {
    try { await navigator.clipboard.writeText(caption(v)); setCopied(true); toast.success("Caption & hashtags copied"); } catch { toast.error("Clipboard blocked — select and copy the caption manually"); }
  };
  const shareFile = async () => {
    setSharing(true);
    try {
      const blob = await (await fetch(v.video_url)).blob();
      const file = new File([blob], fileName, { type: "video/mp4" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: v.track_title, text: caption(v) });
        toast.success("Shared — pick TikTok in the share sheet");
      } else {
        toast("Your browser can't share files directly — use Download + Open TikTok");
      }
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) toast.error("Sharing failed — use Download + Open TikTok");
    } finally { setSharing(false); }
  };
  const openUpload = () => {
    const w = window.open(target.url, "youhype-upload", "width=1100,height=820");
    if (!w) window.location.href = target.url;
  };
  const step = "flex w-full items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3 text-left text-sm transition-colors hover:bg-white/[0.07]";
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-lg" data-testid="post-dialog">
        <DialogHeader>
          <DialogTitle>Ready to post on {target.name}</DialogTitle>
          <DialogDescription>Real 9:16 MP4 with synced audio. Upload it in {target.name} with the caption below.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-[150px_1fr]">
          <video src={v.video_url} poster={v.thumb_url} controls playsInline className="aspect-[9/16] w-full rounded-2xl bg-black object-cover" data-testid="post-dialog-preview" onPlay={() => window.dispatchEvent(new Event("yh-video-play"))} />
          <div className="space-y-2">
            <button onClick={shareFile} className={step} data-testid="post-share-app"><Smartphone className="size-5 shrink-0 text-pink-300" />
              <span><b>Share to the {target.name} app</b><br /><span className="text-xs text-slate-400">Phones: sends the video file straight to the app's share sheet</span></span>
              {sharing && <Loader2 className="ml-auto size-4 animate-spin" />}</button>
            <a href={v.video_url} download={fileName} className={step} data-testid="post-download"><Download className="size-5 shrink-0 text-cyan-300" />
              <span><b>1 · Download MP4</b><br /><span className="text-xs text-slate-400">{v.params.duration}s · 540×960 · H.264 + AAC</span></span></a>
            <button onClick={copy} className={step} data-testid="post-copy-caption">{copied ? <Check className="size-5 shrink-0 text-lime-300" /> : <Copy className="size-5 shrink-0 text-lime-300" />}
              <span><b>2 · Copy caption & hashtags</b></span></button>
            <button onClick={openUpload} className={step} data-testid="post-open-platform"><ExternalLink className="size-5 shrink-0 text-orange-300" />
              <span><b>3 · Open {target.name} upload</b><br /><span className="text-xs text-slate-400">Opens the real {target.name} upload page in a new window</span></span></button>
          </div>
        </div>
        <pre className="max-h-32 overflow-y-auto whitespace-pre-wrap rounded-xl bg-black/40 p-3 text-xs text-slate-300" data-testid="post-caption-text">{caption(v)}</pre>
        <p className="text-[11px] text-slate-500">YouHype never posts on your behalf: direct auto-posting needs an approved TikTok developer app, which isn't connected. You upload the file yourself, logged into your own account.</p>
      </DialogContent>
    </Dialog>
  );
}

export function PostButton({ v, className }: { v: Video; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)} data-testid={`video-post-${v.id}`} className={className ?? "inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-pink-500 to-cyan-400 px-3 py-1.5 text-xs font-semibold text-black"}>
        <Send className="size-3.5" /> Post
      </button>
      {open && <PostDialog v={v} open={open} onOpenChange={setOpen} />}
    </>
  );
}
