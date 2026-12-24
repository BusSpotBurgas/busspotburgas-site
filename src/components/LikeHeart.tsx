const HEART = "M12 20.7S3.4 15.9 3.4 9.6A4.7 4.7 0 0 1 12 6.9a4.7 4.7 0 0 1 8.6 2.7c0 6.3-8.6 11.1-8.6 11.1Z";

/** Сърцето под снимките: пълни се от средата, а при ново харесване пръска искри (burst – пореден номер, 0 = без). */
export function LikeHeart({ on, burst }: { on: boolean; burst: number }) {
  return (
    <span className="heart" data-on={on || undefined} aria-hidden="true">
      {burst > 0 && (
        <span key={burst} className="heart-burst">
          {Array.from({ length: 8 }, (_, i) => (
            <i key={i} style={{ rotate: `${i * 45}deg` }} />
          ))}
        </span>
      )}
      <svg key={`h${burst}`} viewBox="0 0 24 24" className={burst > 0 ? "heart-pop" : undefined}>
        <path d={HEART} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
        <path d={HEART} fill="currentColor" className="heart-fill" />
      </svg>
    </span>
  );
}
