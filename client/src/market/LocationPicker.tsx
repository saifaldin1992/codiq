/**
 * «التوصيل إلى» — a bottom sheet: governorate first, then (optionally) the
 * district inside it. Both lists are searchable, because nineteen and
 * twenty-six rows are too many to scan on a phone.
 */
import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, MapPin, Search, X } from "lucide-react";
import { loadMarketGeography, type MarketGeography } from "./market-api";
import type { MarketLocation } from "./market-location";
import { normalizeArabicV2 as normalizeForSearch } from "@shared/search/arabic-normalize";
import { boxLook } from "@/components/ui/field";
import { LoadingLine } from "@/components/ui/loading-line";
import { Notice } from "@/components/ui/notice";
import { Button } from "@/components/ui/button";

type Props = {
  current: MarketLocation | null;
  onPick: (location: MarketLocation | null) => void;
  onClose: () => void;
};

export function LocationPicker({ current, onPick, onClose }: Props) {
  const [geography, setGeography] = useState<MarketGeography | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [governorateKey, setGovernorateKey] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    let alive = true;
    loadMarketGeography()
      .then((value) => alive && setGeography(value))
      .catch((error: Error) => alive && setFailure(error.message));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const governorate = geography?.governorates.find((row) => row.key === governorateKey) ?? null;
  const needle = normalizeForSearch(query);
  const governorates = useMemo(
    () =>
      (geography?.governorates ?? []).filter(
        (row) =>
          !needle ||
          [row.name, row.nameKu ?? ""].some((name) => normalizeForSearch(name).includes(needle))
      ),
    [geography, needle]
  );
  const districts = useMemo(
    () =>
      (governorate?.districts ?? []).filter(
        (row) => !needle || normalizeForSearch(row.name).includes(needle)
      ),
    [governorate, needle]
  );

  const pickGovernorate = (key: string) => {
    setGovernorateKey(key);
    setQuery("");
  };
  const finish = (district: { id: number; name: string } | null) => {
    if (!governorate) return;
    onPick({
      governorateKey: governorate.key,
      governorateName: governorate.name,
      districtId: district?.id ?? null,
      districtName: district?.name ?? null,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-codiq-text/40"
      role="dialog"
      aria-modal="true"
      aria-label="التوصيل إلى"
      data-testid="market-location-picker"
      onClick={onClose}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-[560px] flex-col rounded-t-[28px] bg-codiq-surface p-4 shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          {governorate ? (
            <Button
              variant="text"
              type="button"
              className="text-sm"
              onClick={() => {
                setGovernorateKey(null);
                setQuery("");
              }}
            >
              <ChevronLeft className="h-4 w-4 rotate-180" /> المحافظات
            </Button>
          ) : (
            <p className="text-base font-bold text-codiq-text">اختر محافظتك</p>
          )}
          <Button variant="ghost" size="icon-sm" type="button" aria-label="إغلاق" onClick={onClose}>
            <X className="h-5 w-5" />
          </Button>
        </div>
        {governorate ? (
          <p className="mb-2 text-base font-bold text-codiq-text">
            {governorate.name} — اختر المنطقة
          </p>
        ) : null}
        <label
          className={`${boxLook} mb-3 flex items-center gap-2 rounded-2xl bg-codiq-surface-sunken px-3 py-2.5`}
        >
          <Search className="h-4 w-4 text-codiq-text-muted" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={governorate ? "ابحث عن منطقة" : "ابحث عن محافظة"}
            className="w-full bg-transparent text-sm text-codiq-text outline-none"
            data-testid="market-location-search"
          />
        </label>
        <div className="min-h-[200px] overflow-y-auto">
          {failure ? (
            <Notice tone="danger" size="sm" className="my-8">
              {failure}
            </Notice>
          ) : !geography ? (
            <LoadingLine className="py-8 text-center" />
          ) : governorate ? (
            <ul className="divide-y divide-codiq-border">
              <li>
                <button
                  type="button"
                  className="w-full py-3 text-right text-sm font-bold text-codiq-accent"
                  onClick={() => finish(null)}
                >
                  كل مناطق {governorate.name}
                </button>
              </li>
              {districts.map((district) => (
                <li key={district.id}>
                  <button
                    type="button"
                    className="w-full py-3 text-right text-sm text-codiq-text"
                    onClick={() => finish(district)}
                    data-testid={`market-district-${district.id}`}
                  >
                    {district.name}
                  </button>
                </li>
              ))}
              {districts.length === 0 ? (
                <li className="py-6 text-center text-sm text-codiq-text-muted">
                  لا توجد منطقة بهذا الاسم
                </li>
              ) : null}
            </ul>
          ) : (
            <ul className="divide-y divide-codiq-border">
              {current ? (
                <li>
                  <button
                    type="button"
                    className="w-full py-3 text-right text-sm font-bold text-codiq-text-muted"
                    onClick={() => {
                      onPick(null);
                      onClose();
                    }}
                  >
                    كل المحافظات
                  </button>
                </li>
              ) : null}
              {governorates.map((row) => (
                <li key={row.key}>
                  <button
                    type="button"
                    className="flex w-full items-center justify-between py-3 text-right text-sm text-codiq-text"
                    onClick={() => pickGovernorate(row.key)}
                    data-testid={`market-governorate-${row.key}`}
                  >
                    <span className="flex items-center gap-2">
                      <MapPin className="h-4 w-4 text-codiq-text-muted" /> {row.name}
                    </span>
                    <ChevronLeft className="h-4 w-4 text-codiq-text-muted" />
                  </button>
                </li>
              ))}
              {governorates.length === 0 ? (
                <li className="py-6 text-center text-sm text-codiq-text-muted">
                  لا توجد محافظة بهذا الاسم
                </li>
              ) : null}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
