/** Says that a link is a partner link. Nothing without a partner. */
export function PartnerNote({ partner }: { partner?: string }) {
  if (!partner) return null;
  return (
    <p className="t-footnote t-secondary">
      Partner link: Drift may earn a commission if you book with {partner}. It does not change
      the price or which trips you see.
    </p>
  );
}
