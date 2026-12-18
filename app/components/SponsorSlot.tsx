import sponsorConfig from '@/config/sponsors.json';

type Placement = 'home' | 'tool' | 'success';
type Sponsor = { name: string; url: string; imageUrl?: string; description: string };
type Slot = { id: string; placement: Placement; sponsor: Sponsor | null; startsAt: string | null; endsAt: string | null };

export function SponsorSlot({ placement }: { placement: Placement }) {
  const slot = (sponsorConfig.slots as Slot[]).find((item) => item.placement === placement);
  if (!slot?.sponsor) return null;
  const now = Date.now();
  if ((slot.startsAt && now < Date.parse(slot.startsAt)) || (slot.endsAt && now >= Date.parse(slot.endsAt))) return null;
  let url: URL;
  try { url = new URL(slot.sponsor.url); } catch { return null; }
  if (url.protocol !== 'https:') return null;
  let imageUrl: string | undefined;
  if (slot.sponsor.imageUrl) {
    try { const parsed = new URL(slot.sponsor.imageUrl); if (parsed.protocol === 'https:' && parsed.hostname === 'arweave.net') imageUrl = parsed.toString(); } catch { /* Ignore an invalid logo URL. */ }
  }

  return (
    <aside
      aria-label="Sponsored placement"
      className="my-6 rounded-[18px] border border-[#E5E5EB] bg-[#F2F2F7] p-4 transition-colors hover:border-[#D1D1D6]"
    >
      <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-[#48484A]">
        <span className="h-1.5 w-1.5 rounded-full bg-[#007AFF]" aria-hidden="true" />
        Sponsored
      </div>
      <a href={url.toString()} target="_blank" rel="noopener noreferrer sponsored" className="flex items-center gap-4">
        {imageUrl && <img src={imageUrl} alt="" className="h-11 w-11 rounded-[10px] bg-white object-contain p-1" />}
        <span>
          <span className="block font-medium text-[#1C1C1E]">{slot.sponsor.name}</span>
          <span className="text-sm text-[#48484A]">{slot.sponsor.description}</span>
        </span>
      </a>
    </aside>
  );
}
