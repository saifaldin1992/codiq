/** A place on the open map: where a shop is, for whoever goes to it. */
type Place = { latitude: number; longitude: number };

export const mapLink = ({ latitude, longitude }: Place) =>
  `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=17/${latitude}/${longitude}`;
