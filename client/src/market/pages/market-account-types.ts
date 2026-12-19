/** Shapes this screen reads from the server, kept beside it so the screen file stays readable. */
export type Address = {
  id: string;
  label: string;
  recipientName: string;
  phone: string;
  altPhone: string | null;
  governorate: { key: string; name: string };
  district: { id: number; name: string };
  addressLine: string;
  location: { latitude: number; longitude: number } | null;
  isDefault: boolean;
};
