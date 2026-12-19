/** Shapes this screen reads from the server, kept beside it so the screen file stays readable. */
export type Banner = {
  id: string;
  placement: string;
  title: string;
  subtitle: string | null;
  imageUrl: string | null;
  linkKind: string;
  linkTarget: string | null;
  startsAt: string | null;
  endsAt: string | null;
  sortOrder: number;
  isActive: boolean;
  isAd: boolean;
  views: number;
  clicks: number;
};
