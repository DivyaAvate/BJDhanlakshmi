import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image as ImageIcon, Video, Sparkles } from 'lucide-react';
import { Spinner } from '../ui/Spinner';
import { EmptyState } from '../ui/EmptyState';

export default function Gallery() {
  const { t } = useTranslation();
  const [gallery, setGallery] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/gallery')
      .then((res) => {
        if (!res.ok || res.headers.get('content-type')?.includes('text/html')) {
          throw new Error('Gallery API not available');
        }
        return res.json();
      })
      .then((data) => {
        setGallery(Array.isArray(data) ? data : []);
        setLoading(false);
      })
      .catch(() => {
        setGallery([]);
        setLoading(false);
      });
  }, []);

  return (
    <section id="gallery" className="py-20 lg:py-28 bg-neutral-50 border-b border-neutral-200">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Section Header */}
        <div className="max-w-3xl mx-auto text-center mb-16 space-y-3">
          <span className="text-xs font-bold tracking-widest text-primary-600 uppercase">
            {t('gallery.badge', 'CAMPAIGN ARCHIVE')}
          </span>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-[#0B1F3A] tracking-tight leading-tight">
            {t('gallery.title', 'Event Gallery')}
          </h2>
          <p className="text-base sm:text-lg text-[#5F6878] leading-relaxed pt-1">
            Moments, prize announcements, and merchant celebrations from previous Dhanlakshmi events.
          </p>
        </div>

        {/* Loading State */}
        {loading && (
          <div className="py-16 flex flex-col items-center justify-center">
            <Spinner size="lg" variant="primary" />
            <p className="text-sm text-[#5F6878] mt-4">
              {t('gallery.loading', 'Loading gallery...')}
            </p>
          </div>
        )}

        {/* Empty State */}
        {!loading && gallery.length === 0 && (
          <EmptyState
            title={t('gallery.empty', 'No Media Available')}
            description="Campaign photographs and draw event recordings will be published following the scheduled broadcast."
            icon={<ImageIcon className="w-8 h-8 text-neutral-400" />}
            className="max-w-md mx-auto bg-white border border-neutral-200"
          />
        )}

        {/* Media Grid */}
        {!loading && gallery.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {gallery.map((item: any, idx) => (
              <div
                key={item.id || idx}
                className="bg-white rounded-2xl overflow-hidden border border-neutral-200 shadow-2xs hover:shadow-xl hover:border-primary-200 transition-all duration-300 group flex flex-col"
              >
                <div className="relative aspect-16/10 bg-neutral-100 overflow-hidden">
                  {item.media_type === 'image' ? (
                    <img
                      src={item.media_url || '/placeholder.png'}
                      alt={item.title || 'Event Media'}
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                      loading="lazy"
                    />
                  ) : (
                    <video controls className="w-full h-full object-cover">
                      <source src={item.media_url} type="video/mp4" />
                    </video>
                  )}
                  <span className="absolute top-3 right-3 bg-[#071426]/85 backdrop-blur-xs text-white text-[11px] font-semibold px-2 py-1 rounded-md flex items-center gap-1">
                    {item.media_type === 'image' ? (
                      <ImageIcon className="w-3 h-3" />
                    ) : (
                      <Video className="w-3 h-3" />
                    )}
                    <span className="capitalize">{item.media_type || 'Image'}</span>
                  </span>
                </div>

                {item.title && (
                  <div className="p-4 border-t border-neutral-100 bg-white">
                    <h3 className="text-sm font-bold text-[#0B1F3A] truncate">
                      {item.title}
                    </h3>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

      </div>
    </section>
  );
}