/** Shapes this screen reads from the server, kept beside it so the screen file stays readable. */
export type BannerPlacement = "hero" | "mid";

export type Banner = {
  id: string;
  url: string;
  linkUrl: string | null;
  altText: string | null;
  isActive: boolean;
  sortOrder: number;
  byteSize: number;
  placement: BannerPlacement;
};
