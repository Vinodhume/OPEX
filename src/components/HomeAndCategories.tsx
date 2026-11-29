import React, { useEffect, useMemo, useState } from "react";
import {
  Search,
  X,
  ArrowRight,
  Crown,
  Layers,
  Download,
  Clock,
  Flame,
  Bell,
  BellOff,
} from "lucide-react";
import { api, formatInr } from "../api";
import { GamingImage, ProductCard } from "./MediaAndCards";
import type { Category, Product, PromoConfig, StoreBanners, StoreOffer } from "../types";

function formatCountdownHms(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return [hrs, mins, secs].map((n) => String(n).padStart(2, "0")).join(":");
}

export function HomeScreen({
  products,
  categories,
  banners,
  promoConfig,
  activeOffer,
  serverNow,
  pushSupported,
  pushEnabled,
  pushSubscribed,
  pushPromoOptOut,
  pushBusy,
  onEnablePush,
  onTogglePromoOptOut,
  onOfferExpired,
  searchQuery,
  onSearchChange,
  onInspectProduct,
  onPayNow,
  onExploreCategories,
}: {
  products: Product[];
  categories: Category[];
  banners: StoreBanners;
  promoConfig: PromoConfig;
  activeOffer: StoreOffer | null;
  serverNow: number;
  pushSupported: boolean;
  pushEnabled: boolean;
  pushSubscribed: boolean;
  pushPromoOptOut: boolean;
  pushBusy: boolean;
  onEnablePush: () => void;
  onTogglePromoOptOut: (nextOptOut: boolean) => void;
  onOfferExpired: () => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onInspectProduct: (p: Product, planDays: number) => void;
  onPayNow: (p: Product, planDays: number, offerId?: string) => void;
  onExploreCategories: () => void;
}) {
  const [selectedCatId, setSelectedCatId] = useState<string>("all");
  const featuredProduct = useMemo(() => {
    return (
      products.find((p) => p.id === "prod_drip_client" && p.isActive) ??
      products.find((p) => p.isFeatured && p.isActive) ??
      products[0]
    );
  }, [products]);

  const featuredPlans = featuredProduct?.plans.length
    ? featuredProduct.plans
    : [
        { days: 7, label: "7 Days", pricePaise: 29900 },
        { days: 12, label: "12 Days", pricePaise: 49900 },
        { days: 30, label: "30 Days", pricePaise: 69900 },
      ];
  const [heroPlanDays, setHeroPlanDays] = useState<number>(featuredPlans[0].days);
  const selectedHeroPlan =
    featuredPlans.find((pl) => pl.days === heroPlanDays) ?? featuredPlans[0];

  const catalogProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (!p.isActive) return false;
      if (selectedCatId !== "all" && p.categoryId !== selectedCatId) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.shortDescription.toLowerCase().includes(q) ||
        p.categoryName.toLowerCase().includes(q)
      );
    });
  }, [products, selectedCatId, searchQuery]);

  const otherProducts = useMemo(() => {
    if (!featuredProduct) return catalogProducts;
    return catalogProducts.filter((p) => p.id !== featuredProduct.id);
  }, [catalogProducts, featuredProduct]);

  // Sync local clock to serverNow so countdown is authoritative
  const [clockOffsetMs] = useState<number>(() => serverNow - Date.now());
  const [nowServerSynced, setNowServerSynced] = useState<number>(() => serverNow);
  const [expiredTriggered, setExpiredTriggered] = useState(false);

  useEffect(() => {
    setExpiredTriggered(false);
    setNowServerSynced(Date.now() + clockOffsetMs);
  }, [activeOffer?.id, activeOffer?.expiresAt, clockOffsetMs]);

  useEffect(() => {
    if (!activeOffer) return;
    const timer = setInterval(() => {
      const currentServerTime = Date.now() + clockOffsetMs;
      setNowServerSynced(currentServerTime);
      if (currentServerTime >= activeOffer.expiresAt && !expiredTriggered) {
        setExpiredTriggered(true);
        onOfferExpired();
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [activeOffer, clockOffsetMs, expiredTriggered, onOfferExpired]);

  const offerRemainingMs = activeOffer ? Math.max(0, activeOffer.expiresAt - nowServerSynced) : 0;
  const offerIsLive = Boolean(activeOffer && offerRemainingMs > 0);
  const offerProduct = activeOffer ? products.find((p) => p.id === activeOffer.productId) : undefined;

  return (
    <div className="space-y-8 pb-10">
      {/* Search Bar + Catalog */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-[#FF1E38]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search DRIP CLIENT, DragNov, Shadow Mod..."
            className="w-full min-h-[46px] rounded-2xl bg-[#0D0E13] border border-slate-800 pl-11 pr-10 text-sm text-slate-100 placeholder:text-slate-500 focus:border-[#E11D48] focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              aria-label="Clear search"
              className="absolute right-3 top-1/2 -translate-y-1/2 h-8 w-8 flex items-center justify-center rounded-full text-slate-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={onExploreCategories}
          className="min-h-[46px] whitespace-nowrap shrink-0 rounded-2xl border border-slate-700/70 bg-[#12141C] px-5 text-xs font-semibold text-slate-200 hover:border-[#E11D48] transition-colors"
        >
          Browse Catalog ({products.filter((p) => p.isActive).length})
        </button>
      </div>

      {/* SPECIAL LIMITED-TIME OFFER BANNER (Server-Synchronized Countdown) */}
      {activeOffer && (
        <section
          aria-label="Limited-time offer"
          className={`relative overflow-hidden rounded-3xl border p-5 sm:p-6 transition-all ${
            offerIsLive
              ? "border-[#FF1E38]/75 bg-gradient-to-r from-[#1A070D] via-[#0D0E13] to-[#120A16] shadow-[0_0_38px_rgba(225,29,72,0.22)]"
              : "border-slate-800 bg-[#0D0E13] opacity-75"
          }`}
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="flex items-center gap-4 min-w-0">
              <div className="h-16 w-16 sm:h-20 sm:w-20 rounded-2xl bg-[#060608] border border-[#E11D48]/50 p-1.5 shrink-0 flex items-center justify-center">
                <GamingImage
                  src={activeOffer.productThumbnailUrl}
                  alt={activeOffer.productName}
                  className="h-full w-full rounded-xl object-contain"
                />
              </div>

              <div className="min-w-0 space-y-1">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-widest text-[#FF3B53]">
                  <Flame className="h-3.5 w-3.5" />
                  <span>{activeOffer.title}</span>
                </div>
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <h2 className="font-display text-xl sm:text-2xl font-extrabold text-white">
                    {activeOffer.productName}
                  </h2>
                  <span className="font-mono-data text-base sm:text-lg font-extrabold text-emerald-400">
                    {formatInr(activeOffer.offerPricePaise)} ONLY – {activeOffer.planDays} DAYS
                  </span>
                  <span className="font-mono-data text-xs text-slate-400 line-through">
                    {formatInr(activeOffer.originalPricePaise)}
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  Limited-time verified Razorpay offer · Instant activation key delivery
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-3 shrink-0">
              <div className="rounded-2xl bg-[#060608] border border-slate-800 px-4 py-2.5 text-center">
                <div className="flex items-center justify-center gap-1 text-[10px] uppercase tracking-wider text-slate-400">
                  <Clock className="h-3 w-3 text-[#FF1E38]" />
                  <span>{offerIsLive ? "Ends In" : "Status"}</span>
                </div>
                <div
                  className={`font-mono-data text-lg sm:text-xl font-extrabold tracking-wider ${
                    offerIsLive ? "text-white" : "text-[#FF1E38]"
                  }`}
                >
                  {offerIsLive ? formatCountdownHms(offerRemainingMs) : "EXPIRED"}
                </div>
              </div>

              <button
                type="button"
                disabled={!offerIsLive || !offerProduct || !offerProduct.isInStock}
                onClick={() => {
                  if (offerIsLive && offerProduct) {
                    onPayNow(offerProduct, activeOffer.planDays, activeOffer.id);
                  }
                }}
                className={`min-h-[50px] whitespace-nowrap rounded-2xl px-6 text-sm font-extrabold tracking-wide inline-flex items-center justify-center gap-2 transition-all ${
                  offerIsLive && offerProduct?.isInStock
                    ? "bg-gradient-to-r from-[#FF1E38] via-[#DC2626] to-[#991B1B] border border-red-300/40 text-white shadow-[0_0_24px_rgba(225,29,72,0.4)] hover:brightness-110 active:scale-[0.98]"
                    : "bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed"
                }`}
              >
                <span>
                  {!offerIsLive
                    ? "OFFER EXPIRED"
                    : !offerProduct?.isInStock
                    ? "OUT OF STOCK"
                    : `CLAIM ${formatInr(activeOffer.offerPricePaise)}`}
                </span>
                {offerIsLive && offerProduct?.isInStock && <ArrowRight className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Subtle Push Notifications Opt-In / Preference Bar */}
      {pushSupported && pushEnabled && (
        <div className="rounded-2xl bg-[#0D0E13] border border-slate-800/90 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs text-slate-300">
            <Bell className="h-4 w-4 text-[#FF1E38] shrink-0" />
            <span>
              {pushSubscribed
                ? pushPromoOptOut
                  ? "Device push enabled · Promotional offer alerts are paused."
                  : "Push alerts active for restocks, updates & limited-time offers."
                : "Enable real-time alerts for new stock, product updates, and flash discounts."}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {!pushSubscribed ? (
              <button
                type="button"
                disabled={pushBusy}
                onClick={onEnablePush}
                className="min-h-[36px] rounded-xl bg-[#161922] border border-[#E11D48]/50 px-3.5 text-xs font-bold text-white hover:bg-[#E11D48]/20 disabled:opacity-60"
              >
                {pushBusy ? "Enabling..." : "Enable Alerts"}
              </button>
            ) : (
              <button
                type="button"
                disabled={pushBusy}
                onClick={() => onTogglePromoOptOut(!pushPromoOptOut)}
                className="min-h-[36px] rounded-xl border border-slate-700 bg-[#060608] px-3 text-xs font-semibold text-slate-300 hover:border-slate-500 inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                {pushPromoOptOut ? (
                  <>
                    <Bell className="h-3.5 w-3.5 text-emerald-400" />
                    <span>Resume Promo Alerts</span>
                  </>
                ) : (
                  <>
                    <BellOff className="h-3.5 w-3.5 text-slate-400" />
                    <span>Opt Out Promos</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      )}

      {/* 1. FEATURED PRODUCT — DRIP CLIENT (Biggest Banner, Premium Styling, First Position) */}
      {featuredProduct && (() => {
        const featuredInStock = featuredProduct.isInStock && featuredProduct.availableKeyCount > 0;
        let featuredDownloadUrl: string | null = null;
        if (featuredProduct.freeDownloadEnabled && featuredProduct.freeDownloadUrl) {
          try {
            const parsed = new URL(featuredProduct.freeDownloadUrl);
            if (parsed.protocol === "https:" || parsed.protocol === "http:") {
              featuredDownloadUrl = parsed.toString();
            }
          } catch {
            featuredDownloadUrl = null;
          }
        }
        return (
          <section className="relative overflow-hidden rounded-3xl border-2 border-[#E11D48]/65 bg-[#0A0B0F] shadow-[0_0_45px_rgba(225,29,72,0.2)]">
            <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
              <div className="relative lg:col-span-7 min-h-[280px] sm:min-h-[340px] lg:min-h-[420px] bg-[#060608] flex items-center justify-center overflow-hidden p-6 sm:p-10">
                <GamingImage
                  src={banners.heroBannerUrl}
                  alt=""
                  className="absolute inset-0 h-full w-full object-cover opacity-30"
                />
                <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(168,85,247,0.22),rgba(225,29,72,0.16)_45%,#060608_85%)]" />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0A0B0F] via-transparent to-transparent lg:bg-gradient-to-r lg:from-transparent lg:via-transparent lg:to-[#0A0B0F]" />
                <span className="absolute left-5 top-5 z-20 inline-flex items-center gap-1.5 rounded-lg bg-[#E11D48] px-3 py-1 text-[11px] font-extrabold uppercase tracking-widest text-white shadow-lg">
                  <Crown className="h-3.5 w-3.5" />
                  FEATURED
                </span>
                <button
                  type="button"
                  onClick={() => onInspectProduct(featuredProduct, selectedHeroPlan.days)}
                  className="relative z-10 h-52 w-52 sm:h-64 sm:w-64 rounded-3xl overflow-hidden bg-[#060608] border border-slate-600/50 shadow-[0_0_50px_rgba(168,85,247,0.35)] transition-transform duration-300 hover:scale-[1.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF1E38]"
                >
                  <GamingImage
                    src={featuredProduct.thumbnailUrl}
                    alt={featuredProduct.name}
                    className={`h-full w-full object-contain ${!featuredInStock ? "grayscale opacity-60" : ""}`}
                  />
                </button>
              </div>

              <div className="lg:col-span-5 p-6 sm:p-8 flex flex-col justify-between gap-5 bg-gradient-to-br from-[#101219] via-[#0B0C10] to-[#08090C]">
                <div className="space-y-3">
                  <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#FF3B53]">
                    <Crown className="h-4 w-4" />
                    <span>{promoConfig.promoBadge || "FEATURED · DRIP CLIENT"}</span>
                  </div>

                  <h1
                    className="font-display text-3xl sm:text-4xl font-extrabold text-white tracking-tight"
                    style={{ textWrap: "balance" }}
                  >
                    {featuredProduct.name}
                  </h1>

                  <p className="text-sm text-slate-300 leading-relaxed">
                    {featuredProduct.shortDescription || promoConfig.heroSubtitle}
                  </p>

                  <div className="text-xs text-slate-400">
                    {featuredProduct.categoryName} · {featuredProduct.fileSize} ·{" "}
                    <span
                      className={
                        featuredInStock ? "text-emerald-400 font-semibold" : "text-[#FF1E38] font-bold"
                      }
                    >
                      {featuredInStock
                        ? `IN STOCK · ${featuredProduct.availableKeyCount} keys available`
                        : "OUT OF STOCK"}
                    </span>
                  </div>
                </div>

                <div className="space-y-3.5">
                  <div className="grid grid-cols-3 gap-2">
                    {featuredPlans.map((plan) => {
                      const active = plan.days === selectedHeroPlan.days;
                      return (
                        <button
                          key={plan.days}
                          type="button"
                          onClick={() => setHeroPlanDays(plan.days)}
                          className={`min-h-[58px] rounded-xl border p-2.5 text-left transition-all ${
                            active
                              ? "bg-[#E11D48]/20 border-[#E11D48] text-white"
                              : "bg-[#07080B] border-slate-800 text-slate-300 hover:border-slate-600"
                          }`}
                        >
                          <div className="text-[11px] font-semibold text-slate-300">{plan.label}</div>
                          <div className="font-mono-data text-sm font-bold text-white">
                            {formatInr(plan.pricePaise)}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="space-y-2.5 pt-2 border-t border-slate-800/80">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-xs text-slate-400">
                        Selected Plan: {selectedHeroPlan.label}
                      </span>
                      <span className="font-mono-data text-2xl font-extrabold text-white">
                        {formatInr(selectedHeroPlan.pricePaise)}
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={!featuredInStock}
                      onClick={() => {
                        if (featuredInStock) onInspectProduct(featuredProduct, selectedHeroPlan.days);
                      }}
                      className={`w-full min-h-[54px] whitespace-nowrap rounded-xl px-6 text-base font-extrabold tracking-wide inline-flex items-center justify-center gap-2 transition-all ${
                        featuredInStock
                          ? "bg-gradient-to-r from-[#FF1E38] via-[#DC2626] to-[#991B1B] border border-red-300/45 text-white shadow-[0_0_28px_rgba(225,29,72,0.45)] hover:brightness-110 active:scale-[0.98]"
                          : "bg-slate-800 text-slate-500 border border-slate-700/50 cursor-not-allowed"
                      }`}
                    >
                      <span>{featuredInStock ? "BUY NOW" : "OUT OF STOCK"}</span>
                      {featuredInStock && <ArrowRight className="h-5 w-5" />}
                    </button>

                    {featuredDownloadUrl ? (
                      <a
                        href={featuredDownloadUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => {
                          api.recordFreeDownload(featuredProduct.id).catch(() => {});
                        }}
                        className="w-full min-h-[38px] rounded-xl border border-slate-700/80 bg-[#07080B] px-4 text-xs font-semibold text-slate-300 hover:border-slate-500 hover:text-white inline-flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Download className="h-3.5 w-3.5 text-slate-400" />
                        <span>FREE DOWNLOAD</span>
                      </a>
                    ) : (
                      <button
                        type="button"
                        disabled
                        className="w-full min-h-[38px] rounded-xl border border-slate-800 bg-[#07080B]/60 px-4 text-xs font-medium text-slate-600 cursor-not-allowed inline-flex items-center justify-center gap-1.5"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>FREE DOWNLOAD UNAVAILABLE</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </section>
        );
      })()}

      {/* Armory Banner Strip */}
      <div className="relative h-28 sm:h-36 w-full overflow-hidden rounded-2xl border border-slate-700/50 bg-[#0B0C10]">
        <GamingImage
          src={banners.premiumCollectionBannerUrl}
          alt="100KSOON Digital Armory"
          className="h-full w-full object-cover opacity-80"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#060608]/95 via-[#060608]/65 to-transparent" />
        <div className="absolute inset-y-0 left-0 flex flex-col justify-center px-6 space-y-1">
          <span className="text-[11px] font-bold uppercase tracking-widest text-[#FF3B53]">
            100KSOON Marketplace
          </span>
          <h2 className="font-display text-lg sm:text-2xl font-bold text-white">
            Verified Multi-Tier Digital Arsenal
          </h2>
          <p className="text-xs text-slate-300">
            Instant license delivery · Razorpay server verification · Live subscription tracking
          </p>
        </div>
      </div>

      {/* Category Filter Bar */}
      <section aria-label="Product categories" className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-slate-300" />
            <h2 className="font-display text-lg font-bold text-white">Browse Catalog</h2>
          </div>
          <span className="text-xs text-slate-400">{catalogProducts.length} listings</span>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          <button
            type="button"
            onClick={() => setSelectedCatId("all")}
            className={`min-h-[40px] whitespace-nowrap shrink-0 rounded-xl px-4 text-xs font-semibold transition-colors ${
              selectedCatId === "all"
                ? "bg-[#E11D48] text-white"
                : "bg-[#0D0E13] border border-slate-800 text-slate-300 hover:border-slate-600"
            }`}
          >
            All Products
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCatId(cat.id)}
              className={`min-h-[40px] whitespace-nowrap shrink-0 rounded-xl px-4 text-xs font-semibold transition-colors ${
                selectedCatId === cat.id
                  ? "bg-[#E11D48] text-white"
                  : "bg-[#0D0E13] border border-slate-800 text-slate-300 hover:border-slate-600"
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>
      </section>

      {/* Catalog Grid (DragNov, H4X Cheat, Shadow Mod, Magic Bullet, Wall Hack, Speed Hacks + any added) */}
      {catalogProducts.length === 0 ? (
        <div className="rounded-2xl bg-[#0D0E13] border border-slate-800 p-10 text-center space-y-2">
          <p className="text-base font-semibold text-white">No matching products found</p>
          <button
            type="button"
            onClick={() => {
              onSearchChange("");
              setSelectedCatId("all");
            }}
            className="mt-2 min-h-[40px] rounded-xl bg-[#E11D48] px-5 text-xs font-semibold text-white"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold text-white">All Digital Releases</h2>
            <span className="text-xs text-slate-400">7 Days · 12 Days · 30 Days</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {(selectedCatId === "all" && !searchQuery ? otherProducts : catalogProducts).map(
              (product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  onInspect={onInspectProduct}
                  onPayNow={onPayNow}
                />
              )
            )}
          </div>
        </section>
      )}
    </div>
  );
}

export function CategoriesScreen({
  products,
  categories,
  searchQuery,
  onSearchChange,
  onInspectProduct,
  onPayNow,
}: {
  products: Product[];
  categories: Category[];
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onInspectProduct: (p: Product, planDays: number) => void;
  onPayNow: (p: Product, planDays: number) => void;
}) {
  const [activeCat, setActiveCat] = useState("all");
  const [sortBy, setSortBy] = useState<"featured" | "popular" | "price_asc" | "price_desc">("featured");

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = products.filter((p) => {
      if (!p.isActive) return false;
      if (activeCat !== "all" && p.categoryId !== activeCat) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.shortDescription.toLowerCase().includes(q) ||
        p.categoryName.toLowerCase().includes(q)
      );
    });

    if (sortBy === "popular") return [...list].sort((a, b) => b.salesCount - a.salesCount);
    if (sortBy === "price_asc") return [...list].sort((a, b) => a.pricePaise - b.pricePaise);
    if (sortBy === "price_desc") return [...list].sort((a, b) => b.pricePaise - a.pricePaise);
    return [...list].sort((a, b) => a.sortOrder - b.sortOrder);
  }, [products, activeCat, searchQuery, sortBy]);

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
            100KSOON Catalog
          </h1>
          <p className="text-sm text-slate-400">
            Select your preferred validity period (7, 12, or 30 Days) and pay securely via Razorpay.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Filter catalog..."
              className="min-h-[42px] w-full sm:w-64 rounded-xl bg-[#0D0E13] border border-slate-800 pl-10 pr-4 text-sm text-white placeholder:text-slate-500 focus:border-[#E11D48] focus:outline-none"
            />
          </div>

          <select
            value={sortBy}
            onChange={(e) =>
              setSortBy(e.target.value as "featured" | "popular" | "price_asc" | "price_desc")
            }
            className="min-h-[42px] rounded-xl bg-[#0D0E13] border border-slate-800 px-3.5 text-sm text-slate-200 focus:border-[#E11D48] focus:outline-none"
          >
            <option value="featured">Sort: Featured</option>
            <option value="popular">Sort: Most Popular</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
          </select>
        </div>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        <button
          type="button"
          onClick={() => setActiveCat("all")}
          className={`min-h-[40px] whitespace-nowrap shrink-0 rounded-xl px-4 text-xs font-semibold ${
            activeCat === "all"
              ? "bg-[#E11D48] text-white"
              : "bg-[#0D0E13] border border-slate-800 text-slate-300"
          }`}
        >
          All ({products.filter((p) => p.isActive).length})
        </button>
        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setActiveCat(cat.id)}
            className={`min-h-[40px] whitespace-nowrap shrink-0 rounded-xl px-4 text-xs font-semibold ${
              activeCat === cat.id
                ? "bg-[#E11D48] text-white"
                : "bg-[#0D0E13] border border-slate-800 text-slate-300"
            }`}
          >
            {cat.name}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {filtered.map((product) => (
          <ProductCard
            key={product.id}
            product={product}
            featuredHighlight={product.id === "prod_drip_client" || product.isFeatured}
            onInspect={onInspectProduct}
            onPayNow={onPayNow}
          />
        ))}
      </div>
    </div>
  );
}
