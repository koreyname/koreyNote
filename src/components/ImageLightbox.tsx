import { ImageOff, X, ZoomIn, ZoomOut } from 'lucide-react';
import { useEffect, useState } from 'react';

export interface LightboxImage {
  src: string;
  alt: string;
}

interface ImageLightboxProps {
  image: LightboxImage | null;
  onClose: () => void;
}

export function ImageLightbox({ image, onClose }: ImageLightboxProps) {
  const [zoomed, setZoomed] = useState(false);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    setZoomed(false);
    setLoadError(false);
  }, [image?.src]);

  useEffect(() => {
    if (!image) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [image, onClose]);

  if (!image) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={image.alt ? `图片预览：${image.alt}` : '图片大图预览'}
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex flex-col animate-fade-slide-in safe-pt safe-pb"
      onClick={onClose}
    >
      {/* Top control bar */}
      <div
        className="h-14 px-4 sm:px-6 flex items-center justify-between gap-4 shrink-0 text-[#FAF7F2]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="min-w-0 flex items-center gap-2 text-[13.5px] text-white/85">
          <span className="truncate">{image.alt || '图片预览'}</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!loadError && (
            <button
              type="button"
              onClick={() => setZoomed((z) => !z)}
              title={zoomed ? '适应屏幕' : '放大查看原图'}
              aria-label={zoomed ? '适应屏幕' : '放大查看原图'}
              className="h-9 px-3 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[12.5px] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            >
              {zoomed ? (
                <>
                  <ZoomOut className="w-4 h-4" />
                  <span className="hidden sm:inline">适应屏幕</span>
                </>
              ) : (
                <>
                  <ZoomIn className="w-4 h-4" />
                  <span className="hidden sm:inline">放大原图</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            title="关闭预览（Esc）"
            aria-label="关闭大图预览"
            className="h-9 w-9 rounded-lg bg-white/10 hover:bg-white/20 text-white inline-flex items-center justify-center transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>
      </div>

      {/* Image viewport */}
      <div className="flex-1 min-h-0 overflow-auto flex items-center justify-center p-4 sm:p-8">
        {loadError ? (
          <div
            onClick={(e) => e.stopPropagation()}
            className="px-6 py-8 rounded-xl border border-white/15 bg-white/5 text-white/80 flex flex-col items-center gap-2.5 text-center max-w-sm"
          >
            <ImageOff className="w-7 h-7 text-white/60" />
            <p className="text-sm font-medium text-white">图片加载失败</p>
            <p className="text-xs text-white/60">请检查图片链接或 Google Drive 共享访问权限</p>
          </div>
        ) : (
          <img
            src={image.src}
            alt={image.alt}
            referrerPolicy="no-referrer"
            onError={() => setLoadError(true)}
            onClick={(e) => {
              e.stopPropagation();
              setZoomed((z) => !z);
            }}
            className={`rounded-lg shadow-2xl select-none transition-transform duration-200 animate-modal-in ${
              zoomed
                ? 'max-w-none max-h-none cursor-zoom-out'
                : 'max-w-full max-h-[calc(100dvh-7.5rem)] object-contain cursor-zoom-in'
            }`}
          />
        )}
      </div>
    </div>
  );
}
