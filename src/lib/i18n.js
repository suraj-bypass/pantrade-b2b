// PanTrade B2B — language toggle (Hinglish <-> simple Hindi Devanagari).
// 'hi' = Hinglish (default, existing labels). 'dev' = Devanagari.
// Choice persists in localStorage under `pantrade_lang`.
export const LANG_KEY = 'pantrade_lang'

export const STRINGS = {
  catalog: { hi: 'Catalog', dev: 'कैटलॉग' },
  ordersKhata: { hi: 'Orders & Khata', dev: 'ऑर्डर और खाता' },
  admin: { hi: 'Admin', dev: 'एडमिन' },
  searchPh: { hi: 'Product, HSN ya brand khojein…', dev: 'प्रोडक्ट, HSN या ब्रांड खोजें…' },
  productsCount: { hi: '{n} products · ₹1,000+ par FREE delivery', dev: '{n} प्रोडक्ट · ₹1,000+ पर FREE डिलीवरी' },
  subtitle: { hi: 'Wholesale Supply Portal · B2B · 18+', dev: 'थोक सप्लाई पोर्टल · B2B · 18+' },
  login: { hi: 'Login', dev: 'लॉगिन' },
  logout: { hi: 'Logout', dev: 'लॉगआउट' },
  myCart: { hi: 'Meri Cart', dev: 'मेरी कार्ट' },
  orderPlacedTitle: { hi: 'Order Place Ho Gaya', dev: 'ऑर्डर हो गया' },
  totalPayable: { hi: 'Total Payable', dev: 'कुल भुगतान' },
  placeOrder: { hi: 'Order Place Karein', dev: 'ऑर्डर करें' },
  viewCart: { hi: 'Cart Dekhein →', dev: 'कार्ट देखें →' },
  ordersTitle: { hi: 'Orders & Khata', dev: 'ऑर्डर और खाता' },
  repeatOrder: { hi: 'Repeat Order', dev: 'फिर से ऑर्डर करें' },
  cancelOrder: { hi: 'Cancel Order', dev: 'ऑर्डर रद्द करें' },
  cancelConfirm: { hi: 'Kya aap ye order cancel karna chahte hain?', dev: 'क्या आप यह ऑर्डर रद्द करना चाहते हैं?' },
  cancelled: { hi: 'Cancelled', dev: 'रद्द' },
  paymentReceived: { hi: 'Payment Received', dev: 'भुगतान मिल गया' },
  statusPlaced: { hi: 'Placed', dev: 'ऑर्डर मिला' },
  statusPacked: { hi: 'Packed', dev: 'पैक हो गया' },
  statusOut: { hi: 'Out for Delivery', dev: 'डिलीवरी पर निकला' },
  statusDelivered: { hi: 'Delivered', dev: 'डिलीवर हो गया' },
  newItem: { hi: 'Naya Item Mangwayein', dev: 'नया सामान मंगवाएं' },
  add: { hi: '+ Add', dev: '+ जोड़ें' },
  netRate: { hi: 'Net Wholesale Rate', dev: 'थोक रेट' },
  catAll: { hi: 'Sabhi', dev: 'सभी' },
  catCigarettes: { hi: 'Cigarettes', dev: 'सिगरेट' },
  catPaanMasala: { hi: 'Paan Masala', dev: 'पान मसाला' },
  catZarda: { hi: 'Zarda & Khaini', dev: 'ज़र्दा और खैनी' },
  catBetel: { hi: 'Paan Patta & Supari', dev: 'पान पत्ता और सुपारी' },
  catAccessories: { hi: 'Accessories', dev: 'एक्सेसरीज़' },
  logoutConfirm: { hi: 'Logout karein? Aapki cart aapke number par save rahegi, dobara login par wapas milegi.', dev: 'लॉगआउट करें? आपकी कार्ट आपके नंबर पर सेव रहेगी, दोबारा लॉगिन पर वापस मिलेगी।' },
  clearCartConfirm: { hi: 'Cart ki saari items hata dein?', dev: 'कार्ट की सारी चीज़ें हटा दें?' },
  confirmTitle: { hi: 'Confirm karein', dev: 'पुष्टि करें' },
  noProduct: { hi: 'Koi product nahi mila. Search ya category badal kar dekhein.', dev: 'कोई प्रोडक्ट नहीं मिला। सर्च या कैटेगरी बदलकर देखें।' },
}

export function t(lang, key, vars) {
  const entry = STRINGS[key]
  const s = (entry && entry[lang]) || (entry && entry.hi) || key
  if (!vars) return s
  return Object.entries(vars).reduce((acc, [k, v]) => acc.replace(`{${k}}`, v), s)
}
