"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Clock, Eye, ImagePlus, ShieldCheck } from "lucide-react";
import { API_BASE, apiFetch, TOKEN_KEY } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { resolveMediaUrl } from "@/components/provider/ProviderHelpers";
import { DarkSelect } from "@/components/taker/DarkSelect";

const CATEGORY_OPTIONS = [
  { value: "cooked_meals", label: "Cooked Meals" },
  { value: "bakery", label: "Bakery" },
  { value: "produce", label: "Produce" },
  { value: "packaged", label: "Packaged Food" },
];

const DIETARY_OPTIONS = [
  { value: "veg", label: "Vegetarian" },
  { value: "non_veg", label: "Non-Vegetarian" },
  { value: "mixed", label: "Mixed" },
];

export default function PostSurplusFoodPage() {
  const router = useRouter();
  const { user } = useAuth();
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("cooked_meals");
  const [dietary, setDietary] = useState("veg");
  const [quantity, setQuantity] = useState("100");
  const [pickupHours, setPickupHours] = useState("3");
  const [description, setDescription] = useState("");
  const [handling, setHandling] = useState("Stored in clean covered containers above 60°C.");
  const [photoUrl, setPhotoUrl] = useState<string>("");
  const [safetyOk, setSafetyOk] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const handleUpload = async (file?: File) => {
    if (!file) return;
    setUploading(true);
    setErr("");
    try {
      const form = new FormData();
      form.append("file", file);
      const token = localStorage.getItem(TOKEN_KEY);
      const res = await fetch(`${API_BASE}/api/v1/provider/uploads/image`, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: form,
      });
      if (!res.ok) throw new Error("Image upload failed");
      const data = await res.json();
      setPhotoUrl(data.url);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const submit = async (saveAsDraft: boolean) => {
    setErr("");
    setMsg("");
    if (!saveAsDraft && !safetyOk) {
      setErr("Please confirm food safety & handling suitability before publishing.");
      return;
    }
    setBusy(true);
    try {
      const profile = user?.provider_profile;
      const now = new Date();
      const hours = Math.max(0.5, Number(pickupHours) || 3);
      const pickupEnd = new Date(now.getTime() + hours * 60 * 60 * 1000);

      await apiFetch("/api/v1/provider/batches", {
        method: "POST",
        body: JSON.stringify({
          title,
          category,
          dietary_type: dietary,
          total_quantity: Number(quantity) || 1,
          prepared_at: now.toISOString(),
          pickup_end: pickupEnd.toISOString(),
          pickup_address: profile?.address || "Bengaluru",
          latitude: profile?.latitude ?? 12.9716,
          longitude: profile?.longitude ?? 77.5946,
          description: description || null,
          handling_notes: handling || null,
          photo_url: photoUrl || null,
          safety_confirmed: safetyOk,
          save_as_draft: saveAsDraft,
        }),
      });
      setMsg(
        saveAsDraft
          ? "Saved as draft! You can edit and publish it later from My Food Batches."
          : "Batch published! Fixed 10-minute request window is now open."
      );
      setTimeout(() => router.push("/provider/batches"), 900);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to save batch");
    } finally {
      setBusy(false);
    }
  };

  const previewImg = resolveMediaUrl(photoUrl || null, category);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl sm:text-[34px] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
          Post Surplus Food
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Publish freshly available surplus food. Once published, a fixed 10-minute request window opens automatically.
        </p>
      </div>

      {msg && <div className="taker-alert-ok">{msg}</div>}
      {err && <div className="taker-alert-err">{err}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-[1.45fr_1fr] gap-5 items-start">
        {/* Left: Form */}
        <div className="taker-card-static p-6 sm:p-7 space-y-6">
          {/* Section 1 */}
          <div className="space-y-4">
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)] border-b border-[var(--border)] pb-2.5">
              1. Basic Information
            </h2>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                Food Name *
              </label>
              <input
                className="taker-input"
                required
                placeholder="e.g. Paneer Rice Meals, Veg Biryani, Bread Packs"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                  Category
                </label>
                <DarkSelect
                  value={category}
                  onChange={setCategory}
                  options={CATEGORY_OPTIONS}
                  aria-label="Category"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                  Dietary Classification
                </label>
                <DarkSelect
                  value={dietary}
                  onChange={setDietary}
                  options={DIETARY_OPTIONS}
                  aria-label="Dietary Classification"
                />
              </div>
            </div>
          </div>

          {/* Section 2 */}
          <div className="space-y-4">
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)] border-b border-[var(--border)] pb-2.5">
              2. Quantity &amp; Availability
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                  Total Meals Available *
                </label>
                <input
                  type="number"
                  min={1}
                  className="taker-input font-semibold tabular-nums"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                  Pickup Deadline (hours from now)
                </label>
                <input
                  type="number"
                  min={1}
                  max={24}
                  className="taker-input tabular-nums"
                  value={pickupHours}
                  onChange={(e) => setPickupHours(e.target.value)}
                />
              </div>
            </div>
          </div>

          {/* Section 3 */}
          <div className="space-y-4">
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)] border-b border-[var(--border)] pb-2.5">
              3. Description &amp; Handling Notes
            </h2>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                Food Description
              </label>
              <textarea
                rows={2}
                className="taker-input"
                placeholder="Ingredients, spice level, portion notes..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                Handling &amp; Storage Notes
              </label>
              <textarea
                rows={2}
                className="taker-input"
                placeholder="Storage temp, packaging, crate requirements..."
                value={handling}
                onChange={(e) => setHandling(e.target.value)}
              />
            </div>
          </div>

          {/* Section 4 */}
          <div className="space-y-3">
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)] border-b border-[var(--border)] pb-2.5">
              4. Food Image Upload
            </h2>
            <label className="flex items-center justify-center gap-3 rounded-[14px] border border-dashed border-[var(--border-hover)] bg-[#0D1412] px-4 py-6 cursor-pointer hover:border-[var(--primary)] transition text-sm text-[var(--text-secondary)]">
              <ImagePlus className="h-5 w-5 text-[var(--primary)] shrink-0" />
              <span>
                {uploading
                  ? "Uploading image..."
                  : photoUrl
                  ? "Change uploaded photo"
                  : "Click to upload food photo (PNG, JPG, WEBP)"}
              </span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleUpload(e.target.files?.[0])}
              />
            </label>
          </div>

          {/* Section 5: Safety Confirmation */}
          <label className="flex items-start gap-3 rounded-[14px] bg-[#1D2B20] border border-[#345039] p-4 cursor-pointer">
            <input
              type="checkbox"
              checked={safetyOk}
              onChange={(e) => setSafetyOk(e.target.checked)}
              className="mt-1 h-4 w-4 accent-[#A8D66D]"
            />
            <div className="text-xs leading-relaxed">
              <p className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-[var(--primary)]" /> Mandatory Food Safety Confirmation
              </p>
              <p className="mt-0.5 text-[var(--text-secondary)]">
                I confirm this batch has been appropriately stored and handled and is suitable for immediate collection.
              </p>
            </div>
          </label>

          <div className="flex flex-wrap gap-3 pt-1">
            <button
              type="button"
              disabled={busy || !title}
              onClick={() => submit(false)}
              className="taker-btn-primary"
            >
              Publish Food Batch
            </button>
            <button
              type="button"
              disabled={busy || !title}
              onClick={() => submit(true)}
              className="taker-btn-secondary"
            >
              Save as Draft
            </button>
          </div>
        </div>

        {/* Right: Live Preview */}
        <div className="lg:sticky lg:top-6 space-y-3">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)] flex items-center gap-1.5">
            <Eye className="h-3.5 w-3.5 text-[var(--primary)]" /> Live Feed Preview
          </p>
          <div className="taker-card-static overflow-hidden">
            <div className="aspect-[4/3] w-full bg-[#0D1412] relative overflow-hidden">
              <img src={previewImg} alt="Food preview" className="h-full w-full object-cover" />
              <span className="absolute top-3 left-3 rounded-full bg-[#080C0B]/80 border border-[var(--border-hover)] backdrop-blur-sm px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-primary)]">
                {dietary === "veg" ? "Vegetarian" : dietary === "non_veg" ? "Non-Veg" : "Mixed"}
              </span>
              <span className="absolute top-3 right-3 rounded-full bg-[#1D2F22]/90 border border-[#335139] px-2.5 py-1 text-[11px] font-semibold text-[#B8DF94] flex items-center gap-1 tabular-nums">
                <Clock className="h-3 w-3" /> 10:00 window
              </span>
            </div>
            <div className="p-5 space-y-2.5">
              <h3 className="font-display text-xl font-bold text-[var(--text-primary)]">
                {title || "Your Food Batch Title"}
              </h3>
              <p className="text-xs text-[var(--text-muted)] capitalize">
                {category.replace("_", " ")} · Collect within {pickupHours || 3} hrs
              </p>
              <p className="text-sm text-[var(--text-secondary)] line-clamp-2">
                {description ||
                  "A short description of ingredients and portions will appear here for eligible NGOs."}
              </p>
              <div className="pt-3 border-t border-[var(--border)] flex items-center justify-between gap-2">
                <span className="font-display text-lg font-bold text-[var(--primary)] tabular-nums">
                  {quantity || 0} meals
                </span>
                <span className="rounded-full bg-[var(--bg-elevated)] border border-[var(--border)] px-3 py-1 text-[11px] font-medium text-[var(--text-secondary)]">
                  Window opens on publish
                </span>
              </div>
            </div>
          </div>
          <p className="text-[11px] text-[var(--text-muted)] leading-relaxed px-1">
            After publishing, eligible organizations have exactly 10 minutes to submit requests. You will only see the request count until allocation completes automatically.
          </p>
        </div>
      </div>
    </div>
  );
}
