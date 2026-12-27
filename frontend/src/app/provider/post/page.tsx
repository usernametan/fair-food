"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Clock, ImagePlus, ShieldCheck, Sparkles } from "lucide-react";
import { API_BASE, apiFetch, TOKEN_KEY } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { resolveMediaUrl } from "@/components/provider/ProviderHelpers";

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
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-olivecharcoal">
          Post Surplus Food
        </h1>
        <p className="mt-1 text-sm text-muted">
          Publish freshly available surplus food. Once published, a fixed 10-minute request window opens automatically.
        </p>
      </div>

      {msg && <div className="rounded-xl bg-[#E2EAD1] border border-[#C5D3A8] px-4 py-3 text-sm text-[#3F5328]">{msg}</div>}
      {err && <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-terracotta">{err}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Form (62%) */}
        <div className="lg:col-span-7 provider-card p-6 sm:p-7 space-y-6">
          {/* Section 1 */}
          <div className="space-y-4">
            <h2 className="font-display text-lg font-bold text-olivecharcoal border-b border-[#EAE3C9] pb-2">
              1. Basic Information
            </h2>
            <div>
              <label className="block text-xs font-semibold text-olivecharcoal mb-1.5">Food Name *</label>
              <input className="input" required placeholder="e.g. Paneer Rice Meals, Veg Biryani, Bread Packs" value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-olivecharcoal mb-1.5">Category</label>
                <select className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
                  <option value="cooked_meals">Cooked Meals</option>
                  <option value="bakery">Bakery</option>
                  <option value="produce">Produce</option>
                  <option value="packaged">Packaged Food</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-olivecharcoal mb-1.5">Dietary Classification</label>
                <select className="input" value={dietary} onChange={(e) => setDietary(e.target.value)}>
                  <option value="veg">Vegetarian</option>
                  <option value="non_veg">Non-Vegetarian</option>
                  <option value="mixed">Mixed</option>
                </select>
              </div>
            </div>
          </div>

          {/* Section 2 */}
          <div className="space-y-4">
            <h2 className="font-display text-lg font-bold text-olivecharcoal border-b border-[#EAE3C9] pb-2">
              2. Quantity &amp; Availability
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-olivecharcoal mb-1.5">Total Meals Available *</label>
                <input type="number" min={1} className="input font-semibold" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
              </div>
              <div>
                <label className="block text-xs font-semibold text-olivecharcoal mb-1.5">Pickup Deadline (hours from now)</label>
                <input type="number" min={1} max={24} className="input" value={pickupHours} onChange={(e) => setPickupHours(e.target.value)} />
              </div>
            </div>
          </div>

          {/* Section 3 */}
          <div className="space-y-4">
            <h2 className="font-display text-lg font-bold text-olivecharcoal border-b border-[#EAE3C9] pb-2">
              3. Description &amp; Handling Notes
            </h2>
            <div>
              <label className="block text-xs font-semibold text-olivecharcoal mb-1.5">Food Description</label>
              <textarea rows={2} className="input" placeholder="Ingredients, spice level, portion notes..." value={description} onChange={(e) => setDescription(e.target.value)} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-olivecharcoal mb-1.5">Handling &amp; Storage Notes</label>
              <textarea rows={2} className="input" placeholder="Storage temp, packaging, crate requirements..." value={handling} onChange={(e) => setHandling(e.target.value)} />
            </div>
          </div>

          {/* Section 4 */}
          <div className="space-y-3">
            <h2 className="font-display text-lg font-bold text-olivecharcoal border-b border-[#EAE3C9] pb-2">
              4. Food Image Upload
            </h2>
            <label className="flex items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-[#D8D0B0] bg-cornsilk/60 px-4 py-6 cursor-pointer hover:border-bronze transition text-sm text-muted">
              <ImagePlus className="h-5 w-5 text-bronze-dark" />
              <span>{uploading ? "Uploading image..." : photoUrl ? "Change uploaded photo" : "Click to upload food photo (PNG, JPG, WEBP)"}</span>
              <input type="file" accept="image/*" className="hidden" onChange={(e) => handleUpload(e.target.files?.[0])} />
            </label>
          </div>

          {/* Section 5: Safety Confirmation */}
          <label className="flex items-start gap-3 rounded-2xl bg-[#FAEDCD]/70 border border-[#E6D5A9] p-4 cursor-pointer">
            <input type="checkbox" checked={safetyOk} onChange={(e) => setSafetyOk(e.target.checked)} className="mt-1 h-4 w-4 accent-[#737B5C]" />
            <div className="text-xs leading-relaxed text-olivecharcoal">
              <p className="font-semibold flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-sage-dark" /> Mandatory Food Safety Confirmation
              </p>
              <p className="mt-0.5 text-muted">
                I confirm this batch has been appropriately stored and handled and is suitable for immediate collection.
              </p>
            </div>
          </label>

          <div className="flex flex-wrap gap-3 pt-1">
            <button type="button" disabled={busy || !title} onClick={() => submit(false)} className="btn-bronze">
              Publish Food Batch
            </button>
            <button type="button" disabled={busy || !title} onClick={() => submit(true)} className="btn-secondary">
              Save as Draft
            </button>
          </div>
        </div>

        {/* Right: Live Preview (38%) */}
        <div className="lg:col-span-5 lg:sticky lg:top-6 space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-bronze-dark" /> Live Feed Preview
          </p>
          <div className="provider-card overflow-hidden">
            <div className="aspect-[4/3] w-full bg-beige/40 relative overflow-hidden">
              <img src={previewImg} alt="Food preview" className="h-full w-full object-cover" />
              <span className="absolute top-3 left-3 rounded-full bg-white/95 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-olivecharcoal shadow-xs">
                {dietary === "veg" ? "Vegetarian" : dietary === "non_veg" ? "Non-Veg" : "Mixed"}
              </span>
              <span className="absolute top-3 right-3 rounded-full bg-[#E2EAD1]/95 px-2.5 py-1 text-[11px] font-semibold text-[#3F5328] flex items-center gap-1">
                <Clock className="h-3 w-3" /> 10:00 window
              </span>
            </div>
            <div className="p-5 space-y-2.5">
              <h3 className="font-display text-xl font-bold text-olivecharcoal">
                {title || "Your Food Batch Title"}
              </h3>
              <p className="text-xs text-muted capitalize">
                {category.replace("_", " ")} · Collect within {pickupHours || 3} hrs
              </p>
              <p className="text-sm text-olivecharcoal/85 line-clamp-2">
                {description || "A short description of ingredients and portions will appear here for eligible NGOs."}
              </p>
              <div className="pt-2 border-t border-[#EAE3C9] flex items-center justify-between">
                <span className="font-display text-lg font-bold text-sage-dark">
                  {quantity || 0} meals
                </span>
                <span className="rounded-xl bg-papaya px-3 py-1.5 text-xs font-semibold text-olivecharcoal">
                  Request Window Opens on Publish
                </span>
              </div>
            </div>
          </div>
          <p className="text-[11px] text-muted leading-relaxed px-1">
            After publishing, eligible organizations have exactly 10 minutes to submit requests. You will only see the request count until allocation completes automatically.
          </p>
        </div>
      </div>
    </div>
  );
}
