/**
 * The merchant's stores — manager. Split verbatim from StoresManager.tsx (review batch 7, ت-٣);
 * StoresManager.tsx re-exports what it always exported.
 */
import { StoreCreateForm, StoresList } from "./list";
import { StoreManagePanel } from "./manage";

export function StoresManager({
  mode,
  storeSlug,
  navigate,
}: {
  mode: "list" | "create" | "manage";
  storeSlug?: string;
  navigate: (path: string) => void;
}) {
  if (mode === "create") return <StoreCreateForm navigate={navigate} />;
  if (mode === "manage") return <StoreManagePanel storeSlug={storeSlug} />;
  return <StoresList activeStoreSlug={storeSlug} navigate={navigate} />;
}
