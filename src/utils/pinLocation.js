// Đọc vị trí người dùng dán vào ô "Ghim vị trí": tọa độ hoặc link Google Maps.
//   parseLocationInput('11.9404, 108.4583')                         -> { lat: 11.9404, lng: 108.4583 }
//   parseLocationInput('https://www.google.com/maps/place/.../@11.94,108.45,17z/data=...!3d11.9404!4d108.4583')
//                                                                   -> tọa độ của chính địa điểm (!3d/!4d), không phải tâm khung nhìn (@)
//   parseLocationInput('https://maps.app.goo.gl/abc')               -> { shortLink: true }  (link rút gọn: không đọc được ở trình duyệt)
//   parseLocationInput('12 Nguyễn Huệ, Huế')                        -> null  (coi là địa chỉ, tìm bằng Photon)

const valid = (lat, lng) => Number.isFinite(lat) && Number.isFinite(lng)
  && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0);

const pair = (a, b) => {
  const lat = Number(a);
  const lng = Number(b);
  return valid(lat, lng) ? { lat, lng } : null;
};

export function parseLocationInput(raw) {
  const text = String(raw || '').trim();
  if (!text) return null;

  if (/^(https?:\/\/)?(maps\.app\.goo\.gl|goo\.gl\/maps)\//i.test(text)) return { shortLink: true };

  // Link Google Maps: ưu tiên !3d..!4d.. (vị trí địa điểm), rồi ?q= / ?query= / ?ll=, cuối cùng @lat,lng (tâm khung nhìn)
  const place = text.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
  if (place) return pair(place[1], place[2]);
  const query = text.match(/[?&](?:q|query|ll|destination)=(-?\d+(?:\.\d+)?)(?:,|%2C)\s*(-?\d+(?:\.\d+)?)/i);
  if (query) return pair(query[1], query[2]);
  const at = text.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  if (at) return pair(at[1], at[2]);

  // Tọa độ trơn: "11.9404, 108.4583" / "11.9404 108.4583" / "(11.9404; 108.4583)"
  const plain = text.match(/^\(?\s*(-?\d{1,2}(?:\.\d+)?)\s*[,; ]\s*(-?\d{1,3}(?:\.\d+)?)\s*\)?$/);
  if (plain) return pair(plain[1], plain[2]);

  return null;
}

/** "Gần: 12 Nguyễn Huệ, Phú Hội, Huế" từ một kết quả Photon (reverse hoặc search). */
export function describePhotonPlace(props) {
  if (!props) return '';
  const street = [props.housenumber, props.street].filter(Boolean).join(' ');
  const parts = [props.name, street, props.district || props.locality, props.city || props.county];
  return [...new Set(parts.filter(Boolean))].join(', ');
}
