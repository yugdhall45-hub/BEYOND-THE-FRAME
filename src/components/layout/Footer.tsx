import Link from "next/link";

export function Footer() {
  return (
    <footer className="border-t border-[#ddd4c6] bg-[#f1ebe0]/60 text-[#2a2824]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-14 sm:py-16">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
          <div className="md:col-span-6 space-y-4">
            <h2 className="font-editorial text-2xl tracking-[0.06em] font-semibold text-[#141311]">
              BEYOND THE FRAME
            </h2>
            <p className="font-editorial italic text-xl text-[#2a2824] max-w-md">
              “Every picture has a different meaning to every person.”
            </p>
            <p className="text-sm text-[#6f6b63] max-w-md leading-relaxed">
              An intentional space for unplanned frames, quiet observations, and the conversations
              born when two strangers look at the same photograph and see different worlds.
            </p>
          </div>

          <div className="md:col-span-3 space-y-3">
            <p className="text-[11px] uppercase tracking-[0.18em] text-[#6f6b63] font-medium">
              Exhibition
            </p>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link href="/explore" className="hover:text-[#141311] transition-colors">
                  Explore Moments
                </Link>
              </li>
              <li>
                <Link href="/explore?sort=trending" className="hover:text-[#141311] transition-colors">
                  Trending Perspectives
                </Link>
              </li>
              <li>
                <Link href="/upload" className="hover:text-[#141311] transition-colors">
                  Share a Photograph
                </Link>
              </li>
              <li>
                <Link href="/#how-it-works" className="hover:text-[#141311] transition-colors">
                  How It Works
                </Link>
              </li>
            </ul>
          </div>

          <div className="md:col-span-3 space-y-3">
            <p className="text-[11px] uppercase tracking-[0.18em] text-[#6f6b63] font-medium">
              Community
            </p>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link href="/register" className="hover:text-[#141311] transition-colors">
                  Create Photographer Profile
                </Link>
              </li>
              <li>
                <Link href="/dashboard" className="hover:text-[#141311] transition-colors">
                  Personal Dashboard
                </Link>
              </li>
              <li>
                <Link href="/login" className="hover:text-[#141311] transition-colors">
                  Member Sign In
                </Link>
              </li>
              <li>
                <span className="text-[#6f6b63]">Privacy-first · Respectful Critique</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-[#ddd4c6] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#6f6b63]">
          <p>© {new Date().getFullYear()} BEYOND THE FRAME. Crafted for slow looking.</p>
          <p className="tracking-wide">
            No algorithmic noise. Only photographs and human interpretation.
          </p>
        </div>
      </div>
    </footer>
  );
}
