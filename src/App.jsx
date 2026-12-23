import React, { Suspense, useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { alignImageViews } from "./domain/products/imageViews.js";
import { getPublicSiteOrigin } from "./constants/site.js";
import { DEFAULT_HERO_IMAGE } from "./domain/store/defaultHero.js";
import { MobileStoreHeader } from "./components/common/MobileStoreHeader.jsx";
import { StoreNotification } from "./components/common/StoreNotification.jsx";
import { getProductSeo } from "./domain/products/seo.js";
import { getStoreSeo, normalizeSeoSettings } from "./domain/store/seoSettings.js";
import {
  ShoppingBag,
  Plus,
  Minus,
  MessageCircle,
  Search,
  Filter,
  Heart,
  Star,
  ChevronRight,
  ChevronLeft,
  ShieldCheck,
  RotateCcw,
  X,
  Tag,
  Tags,
  PencilLine,
  Clock3,
  Package,
  KeyRound,
  CheckCircle2,
  Eye,
  Menu,
  UserRound,
  House,
  LayoutGrid,
  Copy,
  Navigation,
  Mail,
  MapPin,
  Send,
  ArrowUpRight,
} from "lucide-react";
import {
  couponToDraft,
  createEmptyCouponDraft,
  normalizeCode,
  normalizeCouponList,
  parseCouponDraft,
} from "./services/couponService";
import {
  getAdminSessionStatus,
  loginAdminSession,
  logoutAdminSession,
  touchAdminSession,
} from "./services/adminSessionService";
import {
  changeUserPassword,
  confirmUserPasswordReset,
  getUserSessionStatus,
  loginUserAccount,
  logoutUserAccount,
  requestUserPasswordReset,
  registerUserAccount,
  updateUserProfile,
} from "./services/userAccountService";
import {
  deleteAdminUserRecord,
  generateAdminUserPasswordResetLink,
  listAdminUsers,
  sendAdminUserPasswordResetLink,
  updateAdminUserRecord,
} from "./services/adminUsersService";
import {
  adoptCatalogVersion,
  createServerCheckoutOrder,
  checkServerCheckoutReservation,
  adjustServerCheckoutReservation,
  getCheckoutReservationId,
  clearCheckoutReservation,
  deleteServerOrder,
  deleteServerOrders,
  getCatalogState,
  getRealtimeSyncStatus,
  getSecurityMetricsSnapshot,
  listServerOrders,
  previewCouponApplication,
  resetSecurityMetricsSnapshot,
  syncCatalogState,
  syncContactState,
  syncMaintenanceState,
  updateServerOrder,
} from "./services/serverStateService";
import { confirmImageOpens, dataUrlToBlob, uploadCatalogProductImage, uploadPreparedCatalogImage } from "./services/blobImageService";
import { uploadCatalogImageFiles } from "./domain/admin/catalogImageUpload";
import { isLegacyInlineCatalogImage, migrateLegacyCatalogImages } from "./domain/admin/legacyImageMigration";
import { useBodyScrollLock } from "./hooks/useBodyScrollLock";
import { leaveHistoryEntries } from "./utils/historyExit.js";
import { useMobileNavGuards } from "./hooks/useMobileNavGuards";
import { useSwipeGesture } from "./hooks/useSwipeGesture";
import { useImagePending } from "./hooks/useImagePending.js";
import { usePrefersReducedMotion } from "./hooks/usePrefersReducedMotion.js";
import { ImageLoadingIndicator } from "./components/ui/ImageLoadingIndicator.jsx";
import { useCatalogBootstrap } from "./hooks/useCatalogBootstrap";
import { useRealtimeSync } from "./hooks/useRealtimeSync";
import { useCheckoutAvailability } from "./hooks/useCheckoutAvailability";
import { shouldApplyCatalogSnapshot } from "./domain/sync/syncCalculations.js";
import { checkCartAvailability, isUnansweredRequest, unverifiedAvailability } from "./domain/orders/cartAvailability.js";
import { askUntilAnswered, retryBriefly } from "./domain/sync/askUntilAnswered.js";
import { projectCartStock, preserveCartSelection } from "./domain/orders/cartEditing.js";
import { getStockNotificationPresentation, isMaintenanceAvailability } from "./domain/notifications/stock.js";
import { readCheckoutHistoryDepth } from "./domain/orders/checkoutHistory.js";
import { useUserStateSync } from "./hooks/useUserStateSync";
import { buildUserStateSignature, hydrateRemoteUserState } from "./domain/user/remoteState";
import { resolvePublicLocation } from "./domain/contact/publicLocation";
import {
  normalizeBankAccounts,
  paymentSettingsMatch,
  withBankAccounts,
} from "./domain/contact/paymentSettings";
import { enqueueAsyncOperation } from "./utils/asyncQueue";
import {
  PRODUCT_DRAFT_MAX_CHARS,
  addSizeToColorDrafts,
  createProductDraftPayload,
  getProductFormSignature,
  moveColorImageInDrafts,
  parseProductDraftPayload,
  removeSizeFromColorDrafts,
} from "./domain/admin/productDraft";
import { trackAnalyticsEvent } from "./services/analyticsService";
import { AnimatedCurrencyValue } from "./components/ui/AnimatedCurrencyValue";
import { EmotionalEmptyState } from "./components/ui/EmotionalEmptyState";
import { CustomDropdown } from "./components/ui/CustomDropdown";
import { MaintenancePage } from "./components/common/MaintenancePage";
import { GoogleMapPreview } from "./components/common/GoogleMapPreview";
import { normalizeMaintenanceSettings, DEFAULT_MAINTENANCE_SETTINGS, readMaintenanceBootstrap } from "./domain/store/maintenance.js";
import { resolvePickupLocation } from "./domain/contact/pickupLocation.js";
import { normalizeOrderStatusForOrder } from "./domain/orders/status";
import {
  PAYMENT_METHODS,
  getPaymentMethodLabel,
  normalizeCardFeePercent,
  normalizePaymentMethod,
} from "./domain/orders/payment";
import {
  createEmptyPendingWhatsAppConfirmation,
  createOrderSuccessModalState,
  createPendingWhatsAppConfirmation,
  markPendingWhatsAppAsOpened,
  normalizePendingWhatsAppConfirmation,
} from "./domain/orders/pendingWhatsAppConfirmation";
import { OrderStatusProgress } from "./components/orders/OrderStatusProgress";
import { MemoFeaturedProductMarquee as ExternalFeaturedProductMarquee } from "./components/catalog/FeaturedProductMarquee";
import { MemoCatalogProductCard as ExternalMemoCatalogProductCard } from "./components/catalog/CatalogProductCard";
import { CatalogSkeletonCard as ExternalCatalogSkeletonCard } from "./components/catalog/CatalogSkeletonCard";
import { CatalogPagination as ExternalCatalogPagination } from "./components/catalog/CatalogPagination";
import { OuterwearFinder } from "./components/catalog/OuterwearFinder";
import { DESKTOP_CATALOG_PAGE_SIZE, MOBILE_CATALOG_PAGE_SIZE, getCatalogPagination } from "./domain/products/catalogPagination";
import { getAvailableCatalogSizes, matchesCatalogSize } from "./domain/products/catalogSizeFilter.js";
import whatsappIconUrl from "./assets/social/whatsapp.svg";
import instagramIconUrl from "./assets/social/instagram.svg";
import facebookIconUrl from "./assets/social/facebook.svg";
import tiktokIconUrl from "./assets/social/tiktok.svg";
import { getProductColorSwatch, normalizeProductColorHex } from "./utils/productColor";
import { getDistinctiveLabels, syncProductSelections } from "./domain/products/catalogPresentation";
import { saveCatalogPrincipalColor } from "./domain/admin/catalogPrincipalColor.js";
import { getResponsiveImageSources, applyImageFallback } from "./domain/products/imageSources.js";
import "./App.css";
import {
  STORAGE_KEYS,
  PASSWORD_SECURITY,
  AUTH_FORM_DEFAULTS,
  AUTH_FIELD_LIMITS,
  FILE_SECURITY,
  PRODUCT_FORM_LIMITS,
  FALLBACK_IMAGE,
  PRODUCT_TYPE_OPTIONS,
  OFFER_TAB_VALUE,
  ADMIN_ORDER_DATE_FILTERS,
  ADMIN_ORDER_DELIVERY_FILTERS,
  ADMIN_ORDER_STATUS_FILTERS,
  TOAST_DURATION_MS,
  MAX_ADDRESS_BOOK_ENTRIES,
  DEFAULT_WHATSAPP_COUNTRY_CODE,
} from "./constants";
import {
  normalizeEntityId,
  normalizeOptionLabel,
  sanitizeLine,
  sanitizeParagraph,
  stripDangerousContent,
  normalizeSearchText,
  normalizeEmail,
  slugify,
  splitFilterTagsText,
  currency,
  discountPercent,
  computeOfferPrice,
  normalizeOfferDiscountMode,
  parseLoosePositiveNumber,
  resolveOfferDiscount,
  hasRawOfferMetadata,
  readStorage,
  saveStorage,
  removeStorage,
  normalizePhoneNumber,
  normalizeUserPhoneNumber,
  normalizeWhatsAppInternationalNumber,
  normalizeSafeUrl,
  isValidEmail,
  normalizeContactEmail,
  buildMailtoLink,
  buildWhatsAppLink,
  buildWhatsAppApiSendLink,
  buildWhatsAppWebSendLink,
  buildWhatsAppLinkFromBase,
  launchExternalUrl,
  launchWhatsAppUrl,
  copyTextToClipboard,
  normalizeImageSource,
  fileToDataUrl,
  createUid,
  createUuid,
  formatMinutesRemaining,
  formatAdminTimestamp,
  hasStrongPassword,
  normalizeUsername,
  buildAuthValidation,
} from "./utils";
import {
  DEFAULT_SHIPPING_SETTINGS,
  normalizeShippingSettings,
} from "./domain/orders/shippingSettings.js";

import { lazyWithRetry } from "./utils/lazyWithRetry.js";
import { ErrorBoundary } from "./components/ui/ErrorBoundary.jsx";

const { startTransition } = React;
const UserAuthSheet = lazyWithRetry(() => import("./components/modals/AuthModals").then((module) => ({ default: module.UserAuthModal })));
const ProfileModal = lazyWithRetry(() => import("./components/modals/AuthModals").then((module) => ({ default: module.ProfileModal })));
const ExternalAdminPanelModal = lazyWithRetry(() => import("./components/admin/AdminPanelModal").then((module) => ({ default: module.AdminPanelModal || module.default })));
const MAX_RECENTLY_VIEWED_PRODUCTS = 4;
const ProductModal = lazyWithRetry(() => import("./components/products/ProductModal"));
const CartSummaryModal = lazyWithRetry(() => import("./components/cart/CartSummaryModal"));
const FavoritesModal = lazyWithRetry(() => import("./components/cart/FavoritesModal"));
const ProfileQuickMenu = lazyWithRetry(() => import("./components/cart/ProfileQuickMenu"));
const OrdersModal = lazyWithRetry(() => import("./components/orders/OrdersModal"));
const LegalPage = lazyWithRetry(() => import("./components/legal/LegalPage"));
const OrderSuccessRedirectModal = lazyWithRetry(() => import("./components/modals/OrderSuccessRedirectModal").then((module) => ({ default: module.OrderSuccessRedirectModal || module.default })));
const ConfirmModal = lazyWithRetry(() => import("./components/ui/ConfirmModal").then((module) => ({ default: module.ConfirmModal || module.default })));

/** Module-level route set — avoids re-instantiation on every render (#11). */
const LEGAL_ROUTE_TO_TAB = Object.freeze({
  "/legal/cambios": "exchanges",
  "/legal/privacidad": "privacy",
  "/legal/terminos": "terms",
  "/legal/cookies": "cookies",
});
const LEGAL_TAB_TO_ROUTE = Object.freeze(Object.fromEntries(
  Object.entries(LEGAL_ROUTE_TO_TAB).map(([route, tab]) => [tab, route]),
));
const LEGAL_ROUTE_META = Object.freeze({
  exchanges: { title: "Política de cambios", description: "Consulta los requisitos, plazos y excepciones para cambios de prendas en Adriego Store." },
  privacy: { title: "Política de privacidad", description: "Conoce cómo Adriego Store utiliza, protege y conserva los datos necesarios para gestionar cuentas y pedidos." },
  terms: { title: "Términos de compra", description: "Consulta las condiciones de catálogo, disponibilidad, pagos, pedidos y entregas de Adriego Store." },
  cookies: { title: "Uso de cookies", description: "Conoce las cookies técnicas, de seguridad, sesión y analítica utilizadas por Adriego Store." },
});
const KNOWN_DIRECT_ROUTES = new Set(["/", "/cuenta/restablecer", "/carrito", "/favoritos", "/pedidos", "/buscar", "/error-preview", ...Object.keys(LEGAL_ROUTE_TO_TAB)]);
const ADMIN_WORKSPACE_HISTORY_KEY = "__adriegoAdminWorkspace";
const ORDERS_PAGE_HISTORY_KEY = "__adriegoOrdersPage";
const CART_PAGE_HISTORY_KEY = "__adriegoCartPage";
const FAVORITES_PAGE_HISTORY_KEY = "__adriegoFavoritesPage";
const PRODUCT_PAGE_HISTORY_KEY = "__adriegoProductPage";
const PRODUCT_DEPTH_HISTORY_KEY = "__adriegoProductDepth";
const LEGAL_PAGE_HISTORY_KEY = "__adriegoLegalPage";
const CATALOG_SCROLL_HISTORY_KEY = "__adriegoCatalogScrollY";
const PRIVATE_UTILITY_ROUTES = new Set(["/carrito", "/favoritos", "/pedidos"]);
const MAX_IMPORT_SYNC_BYTES = 3_500_000;
const ADMIN_ROUTE_TO_TAB = {
  "/admin": "resumen", "/admin/hoy": "resumen", "/admin/catalogo": "catalogo",
  "/admin/catalogo/nuevo": "producto", "/admin/importar": "importar", "/admin/inventario": "inventario",
  "/admin/ofertas": "ofertas", "/admin/cupones": "cupones", "/admin/taxonomias": "taxonomias",
  "/admin/pedidos": "pedidos", "/admin/clientes": "usuarios", "/admin/configuracion": "portada",
  "/admin/cuentas": "cuentas", "/admin/contacto": "contacto", "/admin/seguridad": "seguridad",
  "/admin/identidad": "seo",
};
const ADMIN_TAB_TO_ROUTE = {
  resumen: "/admin/hoy", catalogo: "/admin/catalogo", producto: "/admin/catalogo/nuevo",
  importar: "/admin/importar", inventario: "/admin/inventario", ofertas: "/admin/ofertas",
  cupones: "/admin/cupones", taxonomias: "/admin/taxonomias", pedidos: "/admin/pedidos",
  usuarios: "/admin/clientes", portada: "/admin/configuracion", cuentas: "/admin/cuentas",
  contacto: "/admin/contacto", seguridad: "/admin/seguridad",
  seo: "/admin/identidad",
};

function resolveAdminTabFromPath(path = "") {
  const normalized = String(path || "").replace(/\/+$/, "") || "/";
  if (/^\/admin\/catalogo\/[^/]+$/.test(normalized)) return "producto";
  return ADMIN_ROUTE_TO_TAB[normalized] || "resumen";
}

function isAdminRoute(path = "") {
  return /^\/admin(?:\/|$)/.test(String(path || ""));
}

function RouteNotFound({
  onReturnHome,
  title = "No encontramos esa página",
  message = "El enlace puede haber cambiado o la prenda ya no está disponible. Regresa al catálogo para seguir explorando.",
}) {
  return (
    <main className="route-not-found">
      <section className="route-not-found-card" aria-labelledby="route-not-found-title">
        <p className="eyebrow">ADRIEGO STORE</p>
        <h1 id="route-not-found-title">{title}</h1>
        <p>{message}</p>
        <button type="button" className="btn btn-primary" onClick={onReturnHome}>
          Volver al inicio <ArrowUpRight size={16} aria-hidden="true" />
        </button>
      </section>
    </main>
  );
}

function PortraitOrientationGuard({ brandName = "Adriego Store" }) {
  return (
    <aside className="portrait-orientation-guard" role="dialog" aria-modal="true" aria-labelledby="portrait-orientation-title" aria-describedby="portrait-orientation-description">
      <div className="portrait-orientation-card">
        <RotateCcw size={30} strokeWidth={1.5} aria-hidden="true" />
        <h2 id="portrait-orientation-title">Gira tu teléfono</h2>
        <p id="portrait-orientation-description">{brandName} está diseñada para verse en vertical. Vuelve a esa posición para continuar.</p>
      </div>
    </aside>
  );
}

/**
 * Safe error thrower for /error-preview route (#5).
 * Throws in componentDidMount instead of render to avoid React concurrent mode
 * re-render loops and the development error overlay.
 */
class ErrorPreviewThrower extends React.Component {
  componentDidMount() {
    throw new Error("Simulación controlada para previsualizar la pantalla Editorial Atelier.");
  }
  render() {
    return null;
  }
}

const CATALOG_SORT_OPTIONS = new Set(["destacados", "nuevos", "mejor-valorados", "precio-asc", "precio-desc"]);

function readCatalogRouteState() {
  const defaults = { search: "", category: "Todos", productType: "Todos", size: "", sortBy: "destacados", page: 1 };
  if (typeof window === "undefined") return defaults;
  const params = new URL(window.location.href).searchParams;
  const parsedPage = Math.floor(Number(params.get("pagina")));
  const requestedSort = sanitizeLine(params.get("orden") || "");
  return {
    search: sanitizeLine(params.get("q") || "").slice(0, 120),
    category: sanitizeLine(params.get("categoria") || "").slice(0, 80) || defaults.category,
    productType: sanitizeLine(params.get("tipo") || "").slice(0, 80) || defaults.productType,
    size: sanitizeLine(params.get("talla") || "").slice(0, 32),
    sortBy: CATALOG_SORT_OPTIONS.has(requestedSort) ? requestedSort : defaults.sortBy,
    page: Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : defaults.page,
  };
}

function decodeRouteSegment(value) {
  try {
    return slugify(decodeURIComponent(String(value || "")));
  } catch {
    return "";
  }
}

function upsertRouteMeta(selector, [attribute, attributeValue], content) {
  if (typeof document === "undefined") return;
  let meta = document.querySelector(selector);
  if (!meta) {
    meta = document.createElement("meta");
    meta.setAttribute(attribute, attributeValue);
    document.head.appendChild(meta);
  }
  meta.setAttribute("content", String(content || ""));
}

function readStoredProductDraft() {
  if (typeof window === "undefined") return null;
  try {
    const rawValue = window.localStorage.getItem(STORAGE_KEYS.adminProductDraft);
    const parsed = parseProductDraftPayload(rawValue);
    if (rawValue && !parsed) window.localStorage.removeItem(STORAGE_KEYS.adminProductDraft);
    return parsed;
  } catch {
    return null;
  }
}

function removeStoredProductDraft() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(STORAGE_KEYS.adminProductDraft);
  } catch {
    // Storage can be unavailable in private or restricted browser contexts.
  }
}


function normalizeStoredFavorites(rawValue = []) {
  const list = Array.isArray(rawValue) ? rawValue : [];
  return [...new Set(list.map((entry) => normalizeEntityId(entry)).filter(Boolean))];
}

function normalizeRecentlyViewedProductIds(rawValue = []) {
  const list = Array.isArray(rawValue) ? rawValue : [];
  return [...new Set(list.map((entry) => normalizeEntityId(entry)).filter(Boolean))]
    .slice(0, MAX_RECENTLY_VIEWED_PRODUCTS);
}

function normalizeStoredCart(rawValue = []) {
  const list = Array.isArray(rawValue) ? rawValue : [];
  return list
    .map((item) => {
      const id = normalizeEntityId(item?.id);
      const color = normalizeOptionLabel(item?.color || "");
      const size = normalizeOptionLabel(item?.size || "");
      if (!id || !color || !size) return null;
      const quantity = Math.max(1, Math.min(10, Number(item?.quantity) || 1));
      const key = sanitizeLine(item?.key || `${id}-${color}-${size}`) || `${id}-${color}-${size}`;
      return {
        ...item,
        id,
        color,
        size,
        quantity,
        key,
      };
    })
    .filter(Boolean);
}

function normalizeAccountCartState(rawValue = []) {
  return normalizeStoredCart(rawValue).map((item) => ({
    key: sanitizeLine(item.key || `${item.id}-${item.color}-${item.size}`),
    id: normalizeEntityId(item.id),
    color: normalizeOptionLabel(item.color || ""),
    size: normalizeOptionLabel(item.size || ""),
    quantity: Math.max(1, Math.min(10, Number(item.quantity) || 1)),
  }));
}



function normalizeManagedEntity(entry, prefix = "item") {
  const name = normalizeOptionLabel(typeof entry === "string" ? entry : entry?.name || entry?.label || "");
  const slug = slugify(typeof entry === "string" ? entry : entry?.slug || entry?.name || entry?.label || "");
  const id = typeof entry === "object" && entry?.id ? entry.id : `${prefix}-${slug || createUid()}`;
  return {
    id,
    name,
    slug,
    active: typeof entry === "object" ? entry?.active !== false : true,
    draftName: name,
    draftSlug: slug,
  };
}

function buildManagedEntities(rawEntries = null, fallbackNames = [], discoveredNames = [], prefix = "item") {
  const sourceEntries = Array.isArray(rawEntries)
    ? rawEntries
    : [...(fallbackNames || []), ...(discoveredNames || [])];

  const map = new Map();
  sourceEntries.forEach((item) => {
    const entry = normalizeManagedEntity(item, prefix);
    if (!entry.name) return;
    const key = entry.name.toLowerCase();
    if (!map.has(key)) {
      map.set(key, entry);
      return;
    }
    const previous = map.get(key);
    map.set(key, {
      ...previous,
      id: previous.id || entry.id,
      active: previous.active ?? entry.active,
      slug: previous.slug || entry.slug,
      draftName: previous.draftName || previous.name || entry.name,
      draftSlug: previous.draftSlug || previous.slug || entry.slug,
    });
  });

  return Array.from(map.values());
}

function ensureManagedEntity(records = [], rawName, prefix = "item") {
  const name = normalizeOptionLabel(rawName);
  if (!name) return records;
  const index = records.findIndex((item) => item.name.toLowerCase() === name.toLowerCase());
  if (index >= 0) {
    const current = records[index];
    if (current.active) return records;
    return records.map((record, recordIndex) => recordIndex === index ? { ...record, active: true, draftName: record.name, draftSlug: record.slug } : record);
  }
  const slug = slugify(name);
  return [
    ...records,
    {
      id: `${prefix}-${slug || createUid()}`,
      name,
      slug,
      active: true,
      draftName: name,
      draftSlug: slug,
    },
  ];
}



const defaultContactSettings = {
  address: "Av. Principal 123, Quito, Ecuador",
  locationNote: "Te esperamos en nuestro showroom para una asesora personalizada; también puedes abrir la ruta en Google Maps y llegar en minutos.",
  whatsappNumber: "593999999999",
  whatsappLink: "",
  phone: "",
  email: "",
  mapsLink: "https://www.google.com/maps/place/Adriego+Store/@-0.2158125,-78.5186374,17z",
  mapsEmbedUrl: "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3989.790017469228!2d-78.51863742526326!3d-0.2158124997820626!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x91d59b000d5ae049%3A0x6c71bf0b3d7e79e6!2sAdriego%20Store!5e0!3m2!1ses!2sec!4v1787832725117!5m2!1ses!2sec",
  instagram: "https://instagram.com/adriegostore",
  facebook: "https://facebook.com/adriegostore",
  tiktok: "",
  paymentSettings: {
    bankAccounts: [],
    bankName: "",
    accountType: "Ahorros",
    accountNumber: "",
    accountHolder: "",
    accountId: "",
    bankLogoImage: "",
    bankQrImage: "",
    cardFeePercent: 6,
  },
};

const defaultStoreSettings = {
  brandLabel: "Chompas y abrigos",
  brandName: "ADRIEGO STORE",
  heroBadgeText: "Centro Comercial El Tejar, Quito",
  primaryCtaText: "Explorar colección",
  offerLabel: "Ofertas",
  offerPercentage: 30,
  offerText: "Prendas seleccionadas con precio especial por tiempo limitado.",
  saleTitle: "Tu pedido, claro y sencillo.",
  saleDescription: "Elige tus prendas, confirma tus datos y envía tu pedido. Adjunta tu transferencia en la web o solicita el enlace de tarjeta por WhatsApp.",
  footerTitle: "¿Necesitas ayuda para elegir?",
  footerText: "Escríbenos para consultar tallas, colores, disponibilidad o el estado de tu pedido.",
  outerwearFinder: {
    title: "¿Qué abrigo buscas?",
    description: "Elige un estilo y te mostramos lo que hay en la tienda.",
    image: "/editorial/outerwear-finder.png",
    imageAlt: "Tres modelos luciendo una gabardina, un acolchado con peluche y una chompa ligera",
    primaryCta: "Ver estas prendas",
    secondaryCta: "Ver catálogo completo",
    options: [
      { id: "peluche", label: "Acolchado con peluche", description: "Con capucha de peluche, para los días más fríos", query: "peluche" },
      { id: "reversible", label: "Gabardina reversible", description: "Se usa por los dos lados", query: "reversible gabardina" },
      { id: "ligera", label: "Chompa ligera", description: "Más liviana, para todos los días", query: "chompa" },
    ],
  },
  automationSettings: {
    postPurchaseEnabled: false,
    postPurchaseTemplate: "",
    abandonedCartEnabled: true,
    abandonedCartDelayMinutes: 45,
    abandonedCartTemplate: "Hola {cliente}, tienes {items} producto(s) pendientes por {total}. Si quieres, te ayudo a cerrarlo ahora mismo.",
  },
  shippingSettings: { ...DEFAULT_SHIPPING_SETTINGS },
  maintenanceSettings: { ...DEFAULT_MAINTENANCE_SETTINGS },
  heroSlides: [
    {
      id: "slide-1",
      title: "Una gabardina, dos lados",
      subtitle: "Beige por fuera, celeste acolchado por dentro. Úsala del lado que quieras.",
      image: DEFAULT_HERO_IMAGE,
      linkedProductId: "",
      targetUrl: "",
    },
    {
      id: "slide-2",
      title: "Larga y con capucha de peluche",
      subtitle: "La Clásica Larga viene en azul marino, vino, negro, beige, menta y palo de rosa.",
      image: "https://ik.imagekit.io/adriegostore/catalog/products/2026-09/a19b43f2-66fb-4e30-ba06-80cb1de4e318_woN1ee9hd.webp",
      linkedProductId: "",
      targetUrl: "",
    },
    {
      id: "slide-3",
      title: "Chompa Estrella 3/4",
      subtitle: "Acolchada, sin peluche y con forro interior estampado de estrellas.",
      image: "https://ik.imagekit.io/adriegostore/catalog/products/2026-09/d10def46-e6c1-4c2c-a679-6cda23a7fb08_Opk-cjGAw.webp",
      linkedProductId: "",
      targetUrl: "",
    },
  ],
};




function normalizeAutomationSettings(rawSettings = {}) {
  const source = rawSettings && typeof rawSettings === "object" ? rawSettings : {};
  const abandonedCartTemplate = sanitizeParagraph(source.abandonedCartTemplate || defaultStoreSettings.automationSettings.abandonedCartTemplate).slice(0, 600);
  const parsedDelay = Math.floor(Number(source.abandonedCartDelayMinutes));
  const abandonedCartDelayMinutes = Number.isFinite(parsedDelay)
    ? Math.min(1440, Math.max(5, parsedDelay))
    : defaultStoreSettings.automationSettings.abandonedCartDelayMinutes;
  return {
    postPurchaseEnabled: false,
    postPurchaseTemplate: "",
    abandonedCartEnabled: source.abandonedCartEnabled !== false,
    abandonedCartDelayMinutes,
    abandonedCartTemplate: abandonedCartTemplate || defaultStoreSettings.automationSettings.abandonedCartTemplate,
  };
}

function buildCouponFallbackState(couponCode, subtotal, message = "") {
  return {
    ok: false,
    code: normalizeCode(couponCode),
    message: message || "No pudimos validar el cupón en este momento.",
    subtotal,
    eligibleSubtotal: subtotal,
    excludedSubtotal: 0,
    discountAmount: 0,
    minPurchase: 0,
    total: subtotal,
    eligibleItemsCount: 0,
    excludedItemsCount: 0,
  };
}



function normalizeAddressBookEntry(rawEntry = {}, fallbackId = "") {
  const address = sanitizeParagraph(rawEntry?.address || "").slice(0, 320);
  if (!address) return null;
  const normalizedId = normalizeEntityId(rawEntry?.id || fallbackId || createUid());
  return {
    id: normalizedId || createUid(),
    label: sanitizeLine(rawEntry?.label || "Dirección guardada").slice(0, 48) || "Dirección guardada",
    fullName: sanitizeLine(rawEntry?.fullName || rawEntry?.recipientName || "").slice(0, 80),
    idNumber: sanitizeLine(rawEntry?.idNumber || "").slice(0, 25),
    address,
    city: sanitizeLine(rawEntry?.city || "").slice(0, 80),
    reference: sanitizeParagraph(rawEntry?.reference || "").slice(0, 260),
    phone: normalizeUserPhoneNumber(rawEntry?.phone || ""),
    isDefault: Boolean(rawEntry?.isDefault),
    updatedAt: String(rawEntry?.updatedAt || new Date().toISOString()),
  };
}

function normalizeAddressBook(rawAddressBook = [], options = {}) {
  const source = Array.isArray(rawAddressBook) ? rawAddressBook : [];
  const allowFallback = Boolean(options?.allowFallback);
  const fallbackAddress = sanitizeParagraph(options?.fallbackAddress || "").slice(0, 320);
  const fallbackPhone = normalizeUserPhoneNumber(options?.fallbackPhone || "");
  const fallbackFullName = sanitizeLine(options?.fallbackFullName || "");
  const fallbackIdNumber = sanitizeLine(options?.fallbackIdNumber || "");
  const deduped = [];
  const seenIds = new Set();

  source.forEach((entry, index) => {
    const normalized = normalizeAddressBookEntry(entry, `addr-${index + 1}`);
    if (!normalized) return;
    if (seenIds.has(normalized.id)) return;
    seenIds.add(normalized.id);
    deduped.push(normalized);
  });

  if (!deduped.length && allowFallback && fallbackAddress) {
    deduped.push(normalizeAddressBookEntry({
      label: "Principal",
      fullName: fallbackFullName,
      idNumber: fallbackIdNumber,
      address: fallbackAddress,
      phone: fallbackPhone,
      isDefault: true,
    }, "addr-default"));
  }

  const clipped = deduped
    .filter(Boolean)
    .slice(0, MAX_ADDRESS_BOOK_ENTRIES);

  if (!clipped.length) return [];
  const explicitDefaultIndex = clipped.findIndex((entry) => entry.isDefault);
  return clipped.map((entry, index) => ({
    ...entry,
    isDefault: explicitDefaultIndex >= 0 ? explicitDefaultIndex === index : index === 0,
  }));
}

function getDefaultAddressBookEntry(addressBook = []) {
  const normalizedBook = normalizeAddressBook(addressBook);
  if (!normalizedBook.length) return null;
  return normalizedBook.find((entry) => entry.isDefault) || normalizedBook[0] || null;
}

function isSameAddressBookEntry(left = {}, right = {}) {
  return sanitizeParagraph(left.address || "") === sanitizeParagraph(right.address || "")
    && sanitizeLine(left.city || "") === sanitizeLine(right.city || "")
    && sanitizeParagraph(left.reference || "") === sanitizeParagraph(right.reference || "")
    && normalizeUserPhoneNumber(left.phone || "") === normalizeUserPhoneNumber(right.phone || "");
}




const BRAND_ICON_MAP = {
  whatsapp: whatsappIconUrl,
  instagram: instagramIconUrl,
  facebook: facebookIconUrl,
  tiktok: tiktokIconUrl,
};

function BrandSocialIcon({ icon, label, size = 15 }) {
  const iconUrl = BRAND_ICON_MAP[icon];
  if (!iconUrl) return null;
  return (
    <img
      src={iconUrl}
      alt=""
      aria-hidden="true"
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      data-label={label}
    />
  );
}






function createEmptyProductForm() {
  return {
    id: null,
    sku: "",
    name: "",
    price: "",
    oldPrice: "",
    category: "Mujer",
    productType: "General",
    description: "",
    filterTagsText: "",
    catalogColor: "Negro",
    featured: false,
    rating: "",
    newArrival: false,
    isPublic: false,
    offerEnabled: false,
    offerDiscountMode: "percent",
    offerDiscountValue: "0",
    offerExtraDiscount: "0",
    colorsData: [
      {
        uid: createUid(),
        name: "Negro",
        hex: "#171717",
        images: [""],
        imageViews: [""],
        sizes: [
          { uid: createUid(), size: "Única", stock: "0" },
        ],
      },
    ],
  };
}

function normalizeProduct(rawProduct) {
  const rawColors = Array.isArray(rawProduct.colors)
    ? rawProduct.colors
    : typeof rawProduct.colors === "string"
      ? rawProduct.colors.split(",").map((item) => item.trim()).filter(Boolean)
      : [];

  let imagesByColor = rawProduct.imagesByColor || {};
  if ((!imagesByColor || Object.keys(imagesByColor).length === 0) && rawProduct.image) {
    const fallbackColor = rawColors[0] || "General";
    imagesByColor = { [fallbackColor]: [rawProduct.image] };
  }

  const colorNames = Object.keys(imagesByColor).length ? Object.keys(imagesByColor) : rawColors.length ? rawColors : ["General"];
  const catalogColor = colorNames.includes(rawProduct.catalogColor) ? rawProduct.catalogColor : colorNames[0];
  const fallbackImage = [].concat.apply([], Object.values(imagesByColor)).find(Boolean) || FALLBACK_IMAGE;
  const safeImagesByColor = Object.fromEntries(
    colorNames.map((color) => {
      const safeImages = Array.isArray(imagesByColor[color]) ? imagesByColor[color].map((item) => normalizeImageSource(item)).filter(Boolean) : [];
      return [color, safeImages.length ? safeImages : [fallbackImage]];
    }),
  );
  const imageViewsByColor = Object.fromEntries(
    colorNames.map((color) => {
      const images = safeImagesByColor[color] || [];
      const rawViews = Array.isArray(rawProduct.imageViewsByColor?.[color])
        ? rawProduct.imageViewsByColor[color]
        : [];
      return [color, alignImageViews(imagesByColor[color], rawViews, images, normalizeImageSource)];
    }),
  );
  const colorSwatches = Object.fromEntries(colorNames.map((color) => [
    color,
    getProductColorSwatch(color, rawProduct.colorSwatches?.[color]),
  ]));

  const sizes = Array.isArray(rawProduct.sizes)
    ? rawProduct.sizes
    : typeof rawProduct.sizes === "string"
      ? rawProduct.sizes.split(",").map((item) => item.trim()).filter(Boolean)
      : ["Única"];

  const normalizedSizes = sizes.length ? sizes : ["Única"];
  const stockBySize = parseStockBySize(rawProduct.stockBySize, normalizedSizes);
  const variants = buildVariantList(rawProduct.variants, colorNames, normalizedSizes, stockBySize);
  const filterTags = Array.isArray(rawProduct.filterTags)
    ? rawProduct.filterTags.map((item) => sanitizeLine(item)).filter(Boolean)
    : splitFilterTagsText(rawProduct.filterTags || "");

  const allSizes = [...new Set((variants.length ? variants : []).map((variant) => variant.size))];
  const offerDiscountMode = normalizeOfferDiscountMode(rawProduct.offerDiscountMode);
  const offerEnabled = Boolean(rawProduct.offerEnabled);
  const rawPrice = Math.max(0, Number(rawProduct.price) || 0);
  const explicitBasePrice = rawProduct.basePrice != null ? Math.max(0, Number(rawProduct.basePrice) || 0) : 0;
  const fallbackOfferPercent = Math.max(0, Number(rawProduct.offerExtraDiscount) || 0);
  const fallbackOfferAmount = Math.max(0, Number(rawProduct.offerExtraAmount) || 0);
  const fallbackOfferValue = rawProduct.offerDiscountValue != null
    ? parseLoosePositiveNumber(rawProduct.offerDiscountValue)
    : (offerDiscountMode === "amount" ? fallbackOfferAmount : fallbackOfferPercent);
  const inferredBasePrice = (() => {
    if (explicitBasePrice > 0 || !offerEnabled) return 0;
    if (offerDiscountMode === "amount") {
      const amount = Math.max(fallbackOfferValue, fallbackOfferAmount);
      return amount > 0 ? rawPrice + amount : 0;
    }
    const percent = Math.min(99, Math.max(fallbackOfferValue, fallbackOfferPercent));
    if (percent <= 0) return 0;
    return rawPrice / Math.max(0.01, (1 - (percent / 100)));
  })();
  const basePrice = Math.max(explicitBasePrice, rawPrice, inferredBasePrice);
  const resolvedOffer = resolveOfferDiscount(basePrice, offerDiscountMode, fallbackOfferValue);
  const effectivePrice = offerEnabled ? computeOfferPrice(basePrice, resolvedOffer.percent) : basePrice;
  const parsedOldPrice = Number(rawProduct.oldPrice != null ? rawProduct.oldPrice : basePrice) || basePrice;
  const oldPrice = Math.max(parsedOldPrice, basePrice);

  return {
    ...rawProduct,
    id: normalizeEntityId(rawProduct.id || createUid()),
    sku: sanitizeLine(rawProduct.sku || "").toUpperCase().slice(0, 60),
    basePrice,
    price: effectivePrice,
    oldPrice,
    description: sanitizeParagraph(rawProduct.description || ""),
    category: sanitizeLine(rawProduct.category || "General"),
    productType: sanitizeLine(rawProduct.productType || "General"),
    imagesByColor: safeImagesByColor,
    imageViewsByColor,
    colorSwatches,
    colors: colorNames,
    catalogColor,
    sizes: allSizes.length ? allSizes : normalizedSizes,
    variants,
    stockBySize: summarizeStockBySize(variants, allSizes.length ? allSizes : normalizedSizes),
    filterTags,
    featured: Boolean(rawProduct.featured),
    rating: Number(rawProduct.rating) || 5,
    newArrival: Boolean(rawProduct.newArrival),
    isPublic: rawProduct.isPublic !== false,
    offerEnabled,
    offerDiscountMode: resolvedOffer.mode,
    offerDiscountValue: resolvedOffer.value,
    offerExtraDiscount: resolvedOffer.percent,
    offerExtraAmount: resolvedOffer.amount,
  };
}

function normalizeMapsEmbedUrl(value = "") {
  const raw = String(value || "").trim();
  if (!raw) return "";
  const srcMatch = raw.match(/src=["']([^"']+)["']/i);
  const candidate = srcMatch ? srcMatch[1].trim() : raw;
  try {
    const parsed = new URL(candidate);
    // Only allow Google Maps embed domains for security
    const isGoogleEmbed = (
      (parsed.hostname === "www.google.com" || parsed.hostname === "google.com" || parsed.hostname === "maps.google.com")
      && (parsed.pathname.startsWith("/maps/embed") || parsed.pathname.startsWith("/maps"))
    );
    if (isGoogleEmbed && (parsed.protocol === "https:" || parsed.protocol === "http:")) {
      return parsed.toString();
    }
  } catch {
    // invalid URL
  }
  return "";
}

function normalizeContactSettings(rawSettings = {}) {
  const rawPaymentSettings = rawSettings.paymentSettings && typeof rawSettings.paymentSettings === "object"
    ? rawSettings.paymentSettings
    : {};
  const defaultPaymentSettings = defaultContactSettings.paymentSettings;
  const bankAccounts = normalizeBankAccounts(rawPaymentSettings).map((account, index) => ({
    id: normalizeEntityId(account.id || `bank-${index + 1}`) || `bank-${index + 1}`,
    bankName: sanitizeLine(account.bankName),
    accountType: sanitizeLine(account.accountType || "Ahorros") || "Ahorros",
    accountNumber: sanitizeLine(account.accountNumber),
    accountHolder: sanitizeLine(account.accountHolder),
    accountId: sanitizeLine(account.accountId),
    bankLogoImage: normalizeImageSource(account.bankLogoImage),
    bankQrImage: normalizeImageSource(account.bankQrImage),
  }));
  const primaryBankAccount = bankAccounts[0] || {};
  return {
    address: sanitizeParagraph(rawSettings.address != null ? rawSettings.address : defaultContactSettings.address),
    legalBusinessName: sanitizeLine(rawSettings.legalBusinessName || "").slice(0, 160),
    legalAddress: sanitizeParagraph(rawSettings.legalAddress || "").slice(0, 280),
    locationNote: sanitizeParagraph(rawSettings.locationNote != null ? rawSettings.locationNote : defaultContactSettings.locationNote),
    whatsappNumber: normalizePhoneNumber(rawSettings.whatsappNumber != null ? rawSettings.whatsappNumber : defaultContactSettings.whatsappNumber),
    whatsappLink: normalizeSafeUrl(rawSettings.whatsappLink != null ? rawSettings.whatsappLink : defaultContactSettings.whatsappLink),
    phone: normalizePhoneNumber(rawSettings.phone != null ? rawSettings.phone : defaultContactSettings.phone),
    email: normalizeContactEmail(rawSettings.email != null ? rawSettings.email : defaultContactSettings.email),
    mapsLink: normalizeSafeUrl(rawSettings.mapsLink != null ? rawSettings.mapsLink : defaultContactSettings.mapsLink),
    mapsEmbedUrl: normalizeMapsEmbedUrl(rawSettings.mapsEmbedUrl != null ? rawSettings.mapsEmbedUrl : defaultContactSettings.mapsEmbedUrl),
    instagram: normalizeSafeUrl(rawSettings.instagram != null ? rawSettings.instagram : defaultContactSettings.instagram),
    facebook: normalizeSafeUrl(rawSettings.facebook != null ? rawSettings.facebook : defaultContactSettings.facebook),
    tiktok: normalizeSafeUrl(rawSettings.tiktok != null ? rawSettings.tiktok : defaultContactSettings.tiktok),
    paymentSettings: {
      bankAccounts,
      bankName: primaryBankAccount.bankName || defaultPaymentSettings.bankName,
      accountType: primaryBankAccount.accountType || defaultPaymentSettings.accountType,
      accountNumber: primaryBankAccount.accountNumber || defaultPaymentSettings.accountNumber,
      accountHolder: primaryBankAccount.accountHolder || defaultPaymentSettings.accountHolder,
      accountId: primaryBankAccount.accountId || defaultPaymentSettings.accountId,
      bankLogoImage: primaryBankAccount.bankLogoImage || defaultPaymentSettings.bankLogoImage,
      bankQrImage: primaryBankAccount.bankQrImage || defaultPaymentSettings.bankQrImage,
      cardFeePercent: normalizeCardFeePercent(rawPaymentSettings.cardFeePercent, defaultPaymentSettings.cardFeePercent),
    },
  };
}

function resolveContactSettingsWithServerFallback(serverSettings = {}, fallbackSettings = {}) {
  const normalizedServer = normalizeContactSettings(serverSettings);
  const normalizedFallback = normalizeContactSettings(fallbackSettings);
  return {
    ...normalizedServer,
    mapsLink: serverSettings.mapsLink != null ? normalizedServer.mapsLink : normalizedFallback.mapsLink,
    mapsEmbedUrl: serverSettings.mapsEmbedUrl != null ? normalizedServer.mapsEmbedUrl : normalizedFallback.mapsEmbedUrl,
  };
}

function normalizeBrandText(value = "", fallback = "Adriego Store") {
  const normalized = sanitizeLine(value || "");
  if (!normalized) return fallback;
  return normalized;
}

function replaceLegacyStoreCopy(value, legacyValue, replacement) {
  const legacyValues = Array.isArray(legacyValue) ? legacyValue : [legacyValue];
  return !value || legacyValues.includes(value) ? replacement : value;
}

function normalizeStoreImageSource(value = "", fallback = "") {
  const raw = String(value || "").trim();
  if (/^\/(?!\/)/.test(raw) && !/[\\\s\p{Cc}]/u.test(raw)) return raw;
  return normalizeImageSource(raw) || fallback;
}

function normalizeOuterwearFinder(rawFinder = {}) {
  const source = rawFinder && typeof rawFinder === "object" ? rawFinder : {};
  const sourceOptions = Array.isArray(source.options) ? source.options : [];
  return {
    title: sanitizeLine(source.title || defaultStoreSettings.outerwearFinder.title).slice(0, 100) || defaultStoreSettings.outerwearFinder.title,
    description: sanitizeParagraph(source.description || defaultStoreSettings.outerwearFinder.description).slice(0, 240) || defaultStoreSettings.outerwearFinder.description,
    image: normalizeStoreImageSource(source.image, defaultStoreSettings.outerwearFinder.image),
    imageAlt: sanitizeLine(source.imageAlt || defaultStoreSettings.outerwearFinder.imageAlt).slice(0, 180) || defaultStoreSettings.outerwearFinder.imageAlt,
    primaryCta: sanitizeLine(source.primaryCta || defaultStoreSettings.outerwearFinder.primaryCta).slice(0, 60) || defaultStoreSettings.outerwearFinder.primaryCta,
    secondaryCta: sanitizeLine(source.secondaryCta || defaultStoreSettings.outerwearFinder.secondaryCta).slice(0, 60) || defaultStoreSettings.outerwearFinder.secondaryCta,
    options: defaultStoreSettings.outerwearFinder.options.map((fallbackOption, index) => {
      const option = sourceOptions.find((entry) => entry?.id === fallbackOption.id) || sourceOptions[index] || {};
      return {
        id: fallbackOption.id,
        label: sanitizeLine(option.label || fallbackOption.label).slice(0, 70) || fallbackOption.label,
        description: sanitizeLine(option.description || fallbackOption.description).slice(0, 120) || fallbackOption.description,
        query: sanitizeLine(option.query || fallbackOption.query).slice(0, 80) || fallbackOption.query,
      };
    }),
  };
}

function mergeStoreSettings(rawSettings = {}) {
  const incomingSlides = Array.isArray(rawSettings.heroSlides) && rawSettings.heroSlides.length
    ? rawSettings.heroSlides
    : defaultStoreSettings.heroSlides;

  const rawHeroBadge = sanitizeLine(rawSettings.heroBadgeText != null ? rawSettings.heroBadgeText : defaultStoreSettings.heroBadgeText);
  const heroBadgeText = !rawHeroBadge
    || /premium\s+listo\s+para\s+vender/i.test(rawHeroBadge)
    || rawHeroBadge === "La mejor coleccion premium, a un solo clic"
    ? defaultStoreSettings.heroBadgeText
    : rawHeroBadge;
  const brandName = normalizeBrandText(
    rawSettings.brandName != null ? rawSettings.brandName : defaultStoreSettings.brandName,
    defaultStoreSettings.brandName,
  );
  const normalizedBrandLabel = normalizeBrandText(
    rawSettings.brandLabel != null ? rawSettings.brandLabel : defaultStoreSettings.brandLabel,
    defaultStoreSettings.brandLabel,
  );
  const brandLabel = normalizedBrandLabel;

  return {
    ...defaultStoreSettings,
    ...rawSettings,
    brandLabel,
    brandName,
    heroBadgeText,
    primaryCtaText: replaceLegacyStoreCopy(
      sanitizeLine(rawSettings.primaryCtaText != null ? rawSettings.primaryCtaText : defaultStoreSettings.primaryCtaText),
      "Comprar ahora",
      defaultStoreSettings.primaryCtaText,
    ),
    offerLabel: sanitizeLine(rawSettings.offerLabel != null ? rawSettings.offerLabel : defaultStoreSettings.offerLabel) || defaultStoreSettings.offerLabel,
    offerPercentage: (() => {
      const rawValue = rawSettings.offerPercentage != null ? rawSettings.offerPercentage : defaultStoreSettings.offerPercentage;
      const parsed = Number.parseInt(String(rawValue).replace(/[^\d-]/g, ""), 10);
      if (!Number.isFinite(parsed)) return defaultStoreSettings.offerPercentage;
      return Math.max(0, Math.abs(parsed));
    })(),
    offerText: replaceLegacyStoreCopy(
      sanitizeLine(rawSettings.offerText != null ? rawSettings.offerText : defaultStoreSettings.offerText),
      ["Seleccion curada con descuento por tiempo limitado.", "Selección curada con descuento por tiempo limitado."],
      defaultStoreSettings.offerText,
    ),
    saleTitle: replaceLegacyStoreCopy(
      sanitizeLine(rawSettings.saleTitle != null ? rawSettings.saleTitle : defaultStoreSettings.saleTitle),
      [
        "Compra facil y atencion inmediata",
        "Compra fácil y atención inmediata",
        "Comprar es simple. Confirmamos contigo por WhatsApp.",
        "Tu pedido, paso a paso.",
      ],
      defaultStoreSettings.saleTitle,
    ),
    saleDescription: replaceLegacyStoreCopy(
      sanitizeParagraph(rawSettings.saleDescription != null ? rawSettings.saleDescription : defaultStoreSettings.saleDescription),
      [
        "Arma tu pedido en minutos y recibe acompanamiento por WhatsApp para confirmar talla, disponibilidad y entrega.",
        "Arma tu pedido en minutos y recibe acompañamiento por WhatsApp para confirmar talla, disponibilidad y entrega.",
        "Arma tu pedido a tu ritmo y recibe un resumen listo para enviar. La confirmación final se hace contigo, de forma personalizada.",
        "Elige tus prendas, revisa tus datos y envíanos el pedido por WhatsApp.",
        "Elige tus prendas, confirma tus datos y escríbenos por WhatsApp para completar la compra.",
      ],
      defaultStoreSettings.saleDescription,
    ),
    footerTitle: replaceLegacyStoreCopy(
      sanitizeLine(rawSettings.footerTitle != null ? rawSettings.footerTitle : defaultStoreSettings.footerTitle),
      ["Vistanos y conversemos", "Estamos para ayudarte"],
      defaultStoreSettings.footerTitle,
    ),
    footerText: replaceLegacyStoreCopy(
      sanitizeParagraph(rawSettings.footerText != null ? rawSettings.footerText : defaultStoreSettings.footerText),
      [
        "Atencion personalizada por WhatsApp, Instagram, Facebook y TikTok.",
        "Escríbenos para consultar tallas, colores y disponibilidad.",
      ],
      defaultStoreSettings.footerText,
    ),
    outerwearFinder: normalizeOuterwearFinder(rawSettings.outerwearFinder),
    maintenanceSettings: normalizeMaintenanceSettings(rawSettings.maintenanceSettings),
    seoSettings: normalizeSeoSettings(rawSettings.seoSettings),
    automationSettings: normalizeAutomationSettings(
      rawSettings.automationSettings != null
        ? rawSettings.automationSettings
        : defaultStoreSettings.automationSettings,
    ),
    shippingSettings: normalizeShippingSettings(
      rawSettings.shippingSettings != null
        ? rawSettings.shippingSettings
        : defaultStoreSettings.shippingSettings,
    ),
    heroSlides: incomingSlides.map((slide, index) => {
      const defaultSlide = defaultStoreSettings.heroSlides[index] || {
        title: "Chompas y abrigos",
        subtitle: "Mira los modelos, colores y tallas disponibles.",
        image: FALLBACK_IMAGE,
      };
      const legacyTitles = ["Nueva coleccion", "Looks que convierten", "Compra rapida"];
      const legacySubtitles = [
        "Minimalismo, elegancia y venta directa por WhatsApp.",
        "Diseno premium inspirado en marcas de moda editorial.",
        "Carrito elegante, detalles del pedido y cierre en un clic.",
      ];
      return {
        id: slide.id || defaultSlide.id || createUid(),
        title: replaceLegacyStoreCopy(sanitizeLine(slide.title), legacyTitles[index] || "", defaultSlide.title),
        subtitle: replaceLegacyStoreCopy(sanitizeParagraph(slide.subtitle), [legacySubtitles[index] || "", ...(index === 2 ? ["Guarda tus favoritos, arma tu pedido y confírmalo por WhatsApp."] : [])], defaultSlide.subtitle),
        image: normalizeStoreImageSource(slide.image || defaultSlide.image || FALLBACK_IMAGE, FALLBACK_IMAGE),
        linkedProductId: (slide.linkedProductId != null ? String(slide.linkedProductId) : ""),
        targetUrl: normalizeSafeUrl(slide.targetUrl != null ? slide.targetUrl : ""),
      };
    }),
  };
}

function getStoredProducts() {
  return [];
}

function getImagesForColor(product, color) {
  const requestedColor = color && product.imagesByColor[color]?.length ? color : null;
  const fallbackColor = requestedColor || product.colors.find((item) => product.imagesByColor[item]?.length) || Object.keys(product.imagesByColor)[0];
  return product.imagesByColor[fallbackColor] || [FALLBACK_IMAGE];
}

function getCurrentImageForProduct(product, selectedColor) {
  return getImagesForColor(product, selectedColor)[0] || FALLBACK_IMAGE;
}

function parseStockBySize(rawStockBySize, sizes = []) {
  const fallbackSizes = Array.isArray(sizes) && sizes.length ? sizes : ["Única"];

  if (rawStockBySize && typeof rawStockBySize === "object" && !Array.isArray(rawStockBySize)) {
    return Object.fromEntries(
      fallbackSizes.map((size) => [size, Math.max(0, Number(rawStockBySize[size] ?? 5) || 0)]),
    );
  }

  if (typeof rawStockBySize === "string") {
    const parsedEntries = rawStockBySize
      .split(",")
      .map((entry) => entry.trim())
      .filter(Boolean)
      .map((entry) => {
        const [size, amount] = entry.split(":").map((item) => item.trim());
        return size ? [size, Math.max(0, Number(amount) || 0)] : null;
      })
      .filter(Boolean);

    if (parsedEntries.length) {
      const lookup = Object.fromEntries(parsedEntries);
      return Object.fromEntries(
        fallbackSizes.map((size) => [size, Math.max(0, Number(lookup[size] ?? 0) || 0)]),
      );
    }
  }

  return Object.fromEntries(fallbackSizes.map((size) => [size, 5]));
}

function buildVariantList(rawVariants = [], colors = [], sizes = [], stockBySize = {}) {
  if (Array.isArray(rawVariants) && rawVariants.length) {
    return rawVariants
      .map((variant) => ({
        uid: variant.uid || createUid(),
        color: normalizeOptionLabel(variant.color || "General"),
        size: normalizeOptionLabel(variant.size || "Única"),
        stock: Math.max(0, Number(variant.stock) || 0),
      }))
      .filter((variant) => variant.color && variant.size);
  }

  const safeColors = colors.length ? colors : ["General"];
  const safeSizes = sizes.length ? sizes : ["Única"];
  return safeColors.flatMap((color) => safeSizes.map((size) => ({
    uid: createUid(),
    color,
    size,
    stock: Math.max(0, Number(stockBySize[size] ?? 0) || 0),
  })));
}

function summarizeStockBySize(variants = [], sizes = []) {
  const safeSizes = sizes.length ? sizes : [...new Set(variants.map((variant) => variant.size))];
  return Object.fromEntries(
    safeSizes.map((size) => [
      size,
      variants.filter((variant) => variant.size === size).reduce((total, variant) => total + Math.max(0, Number(variant.stock) || 0), 0),
    ]),
  );
}

function getSizesForColor(product, color) {
  return [...new Set((product?.variants || []).filter((variant) => variant.color === color).map((variant) => variant.size))];
}

function getStockForVariant(product, color, size) {
  const match = (product?.variants || []).find((variant) => variant.color === color && variant.size === size);
  return Math.max(0, Number(match?.stock ?? 0) || 0);
}

function hasProductAvailableStock(product) {
  return (product?.variants || []).some((variant) => Math.max(0, Number(variant?.stock ?? 0) || 0) > 0);
}

function getFallbackSelection(product, preferredSelection = null) {
  const preferredCatalogColor = product?.colors?.includes(product?.catalogColor) ? product.catalogColor : null;
  const safeColor = preferredCatalogColor || product?.colors?.[0] || "General";
  const safeSize = product?.sizes?.[0] || "Unica";
  if (!product) {
    return { color: safeColor, size: safeSize, availableStock: 0 };
  }

  const desiredColor = preferredSelection?.color;
  const desiredSize = preferredSelection?.size;
  if (desiredColor && desiredSize) {
    const desiredStock = getStockForVariant(product, desiredColor, desiredSize);
    if (desiredStock > 0) {
      return { color: desiredColor, size: desiredSize, availableStock: desiredStock };
    }
  }

  if (desiredColor) {
    const firstForColor = (product.variants || []).find((variant) => variant.color === desiredColor && (Number(variant.stock) || 0) > 0);
    if (firstForColor) {
      return {
        color: firstForColor.color,
        size: firstForColor.size,
        availableStock: Math.max(0, Number(firstForColor.stock) || 0),
      };
    }
  }

  const defaultColor = safeColor;
  if (defaultColor) {
    const firstForDefaultColor = (product.variants || []).find((variant) => variant.color === defaultColor && (Number(variant.stock) || 0) > 0);
    if (firstForDefaultColor) {
      return {
        color: firstForDefaultColor.color,
        size: firstForDefaultColor.size,
        availableStock: Math.max(0, Number(firstForDefaultColor.stock) || 0),
      };
    }
  }

  const firstAvailable = (product.variants || []).find((variant) => (Number(variant.stock) || 0) > 0);
  if (firstAvailable) {
    return {
      color: firstAvailable.color,
      size: firstAvailable.size,
      availableStock: Math.max(0, Number(firstAvailable.stock) || 0),
    };
  }

  return { color: safeColor, size: safeSize, availableStock: 0 };
}

function getSelectionForColor(product, preferredSelection = null) {
  const preferredCatalogColor = product?.colors?.includes(product?.catalogColor) ? product.catalogColor : null;
  const safeColor = preferredCatalogColor || product?.colors?.[0] || "General";
  const safeSize = product?.sizes?.[0] || "Unica";
  if (!product) {
    return { color: safeColor, size: safeSize, availableStock: 0 };
  }

  const availableColors = Array.isArray(product.colors) && product.colors.length
    ? product.colors
    : [...new Set((product.variants || []).map((variant) => variant.color).filter(Boolean))];
  const desiredColor = preferredSelection?.color && availableColors.includes(preferredSelection.color)
    ? preferredSelection.color
    : (preferredCatalogColor || availableColors[0] || safeColor);

  const sizesForColor = getSizesForColor(product, desiredColor);
  const desiredSize = preferredSelection?.size;
  const desiredSizeStock = desiredSize ? getStockForVariant(product, desiredColor, desiredSize) : 0;
  if (desiredSize && sizesForColor.includes(desiredSize) && desiredSizeStock > 0) {
    return {
      color: desiredColor,
      size: desiredSize,
      availableStock: desiredSizeStock,
    };
  }

  const firstAvailableSize = sizesForColor.find((size) => getStockForVariant(product, desiredColor, size) > 0);
  const fallbackSize = firstAvailableSize
    || (desiredSize && sizesForColor.includes(desiredSize) ? desiredSize : "")
    || sizesForColor[0]
    || safeSize;

  return {
    color: desiredColor,
    size: fallbackSize,
    availableStock: getStockForVariant(product, desiredColor, fallbackSize),
  };
}


function groupVariantsByColor(variants = [], imagesByColor = {}, colorSwatches = {}, imageViewsByColor = {}) {
  const colors = [...new Set([
    ...Object.keys(imagesByColor || {}),
    ...variants.map((variant) => variant.color),
  ].filter(Boolean))];

  return colors.map((color) => ({
    uid: createUid(),
    name: color,
    hex: normalizeProductColorHex(colorSwatches[color]) || getProductColorSwatch(color),
    images: imagesByColor[color]?.length ? [...imagesByColor[color]] : [""],
    imageViews: imageViewsByColor[color]?.length ? [...imageViewsByColor[color]] : [],
    sizes: (() => {
      const entries = variants.filter((variant) => variant.color === color);
      if (!entries.length) {
        return [{ uid: createUid(), size: "Única", stock: "0" }];
      }
      return entries.map((variant) => ({
        uid: createUid(),
        size: variant.size,
        stock: String(variant.stock),
      }));
    })(),
  }));
}

function createSeededRandom(seedText = "") {
  let seed = 0;
  const value = String(seedText || "seed");
  for (let index = 0; index < value.length; index += 1) {
    seed = ((seed << 5) - seed + value.charCodeAt(index)) | 0;
  }
  return () => {
    seed = (seed * 1664525 + 1013904223) | 0;
    return ((seed >>> 0) % 100000) / 100000;
  };
}

function buildConfettiPieces(seed, count = 18) {
  const rand = createSeededRandom(seed);
  const palette = ["#111111", "#f59e0b", "#10b981", "#3b82f6", "#ef4444", "#ec4899"];
  return Array.from({ length: count }, (_, index) => {
    const angle = (Math.PI * 2 * (index / count)) + (rand() - 0.5) * 0.6;
    const distance = 78 + rand() * 138;
    return {
      key: `${seed}-${index}`,
      x: Math.cos(angle) * distance,
      y: Math.sin(angle) * distance - (12 + rand() * 26),
      rotate: (rand() - 0.5) * 660,
      duration: 0.62 + rand() * 0.35,
      delay: rand() * 0.08,
      width: 5 + Math.floor(rand() * 5),
      height: 6 + Math.floor(rand() * 8),
      color: palette[Math.floor(rand() * palette.length)],
    };
  });
}





function ConfettiBurst({ id, tone = "default" }) {
  const pieces = useMemo(() => buildConfettiPieces(`${tone}-${id}`), [id, tone]);
  return (
    <div className={`confetti-burst confetti-${tone}`} aria-hidden="true">
      {pieces.map((piece) => (
        <span
          key={piece.key}
          className="confetti-piece"
          style={{
            width: piece.width,
            height: piece.height,
            background: piece.color,
            "--confetti-x": `${piece.x}px`,
            "--confetti-y": `${piece.y}px`,
            "--confetti-rotate": `${piece.rotate}deg`,
            "--confetti-duration": `${piece.duration}s`,
            "--confetti-delay": `${piece.delay}s`,
          }}
        />
      ))}
    </div>
  );
}


function normalizeOrderRecord(order = {}) {
  const subtotal = Number(order.subtotal) || 0;
  const discountAmount = Math.max(0, Number(order.discountAmount) || 0);
  const deliveryType = order.deliveryType === "delivery" ? "delivery" : "pickup";
  const paymentMethod = normalizePaymentMethod(order.paymentMethod);
  const paymentFeePercent = Math.max(0, Number(order.paymentFeePercent) || 0);
  const paymentFeeAmount = Math.max(0, Number(order.paymentFeeAmount) || 0);
  return {
    ...order,
    id: order.id || createUid(),
    code: order.code || `ORDER-${Math.floor(10000 + Math.random() * 90000)}`,
    createdAt: order.createdAt || new Date().toISOString(),
    subtotal,
    discountAmount,
    total: Math.max(0, Number(order.total ?? (subtotal - discountAmount))),
    couponCode: normalizeCode(order.couponCode || ""),
    couponDiscountType: order.couponDiscountType === "fixed" ? "fixed" : (order.couponDiscountType === "percentage" ? "percentage" : ""),
    couponDiscountValue: Math.max(0, Number(order.couponDiscountValue) || 0),
    couponEligibleSubtotal: Math.max(0, Number(order.couponEligibleSubtotal) || 0),
    couponExcludedSubtotal: Math.max(0, Number(order.couponExcludedSubtotal) || 0),
    itemCount: Number(order.itemCount) || (Array.isArray(order.items) ? order.items.reduce((total, item) => total + (Number(item.quantity) || 0), 0) : 0),
    status: normalizeOrderStatusForOrder(order.status, deliveryType),
    guideNumber: order.guideNumber || "",
    paymentProof: order.paymentProof || "",
    paymentMethod,
    paymentMethodLabel: sanitizeLine(order.paymentMethodLabel || getPaymentMethodLabel(paymentMethod)),
    paymentBaseTotal: Math.max(0, Number(order.paymentBaseTotal) || subtotal - discountAmount),
    paymentFeePercent,
    paymentFeeAmount,
    paymentBankAccountId: sanitizeLine(order.paymentBankAccountId || order?.paymentBankAccount?.id || ""),
    paymentBankAccount: order?.paymentBankAccount && typeof order.paymentBankAccount === "object"
      ? {
          id: sanitizeLine(order.paymentBankAccount.id || order.paymentBankAccountId || ""),
          bankName: sanitizeLine(order.paymentBankAccount.bankName || ""),
          accountType: sanitizeLine(order.paymentBankAccount.accountType || ""),
          accountNumber: sanitizeLine(order.paymentBankAccount.accountNumber || ""),
          accountHolder: sanitizeLine(order.paymentBankAccount.accountHolder || ""),
          accountId: sanitizeLine(order.paymentBankAccount.accountId || ""),
        }
      : null,
    customerId: order.customerId || "",
    customerName: order.customerName || "Cliente",
    customerEmail: order.customerEmail || "",
    customerPhone: order.customerPhone || "",
    deliveryType,
    deliveryLabel: order.deliveryLabel || (deliveryType === "delivery" ? "Envío a domicilio" : "Retiro en local"),
    deliveryFullName: sanitizeLine(order.deliveryFullName || ""),
    deliveryIdNumber: sanitizeLine(order.deliveryIdNumber || ""),
    deliveryCity: sanitizeLine(order.deliveryCity || ""),
    deliveryAddress: sanitizeParagraph(order.deliveryAddress || ""),
    deliveryReference: sanitizeParagraph(order.deliveryReference || ""),
    deliveryPhone: normalizeUserPhoneNumber(order.deliveryPhone || ""),
    pickupAddress: sanitizeLine(order.pickupAddress || ""),
    pickupNote: sanitizeParagraph(order.pickupNote || ""),
    pickupMapsLink: resolvePickupLocation({ mapsLink: order.pickupMapsLink }).mapsLink,
    pickupMapsEmbedUrl: resolvePickupLocation({ mapsEmbedUrl: order.pickupMapsEmbedUrl }).mapsEmbedUrl,
    stockReservation: {
      state: order?.stockReservation?.state === "released"
        ? "released"
        : "reserved",
      reservedAt: sanitizeLine(order?.stockReservation?.reservedAt || ""),
      releasedAt: sanitizeLine(order?.stockReservation?.releasedAt || ""),
      lastSyncAt: sanitizeLine(order?.stockReservation?.lastSyncAt || ""),
      lastAction: sanitizeLine(order?.stockReservation?.lastAction || ""),
      version: Math.max(0, Number(order?.stockReservation?.version) || 0),
    },
    items: Array.isArray(order.items) ? order.items.map((item) => ({ ...item })) : [],
  };
}









function createProductForm(product) {
  const normalizedOfferMode = normalizeOfferDiscountMode(product.offerDiscountMode);
  const fallbackOfferValue = product.offerDiscountValue != null
    ? product.offerDiscountValue
    : (normalizedOfferMode === "amount"
      ? (product.offerExtraAmount != null ? product.offerExtraAmount : 0)
      : (product.offerExtraDiscount != null ? product.offerExtraDiscount : 0));
  return {
    id: product.id,
    sku: product.sku || "",
    name: product.name,
    price: String(product.basePrice != null ? product.basePrice : product.price),
    oldPrice: String(product.oldPrice),
    category: product.category,
    productType: product.productType || "General",
    description: product.description,
    filterTagsText: (product.filterTags || []).join(", "),
    catalogColor: product.catalogColor || product.colors?.[0] || "",
    featured: Boolean(product.featured),
    rating: String(product.rating),
    newArrival: Boolean(product.newArrival),
    isPublic: product.isPublic !== false,
    offerEnabled: Boolean(product.offerEnabled),
    offerDiscountMode: normalizedOfferMode,
    offerDiscountValue: String(fallbackOfferValue || 0),
    offerExtraDiscount: String(product.offerExtraDiscount || 0),
    colorsData: groupVariantsByColor(product.variants || [], product.imagesByColor, product.colorSwatches, product.imageViewsByColor),
  };
}

function buildProductFromForm(form) {
  const parsedColors = form.colorsData
    .map((color) => ({
      name: sanitizeLine(color.name),
      hex: normalizeProductColorHex(color.hex) || getProductColorSwatch(color.name),
      images: color.images.map((image) => normalizeImageSource(image)).filter(Boolean),
      imageViews: alignImageViews(color.images, color.imageViews, color.images.map(normalizeImageSource).filter(Boolean), normalizeImageSource),
      sizes: (color.sizes || []).map((sizeRow) => ({
        size: sanitizeLine(sizeRow.size),
        stock: Math.max(0, Number(sizeRow.stock) || 0),
      })).filter((sizeRow) => sizeRow.size),
    }))
    .filter((color) => color.name);

  const safeName = sanitizeLine(form.name);
  if (!safeName || safeName.length < 2) {
    return { error: "Debes ingresar el nombre del producto." };
  }

  const safePrice = Number(form.price);
  if (!Number.isFinite(safePrice) || safePrice <= 0) {
    return { error: "Debes ingresar un precio válido." };
  }

  if (!parsedColors.length) {
    return { error: "Agrega al menos un color para el producto." };
  }

  if (parsedColors.length > PRODUCT_FORM_LIMITS.maxColors) {
    return { error: `Solo puedes registrar hasta ${PRODUCT_FORM_LIMITS.maxColors} colores por producto.` };
  }

  if (parsedColors.some((color) => color.images.length === 0)) {
    return { error: "Cada color necesita al menos una foto: súbela o pega una dirección que empiece con https://." };
  }

  if (parsedColors.some((color) => color.images.length > PRODUCT_FORM_LIMITS.maxImagesPerColor)) {
    return { error: `Cada color admite un máximo de ${PRODUCT_FORM_LIMITS.maxImagesPerColor} imágenes.` };
  }

  if (parsedColors.some((color) => color.sizes.length === 0)) {
    return { error: "Cada color debe tener al menos una talla." };
  }

  if (parsedColors.some((color) => color.sizes.length > PRODUCT_FORM_LIMITS.maxSizesPerColor)) {
    return { error: `Cada color admite un máximo de ${PRODUCT_FORM_LIMITS.maxSizesPerColor} tallas.` };
  }

  const colorNamesLower = parsedColors.map((color) => color.name.toLowerCase());
  if (new Set(colorNamesLower).size !== colorNamesLower.length) {
    return { error: "No repitas colores en el mismo producto." };
  }

  const duplicatedVariant = parsedColors.some((color) => {
    const lowered = color.sizes.map((entry) => entry.size.toLowerCase());
    return new Set(lowered).size !== lowered.length;
  });
  if (duplicatedVariant) {
    return { error: "No repitas la misma talla dentro del mismo color." };
  }

  const variants = parsedColors.flatMap((color) => color.sizes.map((entry) => ({
    uid: createUid(),
    color: color.name,
    size: entry.size,
    stock: entry.stock,
  })));

  const sizes = [...new Set(variants.map((variant) => variant.size))];
  const imagesByColor = Object.fromEntries(parsedColors.map((color) => [color.name, color.images]));
  const imageViewsByColor = Object.fromEntries(parsedColors.map((color) => [color.name, color.imageViews]));
  const colorSwatches = Object.fromEntries(parsedColors.map((color) => [color.name, color.hex]));
  const requestedCatalogColor = sanitizeLine(form.catalogColor).toLocaleLowerCase("es");
  const catalogColor = parsedColors.find(
    (color) => color.name.toLocaleLowerCase("es") === requestedCatalogColor,
  )?.name || parsedColors[0].name;
  const filterTags = form.filterTagsText
    .split(",")
    .map((item) => sanitizeLine(item))
    .filter(Boolean);

  if (filterTags.length > PRODUCT_FORM_LIMITS.maxFilterTags) {
    return { error: `Solo puedes guardar hasta ${PRODUCT_FORM_LIMITS.maxFilterTags} filtros por producto.` };
  }

  const parsedRating = Math.max(0, Math.min(5, Number(form.rating) || 5));
  const normalizedOfferDiscountMode = normalizeOfferDiscountMode(form.offerDiscountMode);
  const resolvedOffer = resolveOfferDiscount(Number(form.price), normalizedOfferDiscountMode, form.offerDiscountValue);

  return {
    value: {
      id: normalizeEntityId(form.id || createUid()),
      sku: sanitizeLine(form.sku || "").toUpperCase().slice(0, 60),
      name: safeName,
      basePrice: safePrice,
      price: safePrice,
      oldPrice: Math.max(Number(form.oldPrice || safePrice), safePrice),
      category: sanitizeLine(form.category) || "General",
      productType: sanitizeLine(form.productType) || "General",
      description: sanitizeParagraph(form.description),
      imagesByColor,
      imageViewsByColor,
      colorSwatches,
      colors: parsedColors.map((color) => color.name),
      catalogColor,
      sizes,
      variants,
      stockBySize: summarizeStockBySize(variants, sizes),
      filterTags,
      featured: Boolean(form.featured),
      rating: parsedRating,
      newArrival: Boolean(form.newArrival),
      isPublic: Boolean(form.isPublic),
      offerEnabled: Boolean(form.offerEnabled),
      offerDiscountMode: resolvedOffer.mode,
      offerDiscountValue: resolvedOffer.value,
      offerExtraDiscount: resolvedOffer.percent,
      offerExtraAmount: resolvedOffer.amount,
    },
  };
}






















export default function App() {
  const [products, setProducts] = useState(() => getStoredProducts());
  const [selections, setSelections] = useState({});
  const [cart, setCart] = useState(() => normalizeStoredCart(readStorage(STORAGE_KEYS.cart, [])));
  const [favorites, setFavorites] = useState(() => normalizeStoredFavorites(readStorage(STORAGE_KEYS.favorites, [])));
  const [recentlyViewedProductIds, setRecentlyViewedProductIds] = useState(() => (
    normalizeRecentlyViewedProductIds(readStorage(STORAGE_KEYS.recentlyViewedProducts, []))
  ));
  const recentlyViewedProductIdsRef = useRef(recentlyViewedProductIds);
  const [orderHistory, setOrderHistory] = useState([]);
  const [physicalStockEvents, setPhysicalStockEvents] = useState([]);
  const [coupons, setCoupons] = useState([]);
  const [currentUser, setCurrentUser] = useState(null);
  const [adminSession, setAdminSession] = useState(null);
  const [adminSessionReady, setAdminSessionReady] = useState(false);
  const [productTypeRecords, setProductTypeRecords] = useState(() => buildManagedEntities(
    null,
    PRODUCT_TYPE_OPTIONS,
    [],
    "product-type",
  ));
  const [filterTagRecords, setFilterTagRecords] = useState(() => buildManagedEntities(
    null,
    [],
    [],
    "filter-tag",
  ));
  const [initialCatalogRouteState] = useState(readCatalogRouteState);
  const [search, setSearch] = useState(initialCatalogRouteState.search);
  const [category, setCategory] = useState(initialCatalogRouteState.category);
  const [productTypeFilter, setProductTypeFilter] = useState(initialCatalogRouteState.productType);
  const [sizeFilter, setSizeFilter] = useState(initialCatalogRouteState.size);
  const [sortBy, setSortBy] = useState(initialCatalogRouteState.sortBy);
  const [catalogPage, setCatalogPage] = useState(initialCatalogRouteState.page);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [editingCartItemKey, setEditingCartItemKey] = useState(null);
  const [cartStockSnapshot, setCartStockSnapshot] = useState(null);
  const cartStockSnapshotRef = useRef(null);
  const reservationEditQueueRef = useRef(Promise.resolve());
  const getCartStockProduct = (product) => projectCartStock(product, cartStockSnapshotRef.current);
  const [heroIndex, setHeroIndex] = useState(0);
  const [maintenanceSaveBusy, setMaintenanceSaveBusy] = useState(false);
  const [heroHasFocus, setHeroHasFocus] = useState(false);
  const reduceMotion = usePrefersReducedMotion();
  const [showAdminPanel, setShowAdminPanel] = useState(false);
  const [destructiveConfirmation, setDestructiveConfirmation] = useState(null);
  const [catalogConflict, setCatalogConflict] = useState(null);
  const [catalogConflictBusy, setCatalogConflictBusy] = useState(false);
  const [realtimeSyncStatus, setRealtimeSyncStatus] = useState({ state: "checking", updatedAt: "", message: "" });
  const [realtimeSyncRetryKey, setRealtimeSyncRetryKey] = useState(0);
  const [catalogImageUploadStateByColor, setCatalogImageUploadStateByColor] = useState({});
  const catalogImageUploadControllersRef = useRef(new Map());
  const [showMobileNav, setShowMobileNav] = useState(false);
  const [adminTab, setAdminTab] = useState("resumen");
  const [showCartSummary, setShowCartSummary] = useState(false);
  const [showFavoritesPanel, setShowFavoritesPanel] = useState(false);
  const [showOrdersModal, setShowOrdersModal] = useState(false);
  const [showProfileQuickMenu, setShowProfileQuickMenu] = useState(false);
  const [profileQuickMenuPosition, setProfileQuickMenuPosition] = useState({ top: 86, left: 16 });
  const [showUserAuth, setShowUserAuth] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [profileModalSection, setProfileModalSection] = useState("datos");
  const [authMode, setAuthMode] = useState("login");
  const [authError, setAuthError] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [authPasswordVisible, setAuthPasswordVisible] = useState(false);
  const [authResetEmailLocked, setAuthResetEmailLocked] = useState(false);
  const [orderSuccessModal, setOrderSuccessModal] = useState(() => (
    normalizePendingWhatsAppConfirmation(
      readStorage(STORAGE_KEYS.pendingWhatsAppConfirmation, null),
    ) || createEmptyPendingWhatsAppConfirmation()
  ));
  const [postAuthDestination, setPostAuthDestination] = useState(null);
  const [authForm, setAuthForm] = useState(() => ({ ...AUTH_FORM_DEFAULTS }));
  const [profileDraft, setProfileDraft] = useState({ name: "", lastName: "", idNumber: "", phone: "", email: "", shippingAddress: "", addressBook: [] });
  const [profileFeedback, setProfileFeedback] = useState(null);
  const [addressBookDraft, setAddressBookDraft] = useState({
    label: "",
    fullName: "",
    idNumber: "",
    address: "",
    city: "",
    reference: "",
    phone: "",
    isDefault: false,
  });
  const [addressBookEditingId, setAddressBookEditingId] = useState("");
  const [passwordDraft, setPasswordDraft] = useState({ currentPassword: "", newPassword: "", confirmPassword: "" });
  const [passwordFeedback, setPasswordFeedback] = useState(null);
  const [couponInputCode, setCouponInputCode] = useState("");
  const [activeCouponCode, setActiveCouponCode] = useState("");
  const [acceptedCouponCode, setAcceptedCouponCode] = useState("");
  const [couponDraft, setCouponDraft] = useState(() => createEmptyCouponDraft());
  const [couponEditorMessage, setCouponEditorMessage] = useState("");
  const [couponEditorError, setCouponEditorError] = useState("");
  const [couponSaveBusy, setCouponSaveBusy] = useState(false);
  const couponSaveBusyRef = useRef(false);
  const inventoryAdjustmentBusyRef = useRef(false);
  const [orderSearch, setOrderSearch] = useState("");
  const [orderStatusFilter, setOrderStatusFilter] = useState("all");
  const [orderDeliveryFilter, setOrderDeliveryFilter] = useState("all");
  const [orderDateFilter, setOrderDateFilter] = useState("all");
  const [orderCustomerFilter, setOrderCustomerFilter] = useState("");
  const [orderPatchStateById, setOrderPatchStateById] = useState({});
  const [deletingOrderIds, setDeletingOrderIds] = useState([]);
  const [liveOrdersEnabled, setLiveOrdersEnabled] = useState(true);
  const [liveOrdersRefreshing, setLiveOrdersRefreshing] = useState(false);
  const [liveOrdersUpdatedAt, setLiveOrdersUpdatedAt] = useState("");
  const [userOrderSearch, setUserOrderSearch] = useState("");
  const [productForm, setProductForm] = useState(() => createEmptyProductForm());
  const [productFormBaseline, setProductFormBaseline] = useState(() => getProductFormSignature(createEmptyProductForm()));
  const [productDraftRecovery, setProductDraftRecovery] = useState(() => readStoredProductDraft());
  const [productDraftSavedAt, setProductDraftSavedAt] = useState("");
  const [productDraftSaveError, setProductDraftSaveError] = useState("");
  const [previewColor, setPreviewColor] = useState("Negro");
  const [previewImageIndex, setPreviewImageIndex] = useState(0);
  const [customProductTypeInput, setCustomProductTypeInput] = useState("");
  const [customFilterTagInput, setCustomFilterTagInput] = useState("");
  const [editorMessage, setEditorMessage] = useState("");
  const [editorError, setEditorError] = useState("");
  const [productSaveBusy, setProductSaveBusy] = useState(false);
  const productSaveBusyRef = useRef(false);
  const [offerSaveBusy, setOfferSaveBusy] = useState(false);
  const [storeSaveBusy, setStoreSaveBusy] = useState(false);
  const storeSaveBusyRef = useRef(false);
  const [contactSaveBusy, setContactSaveBusy] = useState(false);
  const [bankQrUploadBusy, setBankQrUploadBusy] = useState(false);
  const [contactSyncFeedback, setContactSyncFeedback] = useState(null);
  const [securityMetrics, setSecurityMetrics] = useState(null);
  const [securityMetricsBusy, setSecurityMetricsBusy] = useState(false);
  const [securityMetricsResetBusy, setSecurityMetricsResetBusy] = useState(false);
  const [securityMetricsError, setSecurityMetricsError] = useState("");
  const [securityMetricsUpdatedAt, setSecurityMetricsUpdatedAt] = useState("");
  const [contactSettings, setContactSettings] = useState(() => normalizeContactSettings(defaultContactSettings));
  const [contactDraft, setContactDraft] = useState(() => normalizeContactSettings(defaultContactSettings));
  const [storeSettings, setStoreSettings] = useState(() => mergeStoreSettings({ ...defaultStoreSettings, ...readMaintenanceBootstrap() }));
  const [storeDraft, setStoreDraft] = useState(() => mergeStoreSettings(defaultStoreSettings));
  const [adminCatalogQuery, setAdminCatalogQuery] = useState("");
  const [adminUsers, setAdminUsers] = useState([]);
  const [adminUsersBusy, setAdminUsersBusy] = useState(false);
  const [adminUsersError, setAdminUsersError] = useState("");
  const [adminUsersSearch, setAdminUsersSearch] = useState("");
  const [adminUsersUpdatedAt, setAdminUsersUpdatedAt] = useState("");
  const [toast, setToast] = useState(null);
  const dismissToast = useCallback(() => setToast(null), []);
  const [guestOrderId, setGuestOrderId] = useState("");
  const [userSessionReady, setUserSessionReady] = useState(false);
  // "loading" | "ready" | "unanswered": an empty list is only true when "ready".
  const [ordersLoadState, setOrdersLoadState] = useState("loading");
  const [orderLiveAlert, setOrderLiveAlert] = useState(null);
  const [catalogReady, setCatalogReady] = useState(false);
  // "Ready" ends the loading state even after a failure; "loaded" means the
  // store's real garments and settings arrived. Stock is only known with both.
  const [catalogLoaded, setCatalogLoaded] = useState(false);
  const [catalogError, setCatalogError] = useState("");
  const [catalogRetryBusy, setCatalogRetryBusy] = useState(false);
  const [storageBackend, setStorageBackend] = useState("");
  const [couponState, setCouponState] = useState(null);
  const [couponBusy, setCouponBusy] = useState(false);
  const [couponApplyNonce, setCouponApplyNonce] = useState(0);
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const checkoutBusyRef = useRef(false);
  const [confettiBursts, setConfettiBursts] = useState([]);
  const [flyToCartFx, setFlyToCartFx] = useState(null);
  const [activeMobileSection, setActiveMobileSection] = useState("inicio");
  const [pathname, setPathname] = useState(() => {
    if (typeof window === "undefined") return "/";
    return window.location.pathname || "/";
  });
  const productFormSignature = useMemo(() => getProductFormSignature(productForm), [productForm]);
  const hasUnsavedProductChanges = productFormSignature !== productFormBaseline;
  const hasUnsavedAdminSettings = useMemo(
    () => JSON.stringify(storeDraft) !== JSON.stringify(storeSettings)
      || JSON.stringify(contactDraft) !== JSON.stringify(contactSettings),
    [storeDraft, storeSettings, contactDraft, contactSettings],
  );
  const catalogSearchInputRef = useRef(null);
  const searchFocusTimersRef = useRef([]);
  const productsRef = useRef(products);
  const couponsRef = useRef(coupons);
  const cartRef = useRef(cart);
  const favoritesRef = useRef(favorites);
  const pendingGuestStateMergeRef = useRef(null);
  const contactSettingsRef = useRef(contactSettings);
  const storeSettingsRef = useRef(storeSettings);
  const contactDraftBaselineRef = useRef(contactSettings);
  const storeDraftBaselineRef = useRef(storeSettings);
  const productTypeRecordsRef = useRef(productTypeRecords);
  const filterTagRecordsRef = useRef(filterTagRecords);
  const catalogSyncQueueRef = useRef(Promise.resolve());
  const catalogSyncErrorShownRef = useRef(false);
  const orderPatchTimersRef = useRef(new Map());
  const orderDeletionLocksRef = useRef(new Set());
  const orderDeleteConfirmationRef = useRef(false);
  const stockNoticeRef = useRef({ key: "", shownAt: 0 });
  const confettiTimersRef = useRef(new Map());
  const pendingCouponCelebrationRef = useRef("");
  const flyToCartTimerRef = useRef(null);
  const desktopCartAnchorRef = useRef(null);
  const mobileCartAnchorRef = useRef(null);
  const realtimeSyncVersionsRef = useRef({
    global: 0,
    catalog: 0,
    orders: 0,
    users: 0,
    userState: 0,
    currentUserStateVersion: 0,
  });
  const hasAppliedCatalogSnapshotRef = useRef(false);
  // Whether the catalog on screen includes hidden garments and coupons. Without
  // them nothing may be saved: the server would take them as deleted.
  const hasCompleteCatalogRef = useRef(false);
  const storageBackendWarningShownRef = useRef(false);
  const adminTouchWarningShownRef = useRef(false);
  const resetLinkHandledRef = useRef(false);
  const previousCatalogFiltersRef = useRef(JSON.stringify([initialCatalogRouteState.search, initialCatalogRouteState.category, initialCatalogRouteState.productType, initialCatalogRouteState.size, initialCatalogRouteState.sortBy]));
  const lastCatalogSearchSignatureRef = useRef("");
  const destructiveConfirmationResolverRef = useRef(null);

  const discardProductDraft = useCallback(() => {
    removeStoredProductDraft();
    setProductDraftRecovery(null);
    setProductDraftSavedAt("");
    setProductDraftSaveError("");
  }, []);

  const restoreProductDraft = useCallback(() => {
    if (!productDraftRecovery?.form) return;
    const restoredForm = {
      ...productDraftRecovery.form,
      colorsData: (productDraftRecovery.form.colorsData || []).map((color) => ({
        ...color,
        hex: getProductColorSwatch(color.name, color.hex),
      })),
    };
    setProductForm(restoredForm);
    setProductFormBaseline(
      productDraftRecovery.baselineSignature || getProductFormSignature(createEmptyProductForm()),
    );
    setPreviewColor(restoredForm.catalogColor || restoredForm.colorsData?.[0]?.name || "");
    setPreviewImageIndex(0);
    setProductDraftSavedAt(productDraftRecovery.savedAt || "");
    setProductDraftSaveError("");
    setProductDraftRecovery(null);
    setEditorMessage("Borrador recuperado. Revísalo y guarda cuando esté listo.");
    setEditorError("");
  }, [productDraftRecovery]);

  const persistProductDraftNow = useCallback(() => {
    if (typeof window === "undefined") return false;
    try {
      const savedAt = new Date().toISOString();
      const payload = createProductDraftPayload(productForm, productFormBaseline, savedAt);
      const serialized = JSON.stringify(payload);
      if (serialized.length > PRODUCT_DRAFT_MAX_CHARS) {
        setProductDraftSaveError("El borrador contiene demasiadas imágenes para guardarse automáticamente.");
        return false;
      }
      window.localStorage.setItem(STORAGE_KEYS.adminProductDraft, serialized);
      setProductDraftSavedAt(savedAt);
      setProductDraftSaveError("");
      return true;
    } catch {
      setProductDraftSaveError("No se pudo guardar el borrador en este navegador.");
      return false;
    }
  }, [productForm, productFormBaseline]);

  const discardCurrentProductChanges = useCallback(() => {
    const normalizedProductId = normalizeEntityId(productForm.id);
    const savedProduct = normalizedProductId
      ? products.find((product) => normalizeEntityId(product.id) === normalizedProductId)
      : null;
    const cleanForm = savedProduct ? createProductForm(savedProduct) : createEmptyProductForm();
    setProductForm(cleanForm);
    setProductFormBaseline(getProductFormSignature(cleanForm));
    setPreviewColor(cleanForm.catalogColor || cleanForm.colorsData?.[0]?.name || "");
    setPreviewImageIndex(0);
    setCustomProductTypeInput("");
    setCustomFilterTagInput("");
    setEditorMessage("");
    setEditorError("");
    discardProductDraft();
  }, [discardProductDraft, productForm.id, products]);

  const closeAdminPanel = useCallback(() => {
    setShowAdminPanel(false);
    if (typeof window !== "undefined") {
      if (isAdminRoute(window.location.pathname)) {
        window.history.pushState({ adriegoNavigation: true }, document.title, "/");
      }
      setPathname("/");
    }
  }, []);

  const requestDestructiveConfirmation = useCallback((request) => new Promise((resolve) => {
    destructiveConfirmationResolverRef.current = resolve;
    setDestructiveConfirmation(request);
  }), []);

  const settleDestructiveConfirmation = useCallback((confirmed) => {
    const resolve = destructiveConfirmationResolverRef.current;
    destructiveConfirmationResolverRef.current = null;
    setDestructiveConfirmation(null);
    resolve?.(confirmed);
  }, []);

  const requestProductExitDecision = useCallback(async ({ title, description }) => {
    const decision = await requestDestructiveConfirmation({
      title,
      description,
      cancelLabel: "Quedarme",
      secondaryLabel: "Salir sin guardar",
      secondaryValue: "discard",
      confirmLabel: "Guardar borrador y salir",
      confirmTone: "primary",
    });
    if (!decision) return "stay";
    if (decision === "discard") {
      discardCurrentProductChanges();
      return "discard";
    }
    return persistProductDraftNow() ? "save" : "stay";
  }, [discardCurrentProductChanges, persistProductDraftNow, requestDestructiveConfirmation]);

  const requestCloseAdminPanel = useCallback(async () => {
    if (adminTab === "producto" && hasUnsavedProductChanges) {
      const decision = await requestProductExitDecision({
        title: "¿Salir del editor?",
        description: "Tienes cambios sin publicar. Puedes guardar el borrador para continuar después o salir descartándolos.",
      });
      if (decision === "stay") return;
    }
    if (hasUnsavedAdminSettings && !window.confirm("Tienes ajustes sin guardar. ¿Salir igualmente?")) return;
    closeAdminPanel();
  }, [adminTab, closeAdminPanel, hasUnsavedAdminSettings, hasUnsavedProductChanges, requestProductExitDecision]);

  const requestAdminTabChange = useCallback(async (requestedTab) => {
    const nextTab = requestedTab;
    if (adminTab === "producto" && nextTab !== "producto" && hasUnsavedProductChanges) {
      const decision = await requestProductExitDecision({
        title: "¿Cambiar de sección?",
        description: "Tienes cambios sin publicar. Puedes guardar el borrador para retomarlo después o descartarlos antes de cambiar de sección.",
      });
      if (decision === "stay") return;
    }
    setEditorMessage("");
    setEditorError("");
    setAdminTab(nextTab);
    if (typeof window !== "undefined") {
      const nextRoute = ADMIN_TAB_TO_ROUTE[nextTab] || "/admin/hoy";
      if (window.location.pathname !== nextRoute) {
        window.history.replaceState({ [ADMIN_WORKSPACE_HISTORY_KEY]: true }, document.title, nextRoute);
        setPathname(nextRoute);
      }
    }
  }, [adminTab, hasUnsavedProductChanges, requestProductExitDecision]);

  const normalizedPathname = pathname.replace(/\/+$/, "") || "/";
  const adminRouteActive = isAdminRoute(normalizedPathname);
  const legalRouteTab = LEGAL_ROUTE_TO_TAB[normalizedPathname] || "";
  const rememberCatalogReturnPoint = useCallback(() => {
    if (typeof window === "undefined" || (window.location.pathname !== "/" && !LEGAL_ROUTE_TO_TAB[window.location.pathname])) return;
    window.history.replaceState({
      ...(window.history.state || {}),
      [CATALOG_SCROLL_HISTORY_KEY]: Math.max(0, window.scrollY || 0),
    }, document.title, window.location.href);
  }, []);
  const openLegalDocument = useCallback((requestedTab = "terms") => {
    const tab = LEGAL_TAB_TO_ROUTE[requestedTab] ? requestedTab : "terms";
    const nextRoute = LEGAL_TAB_TO_ROUTE[tab];
    if (typeof window === "undefined" || window.location.pathname === nextRoute) return;
    rememberCatalogReturnPoint();
    const state = { ...(window.history.state || {}), [LEGAL_PAGE_HISTORY_KEY]: true, [CATALOG_SCROLL_HISTORY_KEY]: 0 };
    // Moving between policies keeps one entry, so a single Back returns to the store.
    if (LEGAL_ROUTE_TO_TAB[window.location.pathname]) window.history.replaceState(state, document.title, nextRoute);
    else window.history.pushState(state, document.title, nextRoute);
    setPathname(nextRoute);
  }, [rememberCatalogReturnPoint]);
  const closeLegalDocument = useCallback(() => {
    if (typeof window === "undefined" || !LEGAL_ROUTE_TO_TAB[window.location.pathname]) return;
    if (window.history.state?.[LEGAL_PAGE_HISTORY_KEY]) {
      leaveHistoryEntries();
      return;
    }
    window.history.replaceState({}, document.title, "/");
    setPathname("/");
  }, []);
  const openOrdersPage = useCallback(() => {
    setShowProfileQuickMenu(false);
    setShowMobileNav(false);
    setShowOrdersModal(true);
    if (typeof window !== "undefined" && window.location.pathname !== "/pedidos") {
      rememberCatalogReturnPoint();
      window.history.pushState({ ...(window.history.state || {}), [ORDERS_PAGE_HISTORY_KEY]: true }, document.title, "/pedidos");
      setPathname("/pedidos");
    }
  }, [rememberCatalogReturnPoint]);
  const closeOrdersPage = useCallback(() => {
    setShowOrdersModal(false);
    if (typeof window === "undefined" || window.location.pathname !== "/pedidos") return;
    if (window.history.state?.[ORDERS_PAGE_HISTORY_KEY]) {
      leaveHistoryEntries();
      return;
    }
    window.history.replaceState({}, document.title, "/");
    setPathname("/");
  }, []);
  const openCartPage = useCallback(() => {
    setShowMobileNav(false);
    setShowFavoritesPanel(false);
    setShowCartSummary(true);
    if (typeof window !== "undefined" && window.location.pathname !== "/carrito") {
      rememberCatalogReturnPoint();
      window.history.pushState({ adriegoNavigation: true, [CART_PAGE_HISTORY_KEY]: true, adriegoCheckoutDepth: 0 }, document.title, "/carrito");
      setPathname("/carrito");
    }
  }, [rememberCatalogReturnPoint]);
  const closeCartPage = useCallback(({ force = false } = {}) => {
    if (checkoutBusyRef.current && !force) return;
    setShowCartSummary(false);
    if (typeof window === "undefined" || window.location.pathname !== "/carrito") return;
    if (window.history.state?.[CART_PAGE_HISTORY_KEY]) {
      leaveHistoryEntries(readCheckoutHistoryDepth(window.history.state) + 1);
      return;
    }
    window.history.replaceState({}, document.title, "/");
    setPathname("/");
  }, []);
  const openFavoritesPage = useCallback(() => {
    setShowMobileNav(false);
    setShowCartSummary(false);
    setShowFavoritesPanel(true);
    if (typeof window !== "undefined" && window.location.pathname !== "/favoritos") {
      rememberCatalogReturnPoint();
      window.history.pushState({ ...(window.history.state || {}), [FAVORITES_PAGE_HISTORY_KEY]: true }, document.title, "/favoritos");
      setPathname("/favoritos");
    }
  }, [rememberCatalogReturnPoint]);
  const closeFavoritesPage = useCallback(() => {
    setShowFavoritesPanel(false);
    if (typeof window === "undefined" || window.location.pathname !== "/favoritos") return;
    if (window.history.state?.[FAVORITES_PAGE_HISTORY_KEY]) {
      leaveHistoryEntries();
      return;
    }
    window.history.replaceState({}, document.title, "/");
    setPathname("/");
  }, []);
  const productRouteMatch = normalizedPathname.match(/^\/producto\/([^/]+)$/);
  const productRouteSlug = productRouteMatch ? decodeRouteSegment(productRouteMatch[1]) : "";
  const isResetRoute = normalizedPathname === "/cuenta/restablecer";
  const routedProduct = productRouteSlug
    ? products.find((entry) => (
      entry?.isPublic !== false
      && slugify(entry?.slug || entry?.name || entry?.id || "") === productRouteSlug
    ))
    : null;

  const openCatalogSearch = useCallback(() => {
    if (typeof document === "undefined") return;
    if (selectedProduct) {
      setSelectedProduct(null);
    }
    // Any store page left behind here would reopen itself on Back or reload.
    if (typeof window !== "undefined" && window.location.pathname !== "/" && !isAdminRoute(window.location.pathname)) {
      window.history.replaceState({}, document.title, "/");
      setPathname("/");
    }
    setShowCartSummary(false);
    setShowFavoritesPanel(false);
    setShowMobileNav(false);
    setShowOrdersModal(false);
    setShowUserAuth(false);
    setActiveMobileSection("catalogo");
    const focusSearchField = () => {
      catalogSearchInputRef.current?.focus();
      catalogSearchInputRef.current?.select?.();
    };
    focusSearchField();
    document.getElementById("coleccion")?.scrollIntoView({ behavior: "smooth", block: "start" });
    searchFocusTimersRef.current.forEach(clearTimeout);
    searchFocusTimersRef.current = [
      window.setTimeout(focusSearchField, 240),
      window.setTimeout(focusSearchField, 420),
    ];
  }, [selectedProduct]);

  const shownPathRef = useRef(normalizedPathname);
  useEffect(() => {
    shownPathRef.current = normalizedPathname;
  }, [normalizedPathname]);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    // A direct link gets an in-site parent once. Do not trap Back on the home page.
    const initialPath = window.location.pathname;
    if (!window.history.state?.adriegoNavigation && !window.history.state?.[ADMIN_WORKSPACE_HISTORY_KEY] && (/^\/(carrito|favoritos|pedidos|producto\/|legal\/|admin(?:\/|$))/.test(initialPath))) {
      const originalUrl = `${initialPath}${window.location.search}${window.location.hash}`;
      window.history.replaceState({ adriegoNavigation: true }, document.title, "/");
      window.history.pushState({
        adriegoNavigation: true,
        ...(initialPath === "/carrito" ? { [CART_PAGE_HISTORY_KEY]: true } : {}),
        ...(LEGAL_ROUTE_TO_TAB[initialPath] ? { [LEGAL_PAGE_HISTORY_KEY]: true } : {}),
        ...(initialPath.startsWith("/producto/") ? { [PRODUCT_PAGE_HISTORY_KEY]: true, [PRODUCT_DEPTH_HISTORY_KEY]: 1 } : {}),
      }, document.title, originalUrl);
    }
    const handlePopState = (event) => {
      const nextPathname = window.location.pathname || "/";
      setPathname(nextPathname);
      if (nextPathname !== "/") return;
      const nextCatalogState = readCatalogRouteState();
      previousCatalogFiltersRef.current = JSON.stringify([nextCatalogState.search, nextCatalogState.category, nextCatalogState.productType, nextCatalogState.size, nextCatalogState.sortBy]);
      setSearch(nextCatalogState.search);
      setCategory(nextCatalogState.category);
      setProductTypeFilter(nextCatalogState.productType);
      setSizeFilter(nextCatalogState.size);
      setSortBy(nextCatalogState.sortBy);
      setCatalogPage(nextCatalogState.page);
      // Login and similar windows open over the catalog without leaving it, so
      // closing them must not move the page. Restore only when coming back.
      if (shownPathRef.current === "/" || event.state?.[CATALOG_SCROLL_HISTORY_KEY] === undefined) return;
      const savedScrollY = Math.max(0, Number(event.state?.[CATALOG_SCROLL_HISTORY_KEY]) || 0);
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => window.scrollTo({ top: savedScrollY, behavior: "auto" }));
      });
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  useEffect(() => {
    if (!showAdminPanel || adminRouteActive) return;
    setShowAdminPanel(false);
  }, [adminRouteActive, showAdminPanel]);

  useEffect(() => {
    if (normalizedPathname === "/pedidos" || !showOrdersModal) return;
    setShowOrdersModal(false);
  }, [normalizedPathname, showOrdersModal]);

  useLayoutEffect(() => {
    // A policy opens at the top; coming back from the cart or the orders keeps the reading point.
    if (legalRouteTab) window.scrollTo({ top: Number(window.history.state?.[CATALOG_SCROLL_HISTORY_KEY]) || 0, behavior: "instant" });
  }, [legalRouteTab]);

  useEffect(() => {
    if (typeof window === "undefined" || !showAdminPanel) return undefined;
    const currentAdminPath = normalizedPathname;
    const guardAdminHistory = async () => {
      const requestedPath = window.location.pathname || "/";
      if (requestedPath === currentAdminPath || isAdminRoute(requestedPath)) return;
      const leavingProductEditor = adminTab === "producto" && hasUnsavedProductChanges;
      if (!leavingProductEditor && !hasUnsavedAdminSettings) return;
      window.history.pushState({ [ADMIN_WORKSPACE_HISTORY_KEY]: true }, document.title, currentAdminPath);
      setPathname(currentAdminPath);
      if (leavingProductEditor) {
        const decision = await requestProductExitDecision({
          title: "¿Salir del editor?",
          description: "Tienes cambios sin publicar. Puedes guardar el borrador para continuar después o salir descartándolos.",
        });
        if (decision === "stay") return;
      }
      if (hasUnsavedAdminSettings && !window.confirm("Tienes ajustes sin guardar. ¿Salir igualmente?")) return;
      window.history.replaceState({}, document.title, requestedPath);
      setPathname(requestedPath);
      if (!isAdminRoute(requestedPath)) setShowAdminPanel(false);
    };
    window.addEventListener("popstate", guardAdminHistory);
    return () => window.removeEventListener("popstate", guardAdminHistory);
  }, [adminTab, hasUnsavedAdminSettings, hasUnsavedProductChanges, normalizedPathname, requestProductExitDecision, showAdminPanel]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const isMissingRoute = !KNOWN_DIRECT_ROUTES.has(normalizedPathname)
      && !adminRouteActive
      && (!productRouteSlug || (catalogLoaded && !routedProduct));
    const robots = isResetRoute || adminRouteActive || PRIVATE_UTILITY_ROUTES.has(normalizedPathname) || isMissingRoute
      ? "noindex, nofollow"
      : "index, follow";
    let robotsMeta = document.querySelector('meta[name="robots"]');
    if (!robotsMeta) {
      robotsMeta = document.createElement("meta");
      robotsMeta.setAttribute("name", "robots");
      document.head.appendChild(robotsMeta);
    }
    robotsMeta.setAttribute("content", robots);
    const origin = getPublicSiteOrigin(import.meta.env.VITE_PUBLIC_SITE_URL);
    const site = getStoreSeo(storeSettings, origin);
    const productSeo = routedProduct ? getProductSeo(routedProduct, origin, site.brandName) : null;
    const productName = sanitizeLine(routedProduct?.name || "Producto");
    const productDescription = sanitizeParagraph(
      productSeo?.description || `Consulta los colores, tallas y disponibilidad de ${productName} en Adriego Store. Compra desde la web.`,
    ).slice(0, 160);
    const productImage = normalizeSafeUrl(
      productSeo?.images[0] || FALLBACK_IMAGE,
    ) || FALLBACK_IMAGE;
    const utilityRouteTitle = normalizedPathname === "/carrito"
      ? "Tu carrito | Adriego Store"
      : normalizedPathname === "/favoritos"
        ? "Tus favoritos | Adriego Store"
        : normalizedPathname === "/pedidos"
          ? "Tus pedidos | Adriego Store"
          : "";
    const legalMeta = legalRouteTab ? LEGAL_ROUTE_META[legalRouteTab] : null;
    const title = adminRouteActive
      ? "Administración | Adriego Store"
      : isResetRoute
      ? "Restablecer contraseña | Adriego Store"
      : (isMissingRoute
        ? "Página no encontrada | Adriego Store"
        : (routedProduct ? `${productName} | ${site.brandName}` : (legalMeta ? `${legalMeta.title} | ${site.brandName}` : (utilityRouteTitle || site.title))));
    const description = adminRouteActive
      ? "Espacio privado de administración de Adriego Store."
      : routedProduct ? productDescription : legalMeta?.description || site.description;
    document.title = title;
    upsertRouteMeta('meta[name="description"]', ["name", "description"], description);
    upsertRouteMeta('meta[property="og:title"]', ["property", "og:title"], title);
    upsertRouteMeta('meta[property="og:site_name"]', ["property", "og:site_name"], site.brandName);
    upsertRouteMeta('meta[property="og:description"]', ["property", "og:description"], description);
    upsertRouteMeta('meta[property="og:type"]', ["property", "og:type"], routedProduct ? "product" : "website");
    upsertRouteMeta('meta[property="og:url"]', ["property", "og:url"], `${origin}${normalizedPathname}`);
    upsertRouteMeta('meta[property="og:image"]', ["property", "og:image"], routedProduct ? productImage : site.imageUrl);
    upsertRouteMeta('meta[name="twitter:card"]', ["name", "twitter:card"], "summary_large_image");
    upsertRouteMeta('meta[name="twitter:title"]', ["name", "twitter:title"], title);
    upsertRouteMeta('meta[name="twitter:description"]', ["name", "twitter:description"], description);
    upsertRouteMeta('meta[name="twitter:image"]', ["name", "twitter:image"], routedProduct ? productImage : site.imageUrl);
    for (const rel of ["icon", "apple-touch-icon"]) {
      const icons = document.querySelectorAll(`link[rel="${rel}"]`);
      const icon = icons[0] || document.createElement("link");
      for (let index = 1; index < icons.length; index += 1) icons[index].remove();
      icon.rel = rel;
      icon.removeAttribute("type");
      icon.href = site.faviconUrl;
      if (!icons.length) document.head.appendChild(icon);
    }
    const existingSiteSchema = document.getElementById("site-jsonld");
    if (normalizedPathname === "/" && !adminRouteActive) {
      const siteSchema = existingSiteSchema || document.createElement("script");
      siteSchema.id = "site-jsonld";
      siteSchema.type = "application/ld+json";
      siteSchema.textContent = JSON.stringify(site.schema).replace(/</g, "\\u003c");
      if (!existingSiteSchema) document.head.appendChild(siteSchema);
    } else existingSiteSchema?.remove();

    let canonical = document.querySelector('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement("link");
      canonical.setAttribute("rel", "canonical");
      document.head.appendChild(canonical);
    }
    canonical.setAttribute("href", `${origin}${normalizedPathname}`);

    const existingSchema = document.getElementById("route-product-jsonld");
    if (!routedProduct || isMissingRoute) {
      existingSchema?.remove();
      return;
    }
    const schema = existingSchema || document.createElement("script");
    schema.id = "route-product-jsonld";
    schema.type = "application/ld+json";
    schema.textContent = JSON.stringify(productSeo.schema).replace(/</g, "\\u003c");
    if (!existingSchema) document.head.appendChild(schema);
  }, [adminRouteActive, catalogLoaded, isResetRoute, legalRouteTab, normalizedPathname, productRouteSlug, routedProduct, storeSettings]);
  const knownAdminOrderIdsRef = useRef(new Set());
  const adminOrdersHydratedRef = useRef(false);
  const checkoutAttemptRef = useRef({ signature: "", idempotencyKey: "" });
  const [pendingOrderCheck, setPendingOrderCheck] = useState(0);
  const deferredSearch = useDeferredValue(search);
  const deferredOrderSearch = useDeferredValue(orderSearch);
  const deferredOrderCustomerFilter = useDeferredValue(orderCustomerFilter);
  const deferredUserOrderSearch = useDeferredValue(userOrderSearch);
  const deferredAdminCatalogQuery = useDeferredValue(adminCatalogQuery);
  const authValidation = useMemo(() => buildAuthValidation(authMode, authForm), [authMode, authForm]);
  const [isMobileViewport, setIsMobileViewport] = useState(() => (
    typeof window !== "undefined" ? window.matchMedia("(max-width: 760px)").matches : false
  ));

  const heroSlides = storeSettings.heroSlides.length ? storeSettings.heroSlides : defaultStoreSettings.heroSlides;
  const activeHeroSlide = heroSlides[heroIndex] || defaultStoreSettings.heroSlides[0];
  const heroImageSource = activeHeroSlide?.image || FALLBACK_IMAGE;
  const { pending: heroImagePending, markReady: markHeroImageReady } = useImagePending(heroImageSource);
  const heroSlideHasAction = Boolean(activeHeroSlide?.linkedProductId || activeHeroSlide?.targetUrl?.trim());
  const HeroSlideElement = heroSlideHasAction ? "button" : "div";
  const shouldPauseHeroAutoplay = storeSettings.maintenanceSettings.enabled || heroHasFocus || reduceMotion || showAdminPanel
    || showMobileNav
    || showCartSummary
    || showFavoritesPanel
    || showOrdersModal
    || showProfileQuickMenu
    || showUserAuth
    || showProfileModal
    || Boolean(legalRouteTab)
    || (!adminRouteActive && orderSuccessModal.open)
    || Boolean(selectedProduct);
  const heroAutoplayDelayMs = isMobileViewport ? 5600 : 4200;
  const showPreviousHeroSlide = useCallback(() => {
    setHeroIndex((previous) => (previous - 1 + heroSlides.length) % heroSlides.length);
  }, [heroSlides.length]);
  const showNextHeroSlide = useCallback(() => {
    setHeroIndex((previous) => (previous + 1) % heroSlides.length);
  }, [heroSlides.length]);
  const heroSwipeHandlers = useSwipeGesture({
    enabled: isMobileViewport && heroSlides.length > 1,
    onSwipeLeft: showNextHeroSlide,
    onSwipeRight: showPreviousHeroSlide,
  });

  const catalogOfferLabel = useMemo(() => {
    const normalized = normalizeOptionLabel(storeSettings.offerLabel);
    return normalized || defaultStoreSettings.offerLabel;
  }, [storeSettings.offerLabel]);
  const catalogOfferPercentage = useMemo(() => {
    const parsed = Number.parseInt(String(storeSettings.offerPercentage ?? "").replace(/[^\d-]/g, ""), 10);
    if (!Number.isFinite(parsed)) return defaultStoreSettings.offerPercentage;
    return Math.max(0, Math.abs(parsed));
  }, [storeSettings.offerPercentage]);
  const catalogOfferPercentageBadge = catalogOfferPercentage > 0 ? `-${catalogOfferPercentage}%` : "";
  const catalogOfferText = useMemo(() => {
    const normalized = sanitizeLine(storeSettings.offerText || "");
    return normalized || defaultStoreSettings.offerText;
  }, [storeSettings.offerText]);
  const catalogOfferTabLabel = catalogOfferPercentageBadge ? `${catalogOfferLabel} ${catalogOfferPercentageBadge}` : catalogOfferLabel;
  const collectionAudienceTabs = useMemo(() => {
    const baseTabs = ["Todos", "Mujer", "Hombre"];
    const reserved = new Set(baseTabs.map((label) => label.toLowerCase()));
    const dynamicCategories = [...new Set(products
      .filter((product) => product.isPublic !== false)
      .map((product) => normalizeOptionLabel(product.category))
      .filter(Boolean))]
      .filter((label) => {
        const normalized = label.toLowerCase();
        return !reserved.has(normalized) && normalized !== "unisex";
      });

    const tabs = [...baseTabs, ...dynamicCategories];
    const normalizedCategory = normalizeOptionLabel(category).toLowerCase();
    if (
      category !== OFFER_TAB_VALUE
      && category !== "Todos"
      && normalizedCategory !== "unisex"
      && !tabs.some((item) => item.toLowerCase() === normalizedCategory)
    ) {
      tabs.push(category);
    }

    return [
      ...tabs.map((item) => ({ value: item, label: item, isOffer: false })),
      { value: OFFER_TAB_VALUE, label: catalogOfferTabLabel, isOffer: true },
    ];
  }, [products, category, catalogOfferTabLabel]);
  const productsById = useMemo(() => new Map(products.map((product) => [product.id, product])), [products]);
  const recentlyViewedProducts = useMemo(() => recentlyViewedProductIds
    .map((productId) => productsById.get(productId))
    .filter((product) => product && product.isPublic !== false)
    .slice(0, MAX_RECENTLY_VIEWED_PRODUCTS), [productsById, recentlyViewedProductIds]);
  const activeProductTypeNames = useMemo(
    () => productTypeRecords
      .filter((record) => record.active)
      .map((record) => normalizeOptionLabel(record.name))
      .filter(Boolean),
    [productTypeRecords],
  );
  const activeFilterTagNames = useMemo(
    () => filterTagRecords
      .filter((record) => record.active)
      .map((record) => normalizeOptionLabel(record.name))
      .filter(Boolean),
    [filterTagRecords],
  );

  const productTypeOptions = useMemo(() => {
    const mergedTypes = [...activeProductTypeNames];

    if (productForm.productType && !mergedTypes.some((item) => item.toLowerCase() === normalizeOptionLabel(productForm.productType).toLowerCase())) {
      mergedTypes.push(normalizeOptionLabel(productForm.productType));
    }

    if (!mergedTypes.length) {
      mergedTypes.push("General");
    }

    return [...new Set(mergedTypes)];
  }, [activeProductTypeNames, productForm.productType]);

  const filterTagOptions = useMemo(() => {
    const mergedTags = [...activeFilterTagNames];

    const currentFormTags = splitFilterTagsText(productForm.filterTagsText || "");
    currentFormTags.forEach((tag) => {
      const normalizedTag = normalizeOptionLabel(tag);
      if (!normalizedTag) return;
      if (!mergedTags.some((item) => item.toLowerCase() === normalizedTag.toLowerCase())) {
        mergedTags.push(normalizedTag);
      }
    });

    return [...new Set(mergedTags)];
  }, [activeFilterTagNames, productForm.filterTagsText]);

  const normalizedCatalogSearch = normalizeSearchText(deferredSearch);
  const normalizedOrderSearch = normalizeSearchText(deferredOrderSearch);
  const normalizedOrderCustomerFilter = normalizeSearchText(deferredOrderCustomerFilter);
  const normalizedUserOrderSearch = normalizeSearchText(deferredUserOrderSearch);
  const normalizedAdminCatalogSearch = normalizeSearchText(deferredAdminCatalogQuery);
  const normalizedProductTypeFilter = useMemo(() => normalizeOptionLabel(productTypeFilter), [productTypeFilter]);
  const availableCatalogSizes = useMemo(() => getAvailableCatalogSizes(products), [products]);

  const productSearchIndex = useMemo(() => products.map((product) => {
    const normalizedType = normalizeOptionLabel(product.productType || "General");
    const featuredText = product.featured ? " destacado destacados" : "";
    const catalogText = normalizeSearchText(`${product.name} ${product.category} ${product.productType || ""} ${product.description} ${(product.filterTags || []).join(" ")}${featuredText}`);
    const adminText = normalizeSearchText(`${product.name} ${product.category} ${product.productType || ""} ${(product.filterTags || []).join(" ")} ${product.offerEnabled ? "oferta" : ""}${featuredText}`);
    return {
      product,
      normalizedType,
      catalogText,
      adminText,
    };
  }), [products]);

  const filteredProducts = useMemo(() => {
    const isOfferTabActive = category === OFFER_TAB_VALUE;
    const normalizedCategoryFilter = normalizeOptionLabel(category).toLowerCase();
    let list = productSearchIndex
      .filter((entry) => {
        const matchesPublic = entry.product.isPublic !== false;
        const matchesSearch = !normalizedCatalogSearch || entry.catalogText.includes(normalizedCatalogSearch);
        const matchesCategory = category === "Todos"
          || isOfferTabActive
          || normalizeOptionLabel(entry.product.category).toLowerCase() === normalizedCategoryFilter;
        const matchesType = productTypeFilter === "Todos" || entry.normalizedType === normalizedProductTypeFilter;
        const matchesSize = matchesCatalogSize(entry.product, sizeFilter);
        const matchesOffer = !isOfferTabActive || Boolean(entry.product.offerEnabled);
        return matchesPublic && matchesSearch && matchesCategory && matchesType && matchesSize && matchesOffer;
      })
      .map((entry) => entry.product);

    if (sortBy === "precio-asc") list = [...list].sort((a, b) => a.price - b.price);
    if (sortBy === "precio-desc") list = [...list].sort((a, b) => b.price - a.price);
    if (sortBy === "nuevos") list = [...list].sort((a, b) => Number(b.newArrival) - Number(a.newArrival));
    if (sortBy === "destacados") list = [...list].sort((a, b) => Number(b.featured) - Number(a.featured));

    return list;
  }, [
    productSearchIndex,
    normalizedCatalogSearch,
    category,
    productTypeFilter,
    sizeFilter,
    normalizedProductTypeFilter,
    sortBy,
  ]);
  const catalogPageSize = isMobileViewport ? MOBILE_CATALOG_PAGE_SIZE : DESKTOP_CATALOG_PAGE_SIZE;
  const catalogPagination = getCatalogPagination(filteredProducts.length, catalogPage, catalogPageSize);
  const totalCatalogPages = catalogPagination.totalPages;
  const safeCatalogPage = catalogPagination.currentPage;
  const paginatedProducts = useMemo(() => {
    const startIndex = (safeCatalogPage - 1) * catalogPageSize;
    return filteredProducts.slice(startIndex, startIndex + catalogPageSize);
  }, [filteredProducts, safeCatalogPage, catalogPageSize]);
  const catalogPageWindow = catalogPagination.pageWindow;
  const catalogRangeStart = catalogPagination.rangeStart;
  const catalogRangeEnd = catalogPagination.endIndex;
  const changeCatalogPage = (page) => {
    if (page === safeCatalogPage) return;
    setCatalogPage(page);
    window.requestAnimationFrame(() => {
      const results = document.getElementById("catalog-results");
      results?.focus({ preventScroll: true });
      results?.scrollIntoView({ behavior: "instant", block: "start" });
    });
  };

  const orderSearchIndex = useMemo(() => orderHistory.map((order) => ({
    order,
    text: normalizeSearchText([
      order.code,
      order.customerName,
      order.customerEmail,
      order.customerPhone,
      order.deliveryCity,
      order.deliveryAddress,
      order.deliveryReference,
      order.deliveryPhone,
      order.items.map((item) => `${item.name} ${item.color} ${item.size}`).join(" "),
    ].join(" ")),
  })), [orderHistory]);

  const adminOrderCustomerOptions = useMemo(() => {
    const options = new Set();
    orderHistory.forEach((order) => {
      const name = sanitizeLine(order.customerName || order.deliveryFullName || "");
      const email = normalizeEmail(order.customerEmail || "");
      if (name) options.add(name);
      if (email) options.add(email);
    });
    return Array.from(options.values()).sort((left, right) => left.localeCompare(right));
  }, [orderHistory]);

  const customerOrderSearchIndex = useMemo(() => orderHistory
    .filter((order) => {
      const matchesUserId = currentUser?.id && String(order.customerId || "") === String(currentUser.id);
      const matchesUserEmail = normalizeEmail(order.customerEmail || "") && normalizeEmail(order.customerEmail || "") === normalizeEmail(currentUser?.email || "");
      const matchesGuest = !currentUser?.id && guestOrderId && String(order.customerId || "") === guestOrderId;
      return Boolean(matchesUserId || matchesUserEmail || matchesGuest);
    })
    .map((order) => ({
      order,
      text: normalizeSearchText(`${order.code} ${order.items.map((item) => `${item.name} ${item.color} ${item.size}`).join(" ")}`),
    })), [orderHistory, currentUser?.id, currentUser?.email, guestOrderId]);

  const adminProductSearchIndex = useMemo(() => productSearchIndex.map((entry) => ({
    product: entry.product,
    text: entry.adminText,
  })), [productSearchIndex]);

  const stockReadyProducts = useMemo(
    () => products.filter((product) => product.isPublic !== false && hasProductAvailableStock(product)),
    [products],
  );

  const distinctiveLabels = useMemo(() => getDistinctiveLabels(products), [products]);

  const featuredProducts = useMemo(() => {
    const publicFeatured = products.filter((product) => product.isPublic !== false && product.featured);
    if (publicFeatured.length > 0) {
      return [...publicFeatured].sort((a, b) => {
        const stockDiff = Number(hasProductAvailableStock(b)) - Number(hasProductAvailableStock(a));
        if (stockDiff !== 0) return stockDiff;
        return (Number(b.newArrival) - Number(a.newArrival));
      });
    }
    const fallbackInStock = stockReadyProducts
      .filter((product) => !product.featured)
      .sort((left, right) => (Number(right.newArrival) - Number(left.newArrival)));
    return fallbackInStock.slice(0, 8);
  }, [products, stockReadyProducts]);

  const recommendedProducts = useMemo(() => {
    const cartProductIds = new Set(cart.map((item) => String(item.id)));
    const selectedProductId = selectedProduct ? String(selectedProduct.id) : "";
    const cartProducts = cart
      .map((item) => productsById.get(normalizeEntityId(item.id)))
      .filter(Boolean);
    const anchorProducts = selectedProduct ? [selectedProduct, ...cartProducts] : cartProducts;
    const anchorTypes = new Set(anchorProducts.map((item) => normalizeOptionLabel(item?.productType || "").toLowerCase()).filter(Boolean));
    const anchorCategories = new Set(anchorProducts.map((item) => normalizeOptionLabel(item?.category || "").toLowerCase()).filter(Boolean));
    if (productTypeFilter !== "Todos") {
      anchorTypes.add(normalizeOptionLabel(productTypeFilter).toLowerCase());
    }

    const scoredProducts = stockReadyProducts
      .filter((product) => String(product.id) !== selectedProductId && !cartProductIds.has(String(product.id)))
      .map((product) => {
        const normalizedType = normalizeOptionLabel(product.productType || "").toLowerCase();
        const normalizedCategory = normalizeOptionLabel(product.category || "").toLowerCase();
        const score = (anchorTypes.size && anchorTypes.has(normalizedType) ? 4 : 0)
          + (anchorCategories.size && anchorCategories.has(normalizedCategory) ? 2 : 0)
          + (product.featured ? 1.4 : 0)
          + (product.newArrival ? 1.1 : 0);
        return { product, score };
      })
      .sort((left, right) => right.score - left.score);

    return scoredProducts.slice(0, 10).map((entry) => entry.product);
  }, [cart, stockReadyProducts, productsById, productTypeFilter, selectedProduct]);

  const subtotal = useMemo(() => cart.reduce((total, item) => total + item.price * item.quantity, 0), [cart]);
  const totalItems = useMemo(() => cart.reduce((total, item) => total + item.quantity, 0), [cart]);
  const appliedCouponState = activeCouponCode ? couponState : null;
  const discountAmount = appliedCouponState?.ok ? appliedCouponState.discountAmount : 0;
  // Solo un cupón que ya estaba descontando puede frenar la compra; uno rechazado de entrada no.
  const couponBlocksCheckout = Boolean(activeCouponCode && acceptedCouponCode === activeCouponCode && !appliedCouponState?.ok);
  const finalTotal = appliedCouponState?.ok ? appliedCouponState.total : subtotal;
  const currentUserAddressBook = useMemo(
    () => normalizeAddressBook(currentUser?.addressBook),
    [currentUser?.addressBook],
  );

  const filteredOrderHistory = useMemo(() => {
    const base = !normalizedOrderSearch
      ? orderHistory
      : orderSearchIndex
        .filter((entry) => entry.text.includes(normalizedOrderSearch))
        .map((entry) => entry.order);

    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const last7Days = now.getTime() - (7 * 24 * 60 * 60 * 1000);
    const last30Days = now.getTime() - (30 * 24 * 60 * 60 * 1000);

    return base.filter((order) => {
      const normalizedStatus = normalizeOrderStatusForOrder(order.status, order.deliveryType);
      const matchesStatus = orderStatusFilter === "all" || normalizedStatus === orderStatusFilter;
      if (!matchesStatus) return false;

      const matchesDelivery = orderDeliveryFilter === "all" || order.deliveryType === orderDeliveryFilter;
      if (!matchesDelivery) return false;

      const customerText = [
        order.customerName,
        order.deliveryFullName,
        order.customerEmail,
        order.customerPhone,
        order.deliveryPhone,
      ].join(" ").toLowerCase();
      const matchesCustomer = !normalizedOrderCustomerFilter || customerText.includes(normalizedOrderCustomerFilter);
      if (!matchesCustomer) return false;

      if (orderDateFilter === "all") return true;
      const createdAtMs = new Date(order.createdAt || "").getTime();
      if (!Number.isFinite(createdAtMs)) return false;
      if (orderDateFilter === "today") return createdAtMs >= startOfToday.getTime();
      if (orderDateFilter === "last7") return createdAtMs >= last7Days;
      if (orderDateFilter === "last30") return createdAtMs >= last30Days;
      return true;
    });
  }, [
    orderHistory,
    orderSearchIndex,
    normalizedOrderSearch,
    normalizedOrderCustomerFilter,
    orderStatusFilter,
    orderDeliveryFilter,
    orderDateFilter,
  ]);

  const customerOrders = useMemo(() => {
    if (!currentUser?.id && !normalizeEmail(currentUser?.email || "") && !guestOrderId) return [];
    const filtered = !normalizedUserOrderSearch
      ? customerOrderSearchIndex
      : customerOrderSearchIndex.filter((entry) => entry.text.includes(normalizedUserOrderSearch));
    return filtered.map((entry) => entry.order);
  }, [customerOrderSearchIndex, currentUser, normalizedUserOrderSearch, guestOrderId]);

  const footerWhatsAppLink = useMemo(() => contactSettings.whatsappLink || buildWhatsAppLink(contactSettings.whatsappNumber), [contactSettings.whatsappLink, contactSettings.whatsappNumber]);
  const footerEmailLink = useMemo(() => buildMailtoLink(contactSettings.email), [contactSettings.email]);
  const publicContactSettings = useMemo(() => {
    const publicLocation = resolvePublicLocation(contactSettings, defaultContactSettings.address);
    const normalizedDefaultWhatsapp = normalizePhoneNumber(defaultContactSettings.whatsappNumber);
    const hasExplicitWhatsappLink = Boolean(sanitizeLine(contactSettings.whatsappLink || ""));
    const isLegacySocialLink = (value) => /atelierstudio/i.test(String(value || ""));
    const hasPublicWhatsapp = Boolean(
      footerWhatsAppLink
      && (hasExplicitWhatsappLink || normalizePhoneNumber(contactSettings.whatsappNumber) !== normalizedDefaultWhatsapp)
    );

    return {
      ...publicLocation,
      legalBusinessName: contactSettings.legalBusinessName,
      legalAddress: contactSettings.legalAddress,
      email: contactSettings.email,
      phone: contactSettings.phone,
      whatsappLink: hasPublicWhatsapp ? footerWhatsAppLink : "",
      emailLink: footerEmailLink,
      instagram: isLegacySocialLink(contactSettings.instagram) ? "" : contactSettings.instagram,
      facebook: isLegacySocialLink(contactSettings.facebook) ? "" : contactSettings.facebook,
      tiktok: contactSettings.tiktok,
      paymentSettings: contactSettings.paymentSettings,
    };
  }, [contactSettings, footerEmailLink, footerWhatsAppLink]);
  const isAdmin = Boolean(adminSession);

  useEffect(() => {
    if (!storeSettings.maintenanceSettings.enabled || isAdmin) return;
    setSelectedProduct(null);
    setShowCartSummary(false);
    setShowFavoritesPanel(false);
    setShowMobileNav(false);
  }, [storeSettings.maintenanceSettings.enabled, isAdmin]);

  useEffect(() => {
    if (
      typeof window === "undefined"
      || !isAdmin
      || adminTab !== "producto"
      || !hasUnsavedProductChanges
      || productDraftRecovery
    ) return undefined;

    const timeoutId = window.setTimeout(persistProductDraftNow, 650);

    return () => window.clearTimeout(timeoutId);
  }, [
    adminTab,
    hasUnsavedProductChanges,
    isAdmin,
    persistProductDraftNow,
    productDraftRecovery,
  ]);

  useEffect(() => {
    if (typeof window === "undefined" || !showAdminPanel || adminTab !== "producto" || !hasUnsavedProductChanges) return undefined;
    const preventAccidentalUnload = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", preventAccidentalUnload);
    return () => window.removeEventListener("beforeunload", preventAccidentalUnload);
  }, [adminTab, hasUnsavedProductChanges, showAdminPanel]);

  const securityMetricsGeneratedAt = String(securityMetrics?.generatedAt || "");
  const mobileQuickActive = showCartSummary
    ? "carrito"
    : showFavoritesPanel
      ? "favoritos"
      : activeMobileSection;

  const adminProductCount = products.length;
  const adminPhotoCount = products.reduce((total, product) => total + Object.values(product.imagesByColor || {}).flat().length, 0);
  const adminColorVariantCount = products.reduce((total, product) => total + product.colors.length, 0);
  const adminOutOfStockCount = products.filter((product) => product.variants.every((variant) => Number(variant.stock) <= 0)).length;
  const adminLowStockCount = products.filter((product) => {
    const totalStock = product.variants.reduce((total, variant) => total + Number(variant.stock || 0), 0);
    return totalStock > 0 && totalStock <= 5;
  }).length;
  const adminPendingOrders = orderHistory.filter((order) => normalizeOrderStatusForOrder(order.status, order.deliveryType) === "Pendiente").length;
  const adminRegisteredUsers = adminUsers.length;
  const adminOrdersToday = useMemo(() => {
    const today = new Date();
    return orderHistory.filter((order) => {
      const created = new Date(order.createdAt || "");
      return Number.isFinite(created.getTime())
        && created.getFullYear() === today.getFullYear()
        && created.getMonth() === today.getMonth()
        && created.getDate() === today.getDate();
    }).length;
  }, [orderHistory]);
  const adminRevenueTotal = useMemo(() => orderHistory.reduce((total, order) => {
    if (normalizeOrderStatusForOrder(order.status, order.deliveryType) === "Cancelado") return total;
    return total + (Number(order.total ?? order.subtotal) || 0);
  }, 0), [orderHistory]);
  const adminAverageOrderTotal = useMemo(() => {
    const validOrders = orderHistory.filter((order) => normalizeOrderStatusForOrder(order.status, order.deliveryType) !== "Cancelado");
    if (!validOrders.length) return 0;
    return validOrders.reduce((total, order) => total + (Number(order.total ?? order.subtotal) || 0), 0) / validOrders.length;
  }, [orderHistory]);

  const adminCatalogProducts = useMemo(() => {
    const list = !normalizedAdminCatalogSearch
      ? adminProductSearchIndex
      : adminProductSearchIndex.filter((entry) => entry.text.includes(normalizedAdminCatalogSearch));
    return list
      .map((entry) => entry.product)
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [adminProductSearchIndex, normalizedAdminCatalogSearch]);

  const activeFilterPills = useMemo(() => {
    const pills = [];
    if (search.trim()) pills.push({ key: "search", label: `Búsqueda: ${search.trim()}`, onClear: () => setSearch("") });
    if (category !== "Todos") {
      const categoryLabel = category === OFFER_TAB_VALUE ? catalogOfferTabLabel : category;
      pills.push({ key: "category", label: `Categoría: ${categoryLabel}`, onClear: () => setCategory("Todos") });
    }
    if (productTypeFilter !== "Todos") pills.push({ key: "type", label: `Tipo: ${productTypeFilter}`, onClear: () => setProductTypeFilter("Todos") });
    if (sizeFilter) pills.push({ key: "size", label: `Talla: ${sizeFilter}`, onClear: () => setSizeFilter("") });
    if (sortBy !== "destacados") {
      const sortLabels = {
        nuevos: "Nuevos",
        "precio-asc": "Precio ascendente",
        "precio-desc": "Precio descendente",
      };
      pills.push({ key: "sort", label: `Orden: ${sortLabels[sortBy] || sortBy}`, onClear: () => setSortBy("destacados") });
    }
    return pills;
  }, [search, category, catalogOfferTabLabel, productTypeFilter, sizeFilter, sortBy]);

  const showToastMessage = useCallback((payload, tone = "success") => {
    const toneLabels = {
      success: "Listo",
      error: "No se pudo completar",
      warning: "Atención",
      info: "Te acompañamos",
    };

    if (payload && typeof payload === "object" && !Array.isArray(payload)) {
      const resolvedTone = payload.tone || tone;
      const resolvedMessage = sanitizeLine(payload.message || "");
      const resolvedTitle = sanitizeLine(payload.title || toneLabels[resolvedTone] || toneLabels.success);
      const resolvedKind = sanitizeLine(payload.kind || "").toLowerCase();
      setToast({
        id: createUid(),
        tone: resolvedTone,
        title: resolvedTitle,
        message: resolvedMessage,
        kind: resolvedKind,
        action: payload.action === "cart" ? "cart" : "",
      });
      return;
    }

    const resolvedMessage = sanitizeLine(String(payload || ""));
    setToast({
      id: createUid(),
      tone,
      title: toneLabels[tone] || toneLabels.success,
      message: resolvedMessage,
      kind: "",
    });
  }, []);

  const notifyStockWarning = useCallback((result) => {
    if (!result || result.ok || isMaintenanceAvailability(result)) return;
    const presentation = getStockNotificationPresentation(result);
    const now = Date.now();
    if (stockNoticeRef.current.key === presentation.key && now - stockNoticeRef.current.shownAt < 10000) return;
    stockNoticeRef.current = { key: presentation.key, shownAt: now };
    showToastMessage({ ...presentation, tone: "warning", kind: "stock", action: "cart" });
  }, [showToastMessage]);

  const refreshSecurityMetrics = useCallback(async ({ silent = false, force = false, preferCache = true } = {}) => {
    if (!silent) {
      setSecurityMetricsBusy(true);
    }
    const applyMetrics = (payload = {}) => {
      setSecurityMetrics(payload.metrics);
      setSecurityMetricsUpdatedAt(payload.metrics.generatedAt || new Date().toISOString());
      setSecurityMetricsError("");
    };

    const result = await getSecurityMetricsSnapshot({ force, preferCache });
    if (!result.ok || !result.metrics) {
      const message = result.message || "No pudimos cargar las metricas de seguridad.";
      setSecurityMetricsError(message);
      if (!silent) {
        showToastMessage(message, "error");
      }
      setSecurityMetricsBusy(false);
      return false;
    }
    applyMetrics(result);

    if (preferCache && !force && result.cache?.hit && result.cache?.stale) {
      const freshResult = await getSecurityMetricsSnapshot({ force: true, preferCache: false });
      if (freshResult.ok && freshResult.metrics) {
        applyMetrics(freshResult);
      }
    }

    setSecurityMetricsBusy(false);
    return true;
  }, [showToastMessage]);

  const refreshAdminUsers = useCallback(async ({ silent = false, force = false, preferCache = true } = {}) => {
    if (!isAdmin) {
      setAdminUsers([]);
      setAdminUsersError("");
      setAdminUsersUpdatedAt("");
      return false;
    }
    if (!silent) {
      setAdminUsersBusy(true);
    }
    const applyUsers = (payload = {}) => {
      setAdminUsers(payload.users);
      setAdminUsersError("");
      setAdminUsersUpdatedAt(new Date().toISOString());
    };

    const result = await listAdminUsers({ force, preferCache });
    if (!result.ok || !Array.isArray(result.users)) {
      const message = result.message || "No pudimos cargar los usuarios.";
      setAdminUsersError(message);
      if (!silent) {
        showToastMessage(message, "error");
      }
      setAdminUsersBusy(false);
      return false;
    }
    applyUsers(result);

    if (preferCache && !force && result.cache?.hit && result.cache?.stale) {
      const freshResult = await listAdminUsers({ force: true, preferCache: false });
      if (freshResult.ok && Array.isArray(freshResult.users)) {
        applyUsers(freshResult);
      }
    }

    setAdminUsersBusy(false);
    return true;
  }, [isAdmin, showToastMessage]);

  const saveAdminUser = useCallback(async (payload = {}) => {
    const response = await updateAdminUserRecord(payload);
    if (!response.ok) {
      showToastMessage(response.message || "No pudimos actualizar el usuario.", "error");
      return response;
    }
    if (Array.isArray(response.users)) {
      setAdminUsers(response.users);
      setAdminUsersUpdatedAt(new Date().toISOString());
    } else {
      void refreshAdminUsers({ silent: true });
    }
    setAdminUsersError("");
    showToastMessage("Usuario actualizado.", "success");
    return response;
  }, [refreshAdminUsers, showToastMessage]);

  const removeAdminUser = useCallback(async (userId = "") => {
    const response = await deleteAdminUserRecord({ userId });
    if (!response.ok) {
      showToastMessage(response.message || "No pudimos eliminar el usuario.", "error");
      return response;
    }
    if (Array.isArray(response.users)) {
      setAdminUsers(response.users);
      setAdminUsersUpdatedAt(new Date().toISOString());
    } else {
      void refreshAdminUsers({ silent: true });
    }
    setAdminUsersError("");
    showToastMessage("Usuario eliminado.", "success");
    return response;
  }, [refreshAdminUsers, showToastMessage]);

  const sendAdminUserResetLink = useCallback(async (payload = {}) => {
    const response = await sendAdminUserPasswordResetLink(payload);
    if (!response.ok) {
      showToastMessage(response.message || "No pudimos enviar el correo de recuperacion.", "error");
      return response;
    }
    const targetEmail = normalizeEmail(response?.user?.email || payload.email || "");
    const safeTarget = targetEmail || "el usuario seleccionado";
    showToastMessage(`Enlace de recuperacion enviado a ${safeTarget}.`, "success");
    return response;
  }, [showToastMessage]);

  const copyAdminUserResetLink = useCallback(async (payload = {}) => {
    const response = await generateAdminUserPasswordResetLink(payload);
    if (!response.ok || !response.resetLink) {
      showToastMessage(response.message || "No pudimos generar el enlace de recuperacion.", "error");
      return response;
    }
    const copied = await copyTextToClipboard(response.resetLink);
    if (!copied) {
      showToastMessage("No pudimos copiar el enlace al portapapeles.", "error");
      return {
        ...response,
        ok: false,
        message: "No pudimos copiar el enlace al portapapeles.",
      };
    }
    showToastMessage("Enlace de recuperacion copiado.", "success");
    return {
      ...response,
      copied: true,
    };
  }, [showToastMessage]);

  const refreshOrdersFromServer = useCallback(async ({
    silent = false,
    force = false,
    preferCache = true,
    notifyAdminOnNew = false,
  } = {}) => {
    if (!silent) {
      setLiveOrdersRefreshing(true);
    }
    const result = await listServerOrders({ force, preferCache });
    // Without an answer the orders already on screen stay there.
    const unanswered = isUnansweredRequest(result);
    setOrdersLoadState(unanswered ? "unanswered" : "ready");
    if (!unanswered) setGuestOrderId(result.ok ? result.guestId || "" : "");
    if (!result.ok || !Array.isArray(result.orderHistory)) {
      if (!silent) {
        setToast({
          id: createUid(),
          tone: "error",
          title: "No se pudo actualizar",
          message: sanitizeLine(result.message || "No pudimos actualizar la cola de pedidos."),
        });
      }
      setLiveOrdersRefreshing(false);
      return false;
    }

    const normalizedOrders = result.orderHistory.map(normalizeOrderRecord);
    startTransition(() => {
      setOrderHistory(normalizedOrders);
    });
    setLiveOrdersUpdatedAt(new Date().toISOString());

    if (isAdmin) {
      const nextIds = new Set(
        normalizedOrders
          .map((order) => String(order.id || order.code || "").trim())
          .filter(Boolean),
      );
      if (!adminOrdersHydratedRef.current) {
        knownAdminOrderIdsRef.current = nextIds;
        adminOrdersHydratedRef.current = true;
      } else if (notifyAdminOnNew) {
        const previousIds = knownAdminOrderIdsRef.current;
        const newOrders = normalizedOrders.filter((order) => {
          const key = String(order.id || order.code || "").trim();
          return Boolean(key) && !previousIds.has(key);
        });
        knownAdminOrderIdsRef.current = nextIds;
        if (newOrders.length > 0) {
          const firstOrder = newOrders[0];
          const orderLabel = sanitizeLine(firstOrder?.code || "");
          const totalNew = newOrders.length;
          setOrderLiveAlert({
            totalNew,
            orderCode: orderLabel,
            customerName: sanitizeLine(firstOrder?.customerName || "Cliente"),
            total: Number(firstOrder?.total ?? firstOrder?.subtotal ?? 0),
            createdAt: firstOrder?.createdAt || "",
            detectedAt: new Date().toISOString(),
          });
          showToastMessage({
            tone: "warning",
            kind: "order-alert",
            title: totalNew > 1 ? `${totalNew} pedidos nuevos` : "Nuevo pedido recibido",
            message: totalNew > 1
              ? "Revisa la pestaña Pedidos para atenderlos de inmediato."
              : orderLabel
                ? `Se registró el pedido ${orderLabel}.`
                : "Se registró un nuevo pedido en la tienda.",
          });
        }
      } else {
        knownAdminOrderIdsRef.current = nextIds;
      }
    }

    if (preferCache && !force && result.cache?.hit && result.cache?.stale) {
      const freshResult = await listServerOrders({ force: true, preferCache: false });
      if (freshResult.ok && Array.isArray(freshResult.orderHistory)) {
        const freshOrders = freshResult.orderHistory.map(normalizeOrderRecord);
        startTransition(() => {
          setOrderHistory(freshOrders);
        });
        setLiveOrdersUpdatedAt(new Date().toISOString());
        if (isAdmin) {
          knownAdminOrderIdsRef.current = new Set(
            freshOrders
              .map((order) => String(order.id || order.code || "").trim())
              .filter(Boolean),
          );
          adminOrdersHydratedRef.current = true;
        }
      }
    }

    setLiveOrdersRefreshing(false);
    return true;
  }, [isAdmin, showToastMessage]);

  useEffect(() => {
    if (showOrdersModal) void refreshOrdersFromServer({ silent: true, force: true, preferCache: false });
  }, [showOrdersModal, refreshOrdersFromServer]);

  const ordersUnanswered = ordersLoadState === "unanswered";
  useEffect(() => {
    if (!showOrdersModal) return undefined;
    const refresh = () => {
      if (!document.hidden) void refreshOrdersFromServer({ silent: true, force: true, preferCache: false });
    };
    const timer = window.setInterval(refresh, ordersUnanswered ? 10000 : 30000);
    window.addEventListener("online", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("online", refresh);
    };
  }, [ordersUnanswered, showOrdersModal, refreshOrdersFromServer]);

  const getUserStateSignature = useCallback((nextCart = [], nextFavorites = []) => (
    buildUserStateSignature(nextCart, nextFavorites, {
      normalizeCart: normalizeAccountCartState,
      normalizeFavorites: normalizeStoredFavorites,
    })
  ), []);

  const {
    applyingRemoteStateRef: applyingRemoteUserStateRef,
    flushUserStateSync,
    lastSignatureRef: userStateLastSignatureRef,
    queueUserStateSync,
    resetUserStateSync,
  } = useUserStateSync({
    currentUserId: currentUser?.id,
    currentUserStateVersion: currentUser?.stateVersion,
    cartRef,
    favoritesRef,
    realtimeVersionsRef: realtimeSyncVersionsRef,
    normalizeCart: normalizeAccountCartState,
    normalizeFavorites: normalizeStoredFavorites,
    getSignature: getUserStateSignature,
    setCurrentUser,
  });

  const getVisibleCartAnchorElement = () => {
    const candidates = [mobileCartAnchorRef.current, desktopCartAnchorRef.current].filter(Boolean);
    const visible = candidates.find((node) => {
      const rect = node.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    });
    return visible || candidates[0] || null;
  };

  const triggerConfetti = (tone = "default") => {
    const id = createUid();
    setConfettiBursts((previous) => [...previous, { id, tone }]);
    if (typeof window === "undefined") return;
    const timerId = window.setTimeout(() => {
      setConfettiBursts((previous) => previous.filter((burst) => burst.id !== id));
      confettiTimersRef.current.delete(id);
    }, 980);
    confettiTimersRef.current.set(id, timerId);
  };

  const triggerFlyToCart = (meta = {}) => {
    if (typeof window === "undefined") return;
    const sourceElement = meta.sourceElement;
    const targetElement = getVisibleCartAnchorElement();
    if (!sourceElement || !targetElement?.getBoundingClientRect) return;
    const startRect = sourceElement.getBoundingClientRect();
    const endRect = targetElement.getBoundingClientRect();
    if (startRect.width <= 0 || startRect.height <= 0 || endRect.width <= 0 || endRect.height <= 0) return;

    setFlyToCartFx({
      id: createUid(),
      image: normalizeImageSource(meta.image) || FALLBACK_IMAGE,
      startX: startRect.left + (startRect.width / 2) - 22,
      startY: startRect.top + (startRect.height / 2) - 22,
      endX: endRect.left + (endRect.width / 2) - 11,
      endY: endRect.top + (endRect.height / 2) - 11,
    });

    if (flyToCartTimerRef.current) {
      window.clearTimeout(flyToCartTimerRef.current);
    }
    flyToCartTimerRef.current = window.setTimeout(() => {
      setFlyToCartFx(null);
      flyToCartTimerRef.current = null;
    }, 700);
  };

  const applyCatalogStateFromServer = useCallback((data = {}, { source = "remote" } = {}) => {
    const incomingCatalogVersion = Number(data.catalogVersion);
    const isCompleteCatalog = Array.isArray(data.coupons);
    if (!shouldApplyCatalogSnapshot({
      appliedVersion: realtimeSyncVersionsRef.current.catalog,
      incomingVersion: incomingCatalogVersion,
      hasAppliedSnapshot: hasAppliedCatalogSnapshotRef.current,
      source,
      completesCatalog: isCompleteCatalog && !hasCompleteCatalogRef.current,
    })) return false;
    if (Number.isInteger(incomingCatalogVersion) && incomingCatalogVersion >= 0) {
      realtimeSyncVersionsRef.current.catalog = Math.max(
        Number(realtimeSyncVersionsRef.current.catalog || 0),
        incomingCatalogVersion,
      );
      adoptCatalogVersion(incomingCatalogVersion);
    }
    const previousProductsMap = new Map(productsRef.current.map((product) => [String(product.id), product]));
    const incomingProducts = Array.isArray(data.products)
      ? data.products.map((rawProduct) => {
          const productId = rawProduct?.id != null ? String(rawProduct.id) : "";
          const previousProduct = previousProductsMap.get(productId);
          const hasIsPublicFlag = Object.prototype.hasOwnProperty.call(rawProduct || {}, "isPublic");
          if (!hasRawOfferMetadata(rawProduct) && previousProduct) {
            return normalizeProduct({
              ...rawProduct,
              basePrice: previousProduct.basePrice,
              offerEnabled: previousProduct.offerEnabled,
              offerDiscountMode: previousProduct.offerDiscountMode,
              offerDiscountValue: previousProduct.offerDiscountValue,
              offerExtraDiscount: previousProduct.offerExtraDiscount,
              offerExtraAmount: previousProduct.offerExtraAmount,
              ...(hasIsPublicFlag ? {} : { isPublic: previousProduct.isPublic !== false }),
            });
          }
          if (!hasIsPublicFlag && previousProduct) {
            return normalizeProduct({
              ...rawProduct,
              isPublic: previousProduct.isPublic !== false,
            });
          }
          return normalizeProduct(rawProduct);
        })
      : [];
    const fallbackProducts = [];
    // An explicit empty array is authoritative: it means the administrator
    // intentionally left the catalog empty. Only use bundled products when
    // the server response does not contain a products array at all.
    const resolvedProducts = Array.isArray(data.products) ? incomingProducts : fallbackProducts;

    {
      // Commit hydration before catalogReady so saved selections are never
      // pruned against the bundled placeholder catalog during startup.
      setProducts(resolvedProducts);
      productsRef.current = resolvedProducts;
      if (Array.isArray(data.coupons)) {
        setCoupons(normalizeCouponList(data.coupons));
      }
      if (Array.isArray(data.orderHistory)) {
        setOrderHistory(data.orderHistory.map(normalizeOrderRecord));
      }
      if (Array.isArray(data.physicalStockEvents)) {
        setPhysicalStockEvents(data.physicalStockEvents);
      }
      setStorageBackend(sanitizeLine(data.storageBackend || ""));

      if (data.contactSettings) {
        setContactSettings(resolveContactSettingsWithServerFallback(data.contactSettings, defaultContactSettings));
      }
      if (data.storeSettings) {
        setStoreSettings(mergeStoreSettings(data.storeSettings));
      }

      const nextProductTypeRecords = buildManagedEntities(
        data.productTypeRecords,
        PRODUCT_TYPE_OPTIONS,
        [],
        "product-type",
      );
      const nextFilterTagRecords = buildManagedEntities(
        data.filterTagRecords,
        [],
        [],
        "filter-tag",
      );
      setProductTypeRecords(nextProductTypeRecords);
      productTypeRecordsRef.current = nextProductTypeRecords;
      setFilterTagRecords(nextFilterTagRecords);
      filterTagRecordsRef.current = nextFilterTagRecords;
    }
    hasAppliedCatalogSnapshotRef.current = true;
    hasCompleteCatalogRef.current = isCompleteCatalog;
    setCatalogLoaded(true);
    setCatalogError("");
    return true;
  }, []);

  const syncCatalogSnapshot = useCallback(async (overrides = {}, { silent = false, reconcile = false, updateMaintenanceSettings = false } = {}) => {
    const runSync = async () => {
      if (!isAdmin || !catalogLoaded) {
        return {
          ok: false,
          skipped: true,
          message: isAdmin
            ? "Espera a que la tienda termine de cargar y vuelve a guardar."
            : "Necesitas una sesión admin activa para sincronizar cambios.",
        };
      }
      if (!hasCompleteCatalogRef.current) {
        const complete = await getCatalogState({ admin: true, preferCache: false, force: true });
        if (complete.ok && complete.data) applyCatalogStateFromServer(complete.data);
        return {
          ok: false,
          skipped: true,
          message: "Acabamos de cargar tus prendas ocultas y cupones. Revisa y vuelve a guardar.",
        };
      }

      const payload = {
        products: productsRef.current,
        coupons: couponsRef.current,
        contactSettings: contactSettingsRef.current,
        storeSettings: storeSettingsRef.current,
        productTypeRecords: productTypeRecordsRef.current,
        filterTagRecords: filterTagRecordsRef.current,
        ...overrides,
      };

      const result = await syncCatalogState(payload, { updateMaintenanceSettings });
      if (!result.ok) {
        if (result.status === 409 && result.code === "CATALOG_VERSION_CONFLICT" && result.currentState) {
          setCatalogConflict({
            currentState: result.currentState,
            currentVersion: Number(result.currentVersion || result.currentState.catalogVersion || 0),
            localPayload: payload,
          });
          result.message = "El catálogo cambió en otra sesión. Elige qué versión conservar antes de continuar.";
        }
        if (result.status === 413 || String(result.message || "").toLowerCase().includes("too large") || String(result.message || "").includes("PAYLOAD_TOO_LARGE")) {
          result.message = "El tamaño total del catálogo e imágenes supera el límite de 4.5MB permitido por Vercel. Reduce el tamaño de las fotos o utiliza enlaces externos (URLs).";
        }
        if (!silent) {
          showToastMessage(result.message || "No pudimos sincronizar cambios con el servidor.", "warning");
        }
        return result;
      }

      const nextVersion = Number(result.data?.catalogVersion);
      if (Number.isInteger(nextVersion) && nextVersion >= 0) {
        realtimeSyncVersionsRef.current.catalog = Math.max(
          Number(realtimeSyncVersionsRef.current.catalog || 0),
          nextVersion,
        );
        adoptCatalogVersion(nextVersion);
      }

      if (reconcile && result.data) {
        applyCatalogStateFromServer(result.data, { source: "confirmed-write" });
      }
      catalogSyncErrorShownRef.current = false;
      return result;
    };

    return enqueueAsyncOperation(catalogSyncQueueRef, runSync);
  }, [applyCatalogStateFromServer, catalogLoaded, isAdmin, showToastMessage]);

  const verifyCheckoutAvailability = useCallback(async (lines, { reserve = false, reservationOnly = false } = {}) => {
    // An order whose answer was lost may have used the hold already. Sending it
    // again settles it, so the hold is not asked for in the meantime.
    const unanswered = checkoutAttemptRef.current.unanswered;
    if (reservationOnly && unanswered?.until > Date.now() && unanswered.cart === JSON.stringify(lines)) return unanswered.availability;
    if (reserve || reservationOnly) await reservationEditQueueRef.current.catch(() => {});
    if (reserve || reservationOnly || getCheckoutReservationId()) {
      const held = await checkServerCheckoutReservation(lines, { reserve, allowCartChanges: !reservationOnly });
      if (isUnansweredRequest(held)) return unverifiedAvailability({
        retryAfterMs: held.retryAfterMs,
        ...(reserve && { code: "RESERVE_UNANSWERED" }),
      });
      if (reserve && JSON.stringify(lines) !== JSON.stringify(cartRef.current)) {
        await adjustServerCheckoutReservation(cartRef.current);
        return { ok: false, message: "El carrito cambió mientras comprobábamos el stock. Revisa las prendas y vuelve a confirmar la entrega." };
      }
      const snapshot = held.stockExpiresAt && held.stock ? { stock: held.stock, stockDeadline: Date.now() + Math.max(0, held.stockExpiresAt - held.serverNow) } : null;
      cartStockSnapshotRef.current = snapshot;
      setCartStockSnapshot(snapshot);
      if (!reserve && !reservationOnly && (held.status === 401 || held.code === "RESERVATION_EXPIRED")) clearCheckoutReservation();
      if (held.ok || reserve || reservationOnly || (held.status !== 401 && !["RESERVATION_EXPIRED", "RESERVATION_REQUIRED"].includes(held.code))) return held;
    }
    // Ask for the small revision number first; the whole catalog, with its photos,
    // is only downloaded when something changed.
    const live = await getRealtimeSyncStatus({ privateStatus: isAdmin, force: true, preferCache: false, maxAgeMs: 0 });
    if (!live?.ok || !live.versions) return unverifiedAvailability({ retryAfterMs: live?.retryAfterMs });
    if (hasAppliedCatalogSnapshotRef.current && Number(live.versions.catalog) === Number(realtimeSyncVersionsRef.current.catalog)) {
      if (storeSettingsRef.current?.maintenanceSettings?.enabled) return { ok: false, message: "La tienda está en mantenimiento. No realices el pago todavía." };
      return { ...checkCartAvailability(lines, productsRef.current), paymentSettings: contactSettingsRef.current?.paymentSettings };
    }
    const result = await getCatalogState({ admin: isAdmin, force: true, fresh: true, preferCache: false, maxAgeMs: 0 });
    if (!result?.ok || !Array.isArray(result.data?.products)) return unverifiedAvailability({ retryAfterMs: result?.retryAfterMs });
    applyCatalogStateFromServer(result.data);
    if (result.data.storeSettings?.maintenanceSettings?.enabled) {
      return { ok: false, message: "La tienda está en mantenimiento. No realices el pago todavía." };
    }
    return { ...checkCartAvailability(lines, productsRef.current), paymentSettings: result.data.contactSettings?.paymentSettings };
  }, [applyCatalogStateFromServer, isAdmin]);

  useEffect(() => {
    if (!catalogReady || isAdmin || checkoutBusyRef.current || !getCheckoutReservationId()) return;
    let stopped = false;
    reservationEditQueueRef.current = reservationEditQueueRef.current.catch(() => {}).then(async () => {
      if (stopped) return;
      const result = await adjustServerCheckoutReservation(cart);
      if (stopped || !result.ok) return;
      const snapshot = result.stockExpiresAt && result.stock ? { stock: result.stock, stockDeadline: Date.now() + Math.max(0, result.stockExpiresAt - result.serverNow) } : null;
      cartStockSnapshotRef.current = snapshot;
      setCartStockSnapshot(snapshot);
    });
    return () => { stopped = true; };
  }, [cart, catalogReady, isAdmin]);

  // While browsing, useRealtimeSync already keeps the catalog fresh, so the saved
  // cart is compared with it here. Only a live hold needs to ask the server.
  const verifySavedCart = useCallback(async (lines) => {
    if (getCheckoutReservationId()) return verifyCheckoutAvailability(lines);
    // The cart adopts new prices by itself, so a price is not a warning here.
    const pricedLines = lines.map((line) => ({ ...line, price: productsRef.current.find((product) => String(product.id) === String(line.id))?.price ?? line.price }));
    return checkCartAvailability(pricedLines, productsRef.current);
  }, [verifyCheckoutAvailability]);
  useCheckoutAvailability({
    open: catalogLoaded && !isAdmin && !showCartSummary && !storeSettings.maintenanceSettings.enabled,
    cart,
    onCheckAvailability: verifySavedCart,
    onAvailabilityWarning: notifyStockWarning,
    refreshKey: products,
    intervalMs: 30000,
  });


  const resolveCatalogConflict = useCallback(async (decision) => {
    const conflict = catalogConflict;
    if (!conflict || catalogConflictBusy) return;

    if (decision === "review") {
      setCatalogConflict(null);
      showToastMessage("Tus cambios locales siguen sin guardarse. Revísalos antes de volver a intentar.", "warning");
      return;
    }

    if (decision === "server") {
      adoptCatalogVersion(conflict.currentVersion);
      applyCatalogStateFromServer(conflict.currentState, { source: "confirmed-write" });
      setCatalogConflict(null);
      setEditorError("");
      showToastMessage("Se cargó la versión más reciente del servidor.", "success");
      return;
    }

    setCatalogConflictBusy(true);
    const result = await syncCatalogState(conflict.localPayload, {
      baseCatalogVersion: conflict.currentVersion,
    });
    setCatalogConflictBusy(false);

    if (result.ok) {
      setCatalogConflict(null);
      setEditorError("");
      showToastMessage("Tus cambios reemplazaron la versión anterior del servidor.", "success");
      return;
    }

    if (result.status === 409 && result.currentState) {
      setCatalogConflict({
        currentState: result.currentState,
        currentVersion: Number(result.currentVersion || result.currentState.catalogVersion || 0),
        localPayload: conflict.localPayload,
      });
      showToastMessage("El catálogo volvió a cambiar. Revisa nuevamente qué versión deseas conservar.", "warning");
      return;
    }

    showToastMessage(result.message || "No pudimos resolver el conflicto. Tus cambios locales se conservaron.", "error");
  }, [applyCatalogStateFromServer, catalogConflict, catalogConflictBusy, showToastMessage]);

  useEffect(() => {
    if (!heroSlides.length || typeof document === "undefined") return undefined;
    let intervalId = null;

    const clearAutoplay = () => {
      if (intervalId != null) {
        window.clearInterval(intervalId);
        intervalId = null;
      }
    };

    const startAutoplay = () => {
      if (document.hidden || shouldPauseHeroAutoplay) return;
      clearAutoplay();
      intervalId = window.setInterval(() => {
        setHeroIndex((previous) => (previous + 1) % heroSlides.length);
      }, heroAutoplayDelayMs);
    };

    const handleVisibilityChange = () => {
      if (document.hidden || shouldPauseHeroAutoplay) {
        clearAutoplay();
        return;
      }
      startAutoplay();
    };

    startAutoplay();
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      clearAutoplay();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [heroSlides.length, heroAutoplayDelayMs, shouldPauseHeroAutoplay]);

  // Descarga la siguiente portada antes de mostrarla para que el cambio no deje un hueco.
  const nextHeroImage = heroSlides.length > 1 ? heroSlides[(heroIndex + 1) % heroSlides.length]?.image || "" : "";
  useEffect(() => {
    if (!nextHeroImage || typeof Image === "undefined") return undefined;
    const timer = window.setTimeout(() => {
      const preloaded = new Image();
      preloaded.decoding = "async";
      preloaded.sizes = "(max-width: 900px) 100vw, 54vw";
      preloaded.srcset = getResponsiveImageSources(nextHeroImage, [480, 768, 960, 1280]) || "";
      preloaded.src = nextHeroImage;
    }, 800);
    return () => window.clearTimeout(timer);
  }, [nextHeroImage]);

  useEffect(() => {
    if (heroIndex >= heroSlides.length) {
      setHeroIndex(0);
    }
  }, [heroIndex, heroSlides.length]);

  useEffect(() => {
    setSelections((previous) => syncProductSelections(products, previous));
  }, [products]);

  useEffect(() => {
    saveStorage(STORAGE_KEYS.cart, cart);
  }, [cart]);

  useEffect(() => {
    if (cart.length > 0) return;
    setCouponInputCode("");
    setActiveCouponCode("");
    setCouponState(null);
    setCouponBusy(false);
    pendingCouponCelebrationRef.current = "";
  }, [cart.length]);

  useEffect(() => {
    if (!activeCouponCode) {
      setCouponState(null);
      setCouponBusy(false);
      return undefined;
    }
    setCouponBusy(true);
    // A lost connection does not reject the coupon: it is checked again by itself.
    return askUntilAnswered(() => previewCouponApplication({ couponCode: activeCouponCode, cart }), {
      onUnanswered: () => {
        setCouponBusy(false);
        setCouponState({ ...buildCouponFallbackState(activeCouponCode, subtotal, "Aún no pudimos comprobar tu cupón. Seguimos intentando."), pending: true });
      },
      onAnswer: (response) => {
        setCouponBusy(false);
        const nextCouponState = response.ok && response.couponState
          ? response.couponState
          : buildCouponFallbackState(activeCouponCode, subtotal, response.message);
        setCouponState(nextCouponState);
        if (nextCouponState?.ok) setAcceptedCouponCode(activeCouponCode);
        if (
          nextCouponState?.ok
          && pendingCouponCelebrationRef.current
          && normalizeCode(pendingCouponCelebrationRef.current) === normalizeCode(nextCouponState.code)
        ) {
          triggerConfetti("coupon");
          pendingCouponCelebrationRef.current = "";
        } else if (!nextCouponState?.ok && normalizeCode(pendingCouponCelebrationRef.current) === normalizeCode(activeCouponCode)) {
          pendingCouponCelebrationRef.current = "";
        }
      },
    });
  }, [activeCouponCode, cart, currentUser?.id, subtotal, couponApplyNonce]);

  useEffect(() => {
    saveStorage(STORAGE_KEYS.favorites, favorites);
  }, [favorites]);

  useEffect(() => {
    recentlyViewedProductIdsRef.current = recentlyViewedProductIds;
    saveStorage(STORAGE_KEYS.recentlyViewedProducts, recentlyViewedProductIds);
  }, [recentlyViewedProductIds]);

  const rememberRecentlyViewedProduct = useCallback((rawProductId) => {
    const productId = normalizeEntityId(rawProductId);
    if (!productId) return;

    const previous = recentlyViewedProductIdsRef.current;
    const next = normalizeRecentlyViewedProductIds([
      productId,
      ...previous.filter((entry) => entry !== productId),
    ]);
    const unchanged = next.length === previous.length
      && next.every((entry, index) => entry === previous[index]);
    if (unchanged) return;

    recentlyViewedProductIdsRef.current = next;
    saveStorage(STORAGE_KEYS.recentlyViewedProducts, next);
    setRecentlyViewedProductIds(next);
  }, []);

  useEffect(() => {
    const productId = normalizeEntityId(selectedProduct?.id);
    if (!productId || selectedProduct?.isPublic === false) return;
    rememberRecentlyViewedProduct(productId);
  }, [rememberRecentlyViewedProduct, selectedProduct?.id, selectedProduct?.isPublic]);

  const handleClearRecentlyViewed = useCallback(() => {
    recentlyViewedProductIdsRef.current = [];
    setRecentlyViewedProductIds([]);
    saveStorage(STORAGE_KEYS.recentlyViewedProducts, []);
  }, []);

  useEffect(() => {
    const filters = JSON.stringify([search, category, productTypeFilter, sizeFilter, sortBy]);
    if (previousCatalogFiltersRef.current === filters) return;
    previousCatalogFiltersRef.current = filters;
    setCatalogPage(1);
  }, [search, category, productTypeFilter, sizeFilter, sortBy]);

  useEffect(() => {
    if (typeof window === "undefined" || !catalogReady || normalizedPathname !== "/") return;
    const currentUrl = new URL(window.location.href);
    const params = currentUrl.searchParams;
    ["q", "categoria", "tipo", "talla", "orden", "pagina"].forEach((key) => params.delete(key));
    if (search.trim()) params.set("q", search.trim());
    if (category !== "Todos") params.set("categoria", category);
    if (productTypeFilter !== "Todos") params.set("tipo", productTypeFilter);
    if (sizeFilter) params.set("talla", sizeFilter);
    if (sortBy !== "destacados") params.set("orden", sortBy);
    if (safeCatalogPage > 1) params.set("pagina", String(safeCatalogPage));
    const nextUrl = `${currentUrl.pathname}${params.toString() ? `?${params.toString()}` : ""}${currentUrl.hash}`;
    const currentPath = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (nextUrl !== currentPath) {
      window.history.replaceState(window.history.state, document.title, nextUrl);
    }
  }, [catalogReady, category, normalizedPathname, productTypeFilter, sizeFilter, safeCatalogPage, search, sortBy]);

  useEffect(() => {
    const query = search.trim();
    if (!query) return undefined;
    const signature = `${query}|${category}|${productTypeFilter}|${sizeFilter}|${sortBy}|${filteredProducts.length}`;
    const timerId = window.setTimeout(() => {
      if (lastCatalogSearchSignatureRef.current === signature) return;
      lastCatalogSearchSignatureRef.current = signature;
      trackAnalyticsEvent("catalog_search", {
        query_term: query,
        category: category === "Todos" ? "" : category,
        results_count: filteredProducts.length,
        has_discount_filter: category === OFFER_TAB_VALUE,
      });
    }, 450);
    return () => window.clearTimeout(timerId);
  }, [category, filteredProducts.length, productTypeFilter, sizeFilter, search, sortBy]);

  useEffect(() => {
    if (!catalogLoaded) return;
    if (catalogPage <= totalCatalogPages) return;
    setCatalogPage(totalCatalogPages);
  }, [catalogLoaded, catalogPage, totalCatalogPages]);

  useEffect(() => {
    if (currentUser) return;
    setShowProfileModal(false);
  }, [currentUser]);

  useEffect(() => {
    if (currentUser?.id) return;
    realtimeSyncVersionsRef.current.currentUserStateVersion = 0;
    resetUserStateSync();
  }, [currentUser?.id, resetUserStateSync]);

  useEffect(() => {
    if (!currentUser?.id) return;

    const remoteCart = normalizeAccountCartState(currentUser.cart || []);
    const remoteFavorites = normalizeStoredFavorites(currentUser.favorites || []);
    const remoteSignature = getUserStateSignature(remoteCart, remoteFavorites);
    const localSignature = getUserStateSignature(cartRef.current, favoritesRef.current);
    const pendingGuestState = pendingGuestStateMergeRef.current;
    const shouldMergeGuestState = Boolean(
      pendingGuestState
      && String(pendingGuestState.userId || "") === String(currentUser.id || ""),
    );
    if (pendingGuestState && !shouldMergeGuestState) {
      pendingGuestStateMergeRef.current = null;
    }

    realtimeSyncVersionsRef.current.currentUserStateVersion = Math.max(
      Number(realtimeSyncVersionsRef.current.currentUserStateVersion || 0),
      Number(currentUser.stateVersion || 0),
    );

    if (!shouldMergeGuestState && (!remoteSignature || remoteSignature === localSignature)) {
      userStateLastSignatureRef.current = remoteSignature || localSignature;
      return;
    }

    const hydratedState = hydrateRemoteUserState({
      remoteCart,
      remoteFavorites,
      localCart: shouldMergeGuestState ? pendingGuestState.cart : cartRef.current,
      localFavorites: shouldMergeGuestState ? pendingGuestState.favorites : favoritesRef.current,
      mergeLocalState: shouldMergeGuestState,
      products: productsRef.current,
      getImageForProduct: getCurrentImageForProduct,
      normalizeCart: normalizeAccountCartState,
      normalizeFavorites: normalizeStoredFavorites,
    });
    const hydratedSignature = getUserStateSignature(hydratedState.cart, hydratedState.favorites);
    if (shouldMergeGuestState) {
      pendingGuestStateMergeRef.current = null;
    }

    applyingRemoteUserStateRef.current = true;
    setCart(hydratedState.cart);
    setFavorites(hydratedState.favorites);
    userStateLastSignatureRef.current = remoteSignature;
    window.setTimeout(() => {
      applyingRemoteUserStateRef.current = false;
      if (shouldMergeGuestState && hydratedSignature !== remoteSignature) {
        queueUserStateSync(120);
      }
    }, 0);
  }, [
    getUserStateSignature,
    currentUser?.cart,
    currentUser?.favorites,
    currentUser?.id,
    currentUser?.stateVersion,
    currentUser?.stateUpdatedAt,
    applyingRemoteUserStateRef,
    queueUserStateSync,
    userStateLastSignatureRef,
  ]);

  useEffect(() => {
    if (!currentUser?.id) return;
    if (applyingRemoteUserStateRef.current) return;
    queueUserStateSync();
  }, [cart, favorites, currentUser?.id, applyingRemoteUserStateRef, queueUserStateSync]);

  // Without an answer nobody is signed out: the store asks again by itself.
  useEffect(() => askUntilAnswered(getUserSessionStatus, {
    onAnswer: (result) => {
      if (result.ok && result.authenticated && result.user) {
        setCurrentUser(result.user);
      } else {
        setCurrentUser(null);
      }
      setUserSessionReady(true);
    },
  }), []);

  useEffect(() => {
    let cancelled = false;
    const onAnswer = async (result) => {
      if (result.ok && result.isAdmin && result.session) {
        setAdminSession({
          username: result.session.username,
          expiresAt: Number(result.session.expiresAt) || 0,
          issuedAt: Number(result.session.issuedAt) || Date.now(),
        });
        // Opening the panel already asks for this same data: one download serves both.
        const catalogResult = await getCatalogState({ admin: true, preferCache: false, maxAgeMs: 5000 });
        if (!cancelled && catalogResult.ok && catalogResult.data) {
          applyCatalogStateFromServer(catalogResult.data);
          setCatalogReady(true);
        }
      } else {
        setAdminSession(null);
      }
      setAdminSessionReady(true);
    };
    const stopAsking = askUntilAnswered(getAdminSessionStatus, {
      onAnswer,
      onUnanswered: (result, attempt) => {
        if (attempt === 1 && isAdminRoute(window.location.pathname)) {
          showToastMessage({ title: "Sin conexión con la tienda", message: "Seguimos intentando abrir tu panel." }, "warning");
        }
      },
    });
    return () => {
      cancelled = true;
      stopAsking();
    };
  }, [applyCatalogStateFromServer, showToastMessage]);

  useEffect(() => {
    if (!adminRouteActive || !adminSessionReady || isAdmin) return;
    setAuthMode("login");
    setAuthError("Inicia sesión como administrador para abrir este espacio.");
    setShowProfileModal(false);
    setShowUserAuth(true);
  }, [adminRouteActive, adminSessionReady, isAdmin]);

  useEffect(() => {
    if (isAdmin) return;
    setAdminUsers([]);
    setAdminUsersError("");
    setAdminUsersSearch("");
    setAdminUsersUpdatedAt("");
  }, [isAdmin]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const currentUrl = new URL(window.location.href);
    const resetToken = sanitizeLine(
      currentUrl.searchParams.get("resetToken")
      || currentUrl.searchParams.get("token")
      || "",
    ).slice(0, AUTH_FIELD_LIMITS.resetToken);
    if (!resetToken) return;

    const email = normalizeEmail(currentUrl.searchParams.get("email") || "").slice(0, AUTH_FIELD_LIMITS.email);
    const hasTrustedResetEmail = Boolean(email);
    resetLinkHandledRef.current = true;

    setAuthForm((previous) => ({
      ...previous,
      email: email || previous.email,
      resetToken,
      password: "",
      confirmPassword: "",
    }));
    setAuthMode("reset");
    setAuthResetEmailLocked(hasTrustedResetEmail);
    setAuthError("");
    setAuthBusy(false);
    setAuthPasswordVisible(false);
    setShowProfileModal(false);
    setShowUserAuth(true);

    // Old reset links used the home page. Keep them working but replace the
    // visible address with the dedicated, noindex recovery route immediately.
    currentUrl.pathname = "/cuenta/restablecer";
    currentUrl.searchParams.delete("resetToken");
    currentUrl.searchParams.delete("token");
    currentUrl.searchParams.delete("email");
    const nextQuery = currentUrl.searchParams.toString();
    const nextUrl = `${currentUrl.pathname}${nextQuery ? `?${nextQuery}` : ""}${currentUrl.hash || ""}`;
    window.history.replaceState({}, document.title, nextUrl);
    setPathname(currentUrl.pathname);
  }, []);

  useEffect(() => {
    if (!isResetRoute || resetLinkHandledRef.current) return;
    setAuthMode("forgot");
    setAuthResetEmailLocked(false);
    setAuthError("");
    setAuthBusy(false);
    setShowProfileModal(false);
    setShowUserAuth(true);
  }, [isResetRoute]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (normalizedPathname === "/carrito") {
      setShowCartSummary(true);
    } else if (normalizedPathname === "/favoritos") {
      setShowFavoritesPanel(true);
    } else if (normalizedPathname === "/pedidos") {
      setShowOrdersModal(true);
    } else if (adminRouteActive) {
      setShowAdminPanel(true);
      setAdminTab(resolveAdminTabFromPath(normalizedPathname));
    } else if (normalizedPathname === "/buscar") {
      if (typeof openCatalogSearch === "function") {
        openCatalogSearch();
      }
      window.history.replaceState({}, document.title, "/");
      setPathname("/");
    }
  }, [adminRouteActive, normalizedPathname, openCatalogSearch]);

  useEffect(() => {
    if (normalizedPathname !== "/carrito" && showCartSummary) setShowCartSummary(false);
    if (normalizedPathname !== "/favoritos" && showFavoritesPanel) setShowFavoritesPanel(false);
  }, [normalizedPathname, showCartSummary, showFavoritesPanel]);

  useEffect(() => {
    if (!catalogReady) return;
    if (productRouteSlug) {
      const product = products.find((entry) => (
        entry?.isPublic !== false
        && slugify(entry?.slug || entry?.name || entry?.id || "") === productRouteSlug
      ));
      if (product) {
        setSelectedProduct((previous) => (String(previous?.id) === String(product.id) ? previous : product));
      }
    } else if (selectedProduct || editingCartItemKey) {
      setSelectedProduct(null);
      // Reading a policy from the product keeps the cart line being edited.
      if (!legalRouteTab) setEditingCartItemKey(null);
    }
  }, [catalogReady, editingCartItemKey, legalRouteTab, productRouteSlug, products, selectedProduct]);

  useEffect(() => {
    if (typeof document === "undefined") return undefined;
    const hints = [
      { rel: "preconnect", href: "https://ik.imagekit.io", crossOrigin: "anonymous" },
      { rel: "dns-prefetch", href: "https://ik.imagekit.io" },
    ];

    const createdNodes = [];
    hints.forEach((hint) => {
      if (document.head.querySelector(`link[rel="${hint.rel}"][href="${hint.href}"]`)) return;
      const link = document.createElement("link");
      link.rel = hint.rel;
      link.href = hint.href;
      if (hint.crossOrigin) {
        link.crossOrigin = hint.crossOrigin;
      }
      document.head.appendChild(link);
      createdNodes.push(link);
    });

    return () => {
      createdNodes.forEach((node) => {
        if (node.parentNode) {
          node.parentNode.removeChild(node);
        }
      });
    };
  }, []);

  useCatalogBootstrap({
    applyCatalogState: applyCatalogStateFromServer,
    setCatalogReady,
    setCatalogError,
    admin: adminRouteActive,
  });

  useRealtimeSync({
    adminTab,
    applyCatalogState: applyCatalogStateFromServer,
    catalogReady,
    currentUserId: currentUser?.id,
    isAdmin,
    realtimeVersionsRef: realtimeSyncVersionsRef,
    refreshAdminUsers,
    refreshOrders: refreshOrdersFromServer,
    setCurrentUser,
    showAdminPanel,
    onStatusChange: setRealtimeSyncStatus,
    retryKey: realtimeSyncRetryKey,
    // Checkout has its own five-second authoritative reservation check; keep
    // this catalog poll for product detail only so a cart does not duplicate it.
    shoppingActive: Boolean(selectedProduct),
  });

  useEffect(() => {
    if (!showAdminPanel || !isAdmin || !liveOrdersEnabled) return undefined;

    void refreshOrdersFromServer({
      silent: true,
      preferCache: true,
      force: false,
      notifyAdminOnNew: true,
    });

    const intervalId = window.setInterval(() => {
      void refreshOrdersFromServer({
        silent: true,
        preferCache: true,
        force: false,
        notifyAdminOnNew: true,
      });
    }, 30000);
    return () => {
      window.clearInterval(intervalId);
    };
  }, [showAdminPanel, isAdmin, liveOrdersEnabled, refreshOrdersFromServer]);

  useEffect(() => {
    if (!showAdminPanel || !isAdmin) return;
    if (adminTab !== "seguridad" && adminTab !== "resumen") return;

    const lastSnapshot = securityMetricsGeneratedAt || securityMetricsUpdatedAt;
    const snapshotTime = lastSnapshot ? new Date(lastSnapshot).getTime() : 0;
    const shouldRefresh = !snapshotTime || (Date.now() - snapshotTime > 45000);
    if (!shouldRefresh) return;

    void refreshSecurityMetrics({ silent: true });
  }, [
    showAdminPanel,
    isAdmin,
    adminTab,
    securityMetricsGeneratedAt,
    securityMetricsUpdatedAt,
    refreshSecurityMetrics,
  ]);

  useEffect(() => {
    if (!showAdminPanel || !isAdmin) return;
    if (adminTab !== "usuarios" && adminTab !== "resumen") return;

    const snapshotTime = adminUsersUpdatedAt ? new Date(adminUsersUpdatedAt).getTime() : 0;
    const shouldRefresh = !snapshotTime || (Date.now() - snapshotTime > 45000);
    if (!shouldRefresh) return;

    void refreshAdminUsers({ silent: true });
  }, [
    showAdminPanel,
    isAdmin,
    adminTab,
    adminUsersUpdatedAt,
    refreshAdminUsers,
  ]);

  useEffect(() => {
    if (!catalogReady || !isAdmin) return;
    if (storageBackend !== "local-file") return;
    if (storageBackendWarningShownRef.current) return;
    storageBackendWarningShownRef.current = true;
    // Only the owner sees it, and only when the shared database is not connected.
    showToastMessage({
      title: "Modo de prueba",
      message: "Los cambios son temporales y no llegan a la tienda publicada.",
      tone: "warning",
    });
  }, [catalogReady, isAdmin, showToastMessage, storageBackend]);

  useEffect(() => {
    removeStorage(STORAGE_KEYS.products);
    removeStorage(STORAGE_KEYS.contact);
    removeStorage(STORAGE_KEYS.store);
    removeStorage(STORAGE_KEYS.productTypes);
    removeStorage(STORAGE_KEYS.filterTags);
    removeStorage("atelier-password-resets-v1");
    removeStorage("atelier-orders-v1");
    removeStorage("atelier-coupons-v1");
    removeStorage("atelier-admin-session-v2");
    removeStorage("atelier-admin-lock-v1");
    removeStorage("atelier-users-v1");
    removeStorage("atelier-user-session-v1");
  }, []);

  useEffect(() => () => {
    if (typeof window === "undefined") return;
    orderPatchTimersRef.current.forEach((entry) => {
      if (entry?.id) window.clearTimeout(entry.id);
    });
    orderPatchTimersRef.current.clear();
  }, []);

  useEffect(() => {
    if (!adminSession) return undefined;
    const remaining = adminSession.expiresAt - Date.now();
    if (remaining <= 0) {
      setAdminSession(null);
      closeAdminPanel();
      setEditorMessage("La sesión de administración expiró por seguridad.");
      setEditorError("");
      return undefined;
    }
    const timerId = window.setTimeout(() => {
      setAdminSession(null);
      closeAdminPanel();
      setSelectedProduct(null);
      setEditorMessage("La sesión de administración expiró por seguridad.");
      setEditorError("");
    }, remaining);
    return () => window.clearTimeout(timerId);
  }, [adminSession, closeAdminPanel]);

  useEffect(() => {
    if (!isAdmin || typeof window === "undefined") return undefined;
    let lastTouch = Date.now();
    let syncing = false;
    let cancelled = false;
    const touchSession = async () => {
      const now = Date.now();
      if (now - lastTouch < 60000 || syncing) return;
      lastTouch = now;
      syncing = true;
      try {
        const result = await touchAdminSession();
        if (cancelled) return;
        if (result.ok && result.isAdmin && result.session) {
          adminTouchWarningShownRef.current = false;
          setAdminSession({
            username: result.session.username,
            expiresAt: Number(result.session.expiresAt) || 0,
            issuedAt: Number(result.session.issuedAt) || Date.now(),
          });
          return;
        }

        const status = Number(result?.status) || 0;
        if (status === 401 || status === 403) {
          setAdminSession(null);
          closeAdminPanel();
          setSelectedProduct(null);
          setEditorMessage("La sesión de administración expiró por seguridad.");
          setEditorError("");
          return;
        }

        if (!adminTouchWarningShownRef.current) {
          adminTouchWarningShownRef.current = true;
          showToastMessage("No pudimos refrescar la sesión admin. Reintentaremos automáticamente.", "warning");
        }
      } finally {
        syncing = false;
      }
    };
    window.addEventListener("pointerdown", touchSession);
    window.addEventListener("keydown", touchSession);
    return () => {
      cancelled = true;
      window.removeEventListener("pointerdown", touchSession);
      window.removeEventListener("keydown", touchSession);
    };
  }, [closeAdminPanel, isAdmin, showToastMessage]);

  useEffect(() => {
    productsRef.current = products;
  }, [products]);

  useEffect(() => {
    couponsRef.current = coupons;
  }, [coupons]);

  useEffect(() => {
    cartRef.current = cart;
  }, [cart]);

  useEffect(() => {
    favoritesRef.current = favorites;
  }, [favorites]);

  useEffect(() => {
    contactSettingsRef.current = contactSettings;
  }, [contactSettings]);

  useEffect(() => {
    storeSettingsRef.current = storeSettings;
  }, [storeSettings]);

  useEffect(() => {
    productTypeRecordsRef.current = productTypeRecords;
  }, [productTypeRecords]);

  useEffect(() => {
    filterTagRecordsRef.current = filterTagRecords;
  }, [filterTagRecords]);

  useEffect(() => {
    const previousSettings = contactDraftBaselineRef.current;
    contactDraftBaselineRef.current = contactSettings;
    setContactDraft((current) => {
      if (showAdminPanel && isAdmin && JSON.stringify(current) !== JSON.stringify(previousSettings)) return current;
      return contactSettings;
    });
  }, [contactSettings, isAdmin, showAdminPanel]);

  useEffect(() => {
    const previousSettings = storeDraftBaselineRef.current;
    storeDraftBaselineRef.current = storeSettings;
    setStoreDraft((current) => {
      if (showAdminPanel && isAdmin && JSON.stringify(current) !== JSON.stringify(previousSettings)) return current;
      return storeSettings;
    });
  }, [isAdmin, showAdminPanel, storeSettings]);

  useEffect(() => {
    const availableColors = productForm.colorsData.map((color) => color.name.trim()).filter(Boolean);
    if (!availableColors.includes(previewColor)) {
      setPreviewColor(availableColors[0] || "");
      setPreviewImageIndex(0);
    }
  }, [productForm.colorsData, previewColor]);

  useEffect(() => {
    if (!selectedProduct) return;
    const freshProduct = products.find((product) => product.id === selectedProduct.id);
    if (!freshProduct) {
      setSelectedProduct(null);
      return;
    }
    if (freshProduct !== selectedProduct) {
      const selection = selections[selectedProduct.id];
      if (selection?.color && selection?.size && !getCheckoutReservationId()
        && getStockForVariant(selectedProduct, selection.color, selection.size) > 0
        && getStockForVariant(freshProduct, selection.color, selection.size) <= 0) {
        notifyStockWarning({ code: "OUT_OF_STOCK", message: `${freshProduct.name} (${selection.color} / ${selection.size}) se agotó mientras la estabas viendo. Elige otra variante; no realices el pago.` });
      }
      setSelectedProduct(freshProduct);
    }
  }, [products, selectedProduct, selections, notifyStockWarning]);

  useEffect(() => {
    if (!catalogReady) return;
    setCart((previous) => {
      const next = previous
        .map((item) => {
          const product = productsById.get(normalizeEntityId(item.id));
          if (!product) return item;
          return {
            ...item,
            id: normalizeEntityId(item.id),
            name: product.name,
            price: product.price,
            image: getCurrentImageForProduct(product, item.color),
          };
        })
        .filter(Boolean);

      const unchanged = next.length === previous.length && next.every((item, index) => {
        const current = previous[index];
        if (!current) return false;
        return item.id === current.id
          && item.key === current.key
          && item.name === current.name
          && item.color === current.color
          && item.size === current.size
          && item.quantity === current.quantity
          && item.price === current.price
          && item.image === current.image;
      });

      return unchanged ? previous : next;
    });
  }, [catalogReady, products, productsById]);


  useEffect(() => {
    if (isAdmin || !catalogReady) return;
    setCart((previous) => {
      const normalized = normalizeStoredCart(previous);
      // Keep unavailable lines visible so customers are told what changed.
      const filtered = normalized;
      if (filtered.length !== normalized.length) return filtered;
      const unchanged = filtered.length === previous.length && filtered.every((item, index) => {
        const current = previous[index];
        return current
          && item.key === current.key
          && item.id === current.id
          && item.color === current.color
          && item.size === current.size
          && item.quantity === current.quantity;
      });
      return unchanged ? previous : filtered;
    });
  }, [catalogReady, productsById, isAdmin]);

  useEffect(() => {
    // Only against the real catalog: a failed load must not empty the favorites.
    if (isAdmin || !catalogLoaded) return;
    setFavorites((previous) => {
      const normalized = normalizeStoredFavorites(previous);
      const filtered = normalized.filter((favoriteId) => {
        const product = productsById.get(favoriteId);
        return Boolean(product) && product.isPublic !== false;
      });
      if (filtered.length !== normalized.length) return filtered;
      const unchanged = filtered.length === previous.length && filtered.every((item, index) => item === previous[index]);
      return unchanged ? previous : filtered;
    });
  }, [catalogLoaded, productsById, isAdmin]);

  useEffect(() => {
    if (productTypeFilter !== "Todos" && !productTypeOptions.includes(productTypeFilter)) {
      setProductTypeFilter("Todos");
    }
  }, [productTypeOptions, productTypeFilter]);

  useEffect(() => {
    if (catalogLoaded && sizeFilter && !availableCatalogSizes.includes(sizeFilter)) setSizeFilter("");
  }, [availableCatalogSizes, catalogLoaded, sizeFilter]);

  useEffect(() => {
    if (adminTab !== "producto") return;
    if (productForm.id) return;

    const activeTypeSet = new Set(activeProductTypeNames.map((item) => item.toLowerCase()));
    const activeTagSet = new Set(activeFilterTagNames.map((item) => item.toLowerCase()));
    const fallbackType = activeProductTypeNames[0] || "General";

    setProductForm((previous) => {
      let changed = false;
      const currentType = normalizeOptionLabel(previous.productType || "");
      const safeType = currentType && activeTypeSet.has(currentType.toLowerCase())
        ? currentType
        : fallbackType;
      if (safeType !== previous.productType) {
        changed = true;
      }

      const currentTags = splitFilterTagsText(previous.filterTagsText || "");
      const safeTags = currentTags.filter((tag) => activeTagSet.has(tag.toLowerCase()));
      const safeTagsText = safeTags.join(", ");
      if (safeTagsText !== (previous.filterTagsText || "")) {
        changed = true;
      }

      const safePublic = previous.isPublic !== false;
      if (safePublic !== previous.isPublic) {
        changed = true;
      }

      if (!changed) return previous;
      return {
        ...previous,
        productType: safeType,
        filterTagsText: safeTagsText,
        isPublic: safePublic,
      };
    });
  }, [adminTab, productForm.id, activeProductTypeNames, activeFilterTagNames]);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const mediaQuery = window.matchMedia("(max-width: 760px)");
    const syncViewport = () => setIsMobileViewport(mediaQuery.matches);
    syncViewport();
    mediaQuery.addEventListener?.("change", syncViewport);
    return () => {
      mediaQuery.removeEventListener?.("change", syncViewport);
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    if (!isMobileViewport) return undefined;
    const sections = [
      { id: "inicio", tab: "inicio" },
      { id: "destacados", tab: "inicio" },
      { id: "coleccion", tab: "catalogo" },
      { id: "contacto", tab: "inicio" },
    ];

    let ticking = false;
    let frameId = null;
    const syncActiveSection = () => {
      if (showCartSummary || showFavoritesPanel) {
        ticking = false;
        return;
      }
      const pivot = window.innerHeight * 0.32;
      let nextTab = "inicio";
      for (const section of sections) {
        const node = document.getElementById(section.id);
        if (!node) continue;
        if (node.getBoundingClientRect().top <= pivot) {
          nextTab = section.tab;
        }
      }
      setActiveMobileSection((prev) => (prev !== nextTab ? nextTab : prev));
      ticking = false;
    };

    const handleScrollOrResize = () => {
      if (!ticking) {
        ticking = true;
        frameId = window.requestAnimationFrame(syncActiveSection);
      }
    };

    handleScrollOrResize();
    window.addEventListener("scroll", handleScrollOrResize, { passive: true });
    window.addEventListener("resize", handleScrollOrResize, { passive: true });
    return () => {
      window.removeEventListener("scroll", handleScrollOrResize);
      window.removeEventListener("resize", handleScrollOrResize);
      if (frameId !== null) window.cancelAnimationFrame(frameId);
    };
  }, [isMobileViewport, showCartSummary, showFavoritesPanel]);

  const shouldLockBody = Boolean(
    selectedProduct
    || showCartSummary
    || showFavoritesPanel
    || showOrdersModal
    || (!adminRouteActive && !(storeSettings.maintenanceSettings.enabled && !isAdmin) && orderSuccessModal.open)
    || showUserAuth
    || showProfileModal
    || destructiveConfirmation
    || (showMobileNav && isMobileViewport)
    || (showAdminPanel && isAdmin)
    || adminRouteActive
  );

  useEffect(() => {
    if (!showProfileQuickMenu) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === "Escape") {
        setShowProfileQuickMenu(false);
      }
    };
    const closeOnResize = () => {
      setShowProfileQuickMenu(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    window.addEventListener("resize", closeOnResize);
    return () => {
      window.removeEventListener("keydown", closeOnEscape);
      window.removeEventListener("resize", closeOnResize);
    };
  }, [showProfileQuickMenu]);

  useEffect(() => {
    if (currentUser?.id) return;
    setShowProfileQuickMenu(false);
  }, [currentUser?.id]);

  useBodyScrollLock(shouldLockBody);
  useMobileNavGuards({
    setShowMobileNav,
    selectedProduct,
    showCartSummary,
    showFavoritesPanel,
    showOrdersModal,
    showUserAuth,
    showProfileModal,
    showAdminPanel,
  });

  useEffect(() => () => {
    confettiTimersRef.current.forEach((timerId) => window.clearTimeout(timerId));
    confettiTimersRef.current.clear();
    if (flyToCartTimerRef.current) {
      window.clearTimeout(flyToCartTimerRef.current);
      flyToCartTimerRef.current = null;
    }
  }, []);

  const buildWhatsAppOrderMessage = (order, { variant = "full" } = {}) => {
    const safeVariant = variant === "compact" || variant === "minimal" ? variant : "full";
    const isDelivery = order.deliveryType === "delivery";
    const deliveryMode = isDelivery ? "Envío a domicilio" : "Retiro en local";
    const isCard = normalizePaymentMethod(order.paymentMethod) === "card_link";
    const bankName = order.paymentBankAccount?.bankName || "";
    const methodSummary = isCard
      ? "Tarjeta de crédito / débito (Enlace)"
      : (bankName ? `Transferencia (${bankName})` : "Transferencia bancaria");

    if (safeVariant === "minimal") {
      return [
        `*PEDIDO · ${order.code}*`,
        `• *Cliente:* ${order.customerName || "Cliente"}`,
        `• *Entrega:* ${deliveryMode}`,
        `• *Pago:* ${methodSummary}`,
        `• *TOTAL:* *${currency(order.total ?? order.subtotal)}*`,
        "",
        isCard
          ? "_Por favor envíenme el enlace seguro para pagar con tarjeta._"
          : "_Adjunto mi comprobante de transferencia para confirmación._",
      ].filter(Boolean).join("\n");
    }

    const safeItems = Array.isArray(order.items) ? order.items : [];
    const compactItems = safeVariant === "compact" ? safeItems.slice(0, 3) : safeItems;
    const remainingItems = Math.max(0, safeItems.length - compactItems.length);

    const lines = [
      `*NUEVO PEDIDO · ADRIEGO STORE*`,
      `*Código:* ${order.code}`,
      `━━━━━━━━━━━━━━━━━━━━`,
      "",
      `*DATOS DEL CLIENTE*`,
      `• *Cliente:* ${order.customerName || "Cliente"}`,
      order.customerPhone ? `• *Teléfono:* ${order.customerPhone}` : "",
      order.customerEmail ? `• *Correo:* ${order.customerEmail}` : "",
    ];

    if (isDelivery) {
      lines.push(
        `• *Modalidad:* Envío a domicilio`,
        order.deliveryFullName && order.deliveryFullName !== order.customerName ? `• *Destinatario:* ${order.deliveryFullName}` : "",
        order.deliveryIdNumber ? `• *Cédula / RUC:* ${order.deliveryIdNumber}` : "",
        order.deliveryCity ? `• *Ciudad:* ${order.deliveryCity}` : "",
        order.deliveryAddress ? `• *Dirección:* ${order.deliveryAddress}` : "",
        order.deliveryReference ? `• *Referencia:* ${order.deliveryReference}` : "",
        order.deliveryPhone && order.deliveryPhone !== order.customerPhone ? `• *Teléfono de entrega:* ${order.deliveryPhone}` : "",
      );
    } else {
      lines.push(
        `• *Modalidad:* Retiro en local`,
        order.pickupAddress ? `• *Punto de retiro:* ${order.pickupAddress}` : "",
        order.pickupNote ? `• *Referencia:* ${order.pickupNote}` : "",
      );
    }

    lines.push(
      "",
      `*PRENDAS SELECCIONADAS*`,
      ...compactItems.map((item, index) => (
        `${index + 1}. *${item.name}*\n   ▫️ Color: ${item.color} | Talla: ${item.size} | Cantidad: ${item.quantity} | ${currency(item.price * item.quantity)}`
      )),
      safeVariant === "compact" && remainingItems > 0 ? `+${remainingItems} prenda(s) adicional(es).` : "",
      "",
      `*RESUMEN DE PAGO*`,
      `• *Subtotal:* ${currency(order.subtotal)}`,
      order.discountAmount > 0 ? `• *Descuento:* -${currency(order.discountAmount)}` : "",
      order.couponCode ? `• *Cupón aplicado:* ${order.couponCode}` : "",
      `• *Forma de pago:* ${methodSummary}`,
      order.paymentFeeAmount > 0 ? `• *Comisión tarjeta (${order.paymentFeePercent}%):* +${currency(order.paymentFeeAmount)}` : "",
      order.paymentProof ? `• *Comprobante:* Adjuntado en la web` : "",
      `• *TOTAL A PAGAR:* *${currency(order.total ?? order.subtotal)}*`,
      "",
      `━━━━━━━━━━━━━━━━━━━━`,
      isCard
        ? "_Por favor envíenme el enlace seguro para realizar el pago con tarjeta._"
        : "_He registrado mi pedido y adjuntado el comprobante para su validación._",
    );

    return lines.filter(Boolean).join("\n");
  };

  const buildWhatsAppOrderUrl = (order, serverWhatsAppUrl = "", options = {}) => {
    const isMobile = Boolean(options.mobile);
    const WHATSAPP_URL_MAX_LENGTH = 3500;
    const messageVariants = ["full", "compact", "minimal"];
    const safeServerUrl = normalizeSafeUrl(serverWhatsAppUrl);
    const safeLink = normalizeSafeUrl(contactSettings.whatsappLink || "");
    const safeNumber = normalizeWhatsAppInternationalNumber(contactSettings.whatsappNumber || "");
    const candidates = [];

    const pushCandidate = (url, mode) => {
      const safeUrl = normalizeSafeUrl(url);
      if (!safeUrl) return;
      if (candidates.some((entry) => entry.url === safeUrl)) return;
      candidates.push({ url: safeUrl, mode });
    };

    if (safeNumber) {
      messageVariants.forEach((variant) => {
        const message = buildWhatsAppOrderMessage(order, { variant });
        if (!isMobile) pushCandidate(buildWhatsAppApiSendLink(safeNumber, message), `api-${variant}`);
        pushCandidate(buildWhatsAppLink(safeNumber, message), `number-${variant}`);
        if (!isMobile) pushCandidate(buildWhatsAppWebSendLink(safeNumber, message), `web-${variant}`);
      });
    }
    if (safeLink) {
      messageVariants.forEach((variant) => {
        const message = buildWhatsAppOrderMessage(order, { variant });
        pushCandidate(buildWhatsAppLinkFromBase(safeLink, message), `link-${variant}`);
      });
    }
    pushCandidate(safeServerUrl, "server");

    const fitting = candidates.find((entry) => entry.url.length <= WHATSAPP_URL_MAX_LENGTH);
    if (fitting) return fitting;

    const sortedByLength = [...candidates].sort((left, right) => left.url.length - right.url.length);
    return sortedByLength[0] || { url: "", mode: "none" };
  };

  const buildWhatsAppOrderFollowupMessage = (order) => {
    const normalizedStatus = normalizeOrderStatusForOrder(order?.status, order?.deliveryType);
    const deliveryMode = order?.deliveryType === "delivery" ? "Envío a domicilio" : "Retiro en local";
    const statusSummary = normalizedStatus === "Listo para retiro"
      ? "Listo para retiro"
      : (normalizedStatus === "Enviado" ? "Enviado" : normalizedStatus);
    return [
      `*CONSULTA DE PEDIDO · ADRIEGO STORE*`,
      `*Código:* ${order?.code || ""}`,
      `━━━━━━━━━━━━━━━━━━━━`,
      `• *Cliente:* ${order?.customerName || "Cliente"}`,
      `• *Estado:* ${statusSummary}`,
      `• *Entrega:* ${deliveryMode}`,
      `• *Total:* ${currency(order?.total ?? order?.subtotal ?? 0)}`,
      `━━━━━━━━━━━━━━━━━━━━`,
      order?.deliveryType === "delivery"
        ? "_Hola, deseo consultar el estado de la entrega a mi domicilio._"
        : "_Hola, deseo coordinar el retiro de mi pedido en el local._",
    ].filter(Boolean).join("\n");
  };

  const buildWhatsAppOrderFollowupUrl = (order, options = {}) => {
    const isMobile = Boolean(options.mobile);
    const safeNumber = normalizeWhatsAppInternationalNumber(contactSettings.whatsappNumber || "");
    const safeLink = normalizeSafeUrl(contactSettings.whatsappLink || "");
    const message = buildWhatsAppOrderFollowupMessage(order);

    if (safeNumber) {
      if (!isMobile) {
        return (
          buildWhatsAppApiSendLink(safeNumber, message)
          || buildWhatsAppLink(safeNumber, message)
          || buildWhatsAppWebSendLink(safeNumber, message)
        );
      }
      return buildWhatsAppLink(safeNumber, message) || buildWhatsAppApiSendLink(safeNumber, message);
    }
    if (safeLink) return buildWhatsAppLinkFromBase(safeLink, message) || safeLink;
    return "";
  };

  const handleSelection = (productId, field, value) => {
    const product = getCartStockProduct(productsById.get(productId));
    setSelections((previous) => {
      const current = previous[productId] || {};
      if (!product) {
        return {
          ...previous,
          [productId]: {
            ...current,
            [field]: value,
          },
        };
      }

      if (field === "color") {
        const fallbackSelection = getSelectionForColor(product, {
          color: value,
          size: current.size,
        });
        const nextSizes = getSizesForColor(product, fallbackSelection.color);
        const currentSizeStock = current.size ? getStockForVariant(product, fallbackSelection.color, current.size) : 0;
        return {
          ...previous,
          [productId]: {
            color: fallbackSelection.color,
            size: currentSizeStock > 0 && nextSizes.includes(current.size)
              ? current.size
              : (fallbackSelection.size || nextSizes[0] || product.sizes[0]),
            source: "user",
          },
        };
      }

      return {
        ...previous,
        [productId]: {
          ...current,
          [field]: value,
          source: "user",
        },
      };
    });
  };

  const clearCartState = () => {
    setCart([]);
    removeStorage(STORAGE_KEYS.cart);
    closeCartPage({ force: true });
  };

  const openProductDetail = (product, selectionOverride = null, options = {}) => {
    if (!product) return;
    if (!isAdmin && product.isPublic === false) {
      showToastMessage("Esta prenda ya no está disponible.", "info");
      return;
    }
    rememberRecentlyViewedProduct(product.id);
    if (!options?.fromCartEdit) {
      setEditingCartItemKey(null);
    }
    const preferredInput = selectionOverride || selections[product.id] || {};
    const preferred = selectionOverride
      ? preserveCartSelection(getCartStockProduct(product), preferredInput, getFallbackSelection)
      : getFallbackSelection(getCartStockProduct(product), preferredInput);
    trackAnalyticsEvent("product_opened", {
      product_id: String(product.id || ""),
      slug: String(product.slug || product.id || ""),
      category: String(product.category || ""),
      price: Number(product.price || 0),
      has_offer: Boolean(product.offerEnabled),
      discount_percentage: discountPercent(product.price, product.oldPrice),
      source: String(options.source || "catalog"),
    });

    setSelections((previous) => ({
      ...previous,
      [product.id]: {
        color: preferred.color,
        size: preferred.size,
        ...(selectionOverride ? { source: "user" } : {}),
      },
    }));

    setShowCartSummary(false);
    setShowFavoritesPanel(false);
    const productSlug = slugify(product.slug || product.name || product.id || "");
    if (productSlug && options.syncRoute !== false && typeof window !== "undefined") {
      const nextPath = `/producto/${encodeURIComponent(productSlug)}`;
      if (window.location.pathname !== nextPath) {
        if (window.location.pathname === "/") {
          window.history.replaceState({
            ...(window.history.state || {}),
            [CATALOG_SCROLL_HISTORY_KEY]: Math.max(0, window.scrollY || 0),
          }, document.title, window.location.href);
        }
        window.history.pushState({ ...(window.history.state || {}), [PRODUCT_PAGE_HISTORY_KEY]: true, [PRODUCT_DEPTH_HISTORY_KEY]: 1 }, document.title, nextPath);
        setPathname(nextPath);
      }
    }
    window.setTimeout(() => {
      setSelectedProduct(product);
    }, 150);
  };

  const closeProductModal = ({ returnToCart = false } = {}) => {
    const wasEditingCartItem = Boolean(editingCartItemKey);
    if (returnToCart && wasEditingCartItem && typeof window !== "undefined" && window.history.state?.[PRODUCT_PAGE_HISTORY_KEY] && window.history.state?.[CART_PAGE_HISTORY_KEY]) {
      setSelectedProduct(null);
      setEditingCartItemKey(null);
      window.history.back();
      return;
    }
    if (typeof window !== "undefined" && /^\/producto\/[^/]+\/?$/.test(window.location.pathname)) {
      window.history.replaceState({}, document.title, "/");
      setPathname("/");
    } else if (typeof window !== "undefined") {
      setPathname(window.location.pathname || "/");
    }
    setSelectedProduct(null);
    setEditingCartItemKey(null);
    if (returnToCart && wasEditingCartItem) {
      openCartPage();
    }
  };

  const browseCatalogFromModal = () => {
    setShowCartSummary(false);
    setShowFavoritesPanel(false);
    if (typeof window === "undefined") return;
    if (window.location.pathname !== "/") {
      window.history.replaceState({}, document.title, "/");
      setPathname("/");
    }
    // The page is still scroll-locked by the closing window on this frame.
    window.setTimeout(() => {
      document.getElementById("coleccion")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
  };

  const scrollToSection = (sectionId) => {
    if (typeof document === "undefined") return;
    const scroll = () => document.getElementById(sectionId)?.scrollIntoView({ behavior: "smooth", block: "start" });
    // These sections only exist on the home page.
    if (!LEGAL_ROUTE_TO_TAB[window.location.pathname]) {
      scroll();
      return;
    }
    window.history.pushState({ adriegoNavigation: true }, document.title, "/");
    setPathname("/");
    window.setTimeout(scroll, 60);
  };

  const handlePolicyPageAnchor = (event) => {
    const anchor = event.target.closest?.('a[href^="#"]');
    if (!anchor || anchor.hash === "#legal-content") return;
    event.preventDefault();
    scrollToSection(anchor.hash.slice(1));
  };

  const addToCart = (product, animationMeta = null, selectionOverride = null) => {
    if (checkoutBusyRef.current) return false;
    product = getCartStockProduct(productsById.get(normalizeEntityId(product.id)) || product);
    if (!isAdmin && product?.isPublic === false) {
      showToastMessage("Esta prenda ya no está disponible.", "info");
      return false;
    }
    const preferredSelection = selectionOverride || selections[product.id] || {};
    const selection = preserveCartSelection(product, preferredSelection, getFallbackSelection);
    if ((selections[product.id]?.color !== selection.color || selections[product.id]?.size !== selection.size) && selection.availableStock > 0) {
      setSelections((previous) => ({
        ...previous,
        [product.id]: { color: selection.color, size: selection.size, source: "user" },
      }));
    }
    const key = `${product.id}-${selection.color}-${selection.size}`;
    const chosenImage = getCurrentImageForProduct(product, selection.color);
    const availableStock = selection.availableStock;
    const requestedQuantity = Math.min(10, Math.max(1, Math.floor(Number(selectionOverride?.quantity) || 1)));
    let cartWasUpdated = false;
    let addedQuantity = 0;

    if (!editingCartItemKey) {
      const knownExistingItem = cart.find((item) => item.key === key);
      if (availableStock <= 0) {
        showToastMessage("Esa talla está agotada por ahora.", "error");
        return false;
      }
      if (knownExistingItem && knownExistingItem.quantity >= availableStock) {
        showToastMessage("Ya alcanzaste el stock disponible para esa talla.", "warning");
        return false;
      }
    }

    const buildNextCart = (previous) => {
      if (editingCartItemKey) {
        const editingItem = previous.find((item) => item.key === editingCartItemKey);
        if (!editingItem) {
          showToastMessage("No pudimos encontrar el item que estabas editando.", "error");
          return previous;
        }

        if (availableStock <= 0) {
          showToastMessage("Esa talla está agotada por ahora.", "error");
          return previous;
        }

        const adjustedQuantity = Math.min(requestedQuantity, availableStock);

        if (key === editingItem.key) {
          if (adjustedQuantity < requestedQuantity) {
            showToastMessage(`Stock limitado para esa variante. Ajustamos a ${adjustedQuantity} unidad(es).`, "warning");
          } else {
            showToastMessage("Cambios guardados en tu carrito.", "success");
          }
          cartWasUpdated = true;
          return previous.map((item) => (
            item.key === editingItem.key
              ? {
                  ...item,
                  id: product.id,
                  name: product.name,
                  price: product.price,
                  image: chosenImage,
                  color: selection.color,
                  size: selection.size,
                  quantity: adjustedQuantity,
                }
              : item
          ));
        }

        const withoutEditing = previous.filter((item) => item.key !== editingItem.key);
        const duplicate = withoutEditing.find((item) => item.key === key);

        if (duplicate) {
          const mergedDesired = duplicate.quantity + adjustedQuantity;
          const mergedQuantity = Math.min(mergedDesired, availableStock, 10);
          if (mergedQuantity < mergedDesired) {
            showToastMessage(`Se fusiono con un item existente y se ajusto a ${mergedQuantity} unidad(es) por stock.`, "warning");
          } else {
            showToastMessage("Cambios guardados y productos fusionados en tu carrito.", "success");
          }
          cartWasUpdated = true;
          return withoutEditing.map((item) => (
            item.key === key
              ? {
                  ...item,
                  id: product.id,
                  name: product.name,
                  price: product.price,
                  image: chosenImage,
                  color: selection.color,
                  size: selection.size,
                  quantity: mergedQuantity,
                }
              : item
          ));
        }

        if (adjustedQuantity < requestedQuantity) {
          showToastMessage(`Stock limitado para esa variante. Ajustamos a ${adjustedQuantity} unidad(es).`, "warning");
        } else {
          showToastMessage("Cambios guardados en tu carrito.", "success");
        }
        cartWasUpdated = true;

        return [
          ...withoutEditing,
          {
            ...editingItem,
            key,
            id: product.id,
            name: product.name,
            price: product.price,
            image: chosenImage,
            color: selection.color,
            size: selection.size,
            quantity: adjustedQuantity,
          },
        ];
      }

      const existing = previous.find((item) => item.key === key);
      if (existing) {
        const quantityToAdd = Math.min(requestedQuantity, Math.max(0, Math.min(10, availableStock) - existing.quantity));
        if (quantityToAdd <= 0) {
          showToastMessage("Ya alcanzaste el stock disponible para esa talla.", "warning");
          return previous;
        }
        showToastMessage({
          title: "Carrito actualizado",
          message: quantityToAdd < requestedQuantity
            ? `${product.name}: agregamos las últimas ${quantityToAdd} unidad${quantityToAdd === 1 ? "" : "es"} disponibles.`
            : product.name,
          tone: quantityToAdd < requestedQuantity ? "warning" : "success",
          kind: "cart",
          action: "cart",
        });
        cartWasUpdated = true;
        addedQuantity = quantityToAdd;
        return previous.map((item) => item.key === key ? { ...item, quantity: item.quantity + quantityToAdd } : item);
      }
      if (availableStock <= 0) {
        showToastMessage("Esa talla está agotada por ahora.", "error");
        return previous;
      }
      const quantityToAdd = Math.min(requestedQuantity, availableStock);
      showToastMessage({
        title: "Añadido al carrito",
        message: quantityToAdd < requestedQuantity
          ? `${product.name}: agregamos las últimas ${quantityToAdd} unidad${quantityToAdd === 1 ? "" : "es"} disponibles.`
          : product.name,
        tone: quantityToAdd < requestedQuantity ? "warning" : "success",
        kind: "cart",
        action: "cart",
      });
      cartWasUpdated = true;
      addedQuantity = quantityToAdd;
      return [
        ...previous,
        {
          key,
          id: product.id,
          name: product.name,
          price: product.price,
          image: chosenImage,
          color: selection.color,
          size: selection.size,
          quantity: quantityToAdd,
        },
      ];
    };
    const nextCart = buildNextCart(cart);
    if (!cartWasUpdated) return false;
    setCart(nextCart);
    trackAnalyticsEvent("cart_item_added", {
      product_id: String(product.id || ""),
      variant_size: String(selection.size || ""),
      variant_color: String(selection.color || ""),
      unit_price: Number(product.price || 0),
      quantity: addedQuantity || requestedQuantity,
    });
    triggerFlyToCart({
      sourceElement: animationMeta?.sourceElement,
      image: animationMeta?.image || chosenImage,
    });
    return true;
  };

  const updateQuantity = async (key, delta) => {
    if (checkoutBusyRef.current) return;
    const item = cart.find((entry) => entry.key === key);
    if (!item) return;

    if (item.quantity + delta <= 0) {
      const confirmed = await requestDestructiveConfirmation({
        title: "¿Quitar esta prenda?",
        description: `${item.name}, ${item.color}, talla\u00a0${item.size}.`,
        confirmLabel: "Quitar",
        cancelLabel: "Conservar",
        confirmTone: "danger",
      });
      if (!confirmed) return;
      setCart((previous) => previous.filter((entry) => entry.key !== key));
      showToastMessage("Prenda quitada del carrito.", "success");
      return;
    }

    const product = getCartStockProduct(productsById.get(normalizeEntityId(item.id)));
    const availableStock = getStockForVariant(product, item.color, item.size);
    const nextQuantity = item.quantity + delta;
    if (delta > 0 && nextQuantity > Math.min(10, availableStock)) {
      showToastMessage("Has alcanzado el stock disponible para esta prenda y talla.", "warning");
      return;
    }

    setCart((previous) => previous
      .map((entry) => {
        if (entry.key !== key) return entry;
        const currentNextQuantity = entry.quantity + delta;
        if (delta > 0 && currentNextQuantity > Math.min(10, availableStock)) return entry;
        return { ...entry, quantity: Math.max(1, currentNextQuantity) };
      }));
  };

  const removeItem = async (key) => {
    if (checkoutBusyRef.current) return;
    const item = cart.find((entry) => entry.key === key);
    if (!item) return;

    const confirmed = await requestDestructiveConfirmation({
      title: "¿Quitar esta prenda?",
      description: `${item.name}, ${item.color}, talla\u00a0${item.size}.`,
      confirmLabel: "Quitar",
      cancelLabel: "Conservar",
      confirmTone: "danger",
    });
    if (!confirmed) return;

    setCart((previous) => previous.filter((entry) => entry.key !== key));
    showToastMessage("Prenda quitada del carrito.", "success");
  };

  const handleAuthFieldChange = (field, value) => {
    if (field === "email" && authMode === "reset" && authResetEmailLocked) {
      return;
    }
    let nextValue = value;
    if (field === "phone") {
      nextValue = normalizeUserPhoneNumber(value);
    } else if (field === "email") {
      nextValue = sanitizeLine(value).slice(0, AUTH_FIELD_LIMITS.email);
    } else if (field === "username") {
      nextValue = normalizeUsername(value);
    } else if (field === "name") {
      nextValue = stripDangerousContent(value).replace(/[\r\n\t]+/g, " ").slice(0, AUTH_FIELD_LIMITS.name);
    } else if (field === "resetToken") {
      nextValue = sanitizeLine(value).slice(0, AUTH_FIELD_LIMITS.resetToken);
    } else if (field === "password" || field === "confirmPassword") {
      nextValue = String(value || "").slice(0, AUTH_FIELD_LIMITS.password);
    }
    setAuthForm((previous) => ({ ...previous, [field]: nextValue }));
    if (authError) setAuthError("");
  };

  const openUserAuth = ({
    mode = "login",
    destination = null,
    error = "",
    email = "",
    resetToken = "",
  } = {}) => {
    setAuthResetEmailLocked(false);
    setAuthMode(mode);
    setPostAuthDestination(destination);
    setAuthError(error);
    setAuthBusy(false);
    setAuthPasswordVisible(false);
    setShowProfileModal(false);
    setShowProfileQuickMenu(false);
    setAuthForm((previous) => ({
      ...previous,
      email: email ? normalizeEmail(email).slice(0, AUTH_FIELD_LIMITS.email) : previous.email,
      resetToken: resetToken ? sanitizeLine(resetToken).slice(0, AUTH_FIELD_LIMITS.resetToken) : "",
      password: "",
      confirmPassword: "",
    }));
    setShowUserAuth(true);
  };

  const closeUserAuth = () => {
    setShowUserAuth(false);
    setAuthError("");
    setAuthBusy(false);
    setAuthPasswordVisible(false);
    setAuthResetEmailLocked(false);
    setPostAuthDestination(null);
    setAuthForm((previous) => ({ ...previous, password: "", confirmPassword: "", resetToken: "" }));
    if (!isAdmin && typeof window !== "undefined" && isAdminRoute(window.location.pathname)) {
      window.history.replaceState({}, document.title, "/");
      setPathname("/");
      setShowAdminPanel(false);
    }
  };

  const resetAuthForm = () => {
    setAuthForm({ ...AUTH_FORM_DEFAULTS });
    setAuthBusy(false);
    setAuthPasswordVisible(false);
  };

  const handleCopyOrderCode = async (orderCode) => {
    const copied = await copyTextToClipboard(orderCode);
    showToastMessage(copied ? `Referencia ${orderCode} copiada.` : "No pudimos copiar la referencia.", copied ? "success" : "error");
  };

  const handleOpenOrderWhatsApp = (order) => {
    const normalizedStatus = normalizeOrderStatusForOrder(order?.status, order?.deliveryType);
    if (normalizedStatus !== "Listo para retiro" && normalizedStatus !== "Enviado") {
      showToastMessage("Podrás escribirnos por WhatsApp cuando el pedido esté enviado o listo para retirar.", "info");
      return;
    }

    const targetUrl = buildWhatsAppOrderFollowupUrl(order, { mobile: isMobileViewport });
    if (!targetUrl) {
      showToastMessage("WhatsApp no está disponible en este momento. Escríbenos por otro medio de contacto.", "error");
      return;
    }

    const launchResult = launchWhatsAppUrl(targetUrl, {
      isMobile: isMobileViewport,
      fallbackDelayMs: isMobileViewport ? 1300 : 900,
    });
    if (!launchResult.launched) {
      showToastMessage("No pudimos abrir WhatsApp automáticamente. Inténtalo nuevamente.", "warning");
    }
  };

  const handleUserLogout = async ({ closeMobileNav = false } = {}) => {
    if (checkoutBusyRef.current) {
      showToastMessage("Espera a que termine la confirmación de tu pedido antes de cerrar sesión.", "info");
      return;
    }
    await flushUserStateSync();
    const logoutResult = await logoutUserAccount();
    if (!logoutResult?.ok) {
      showToastMessage("No pudimos cerrar la sesión. Revisa tu conexión e inténtalo nuevamente.", "error");
      return;
    }
    // ASVS V7.4: only terminate local state after the server confirms session invalidation.
    resetUserStateSync();
    pendingGuestStateMergeRef.current = null;
    // ASVS V14.3: remove account-scoped browser data on logout to prevent cross-user disclosure.
    cartRef.current = [];
    favoritesRef.current = [];
    setCart([]);
    setFavorites([]);
    removeStorage(STORAGE_KEYS.cart);
    removeStorage(STORAGE_KEYS.favorites);
    setCurrentUser(null);
    setOrderHistory([]);
    setOrdersLoadState("loading");
    clearActiveCoupon();
    setShowProfileModal(false);
    setShowProfileQuickMenu(false);
    if (closeMobileNav) {
      setShowMobileNav(false);
    }
    showToastMessage("Sesión cerrada.", "success");
  };

  const resetSecurityMetricsData = async () => {
    if (securityMetricsResetBusy) return;
    setSecurityMetricsResetBusy(true);
    const result = await resetSecurityMetricsSnapshot();
    if (!result.ok) {
      const message = result.message || "No pudimos reiniciar las metricas.";
      setSecurityMetricsError(message);
      showToastMessage(message, "error");
      setSecurityMetricsResetBusy(false);
      return;
    }
    await refreshSecurityMetrics({ silent: true });
    setSecurityMetricsError("");
    setSecurityMetricsResetBusy(false);
    showToastMessage("Metricas de seguridad reiniciadas.", "success");
  };

  const handleAdminLogout = async ({ closeMobileNav = false } = {}) => {
    await logoutAdminSession();
    adminTouchWarningShownRef.current = false;
    adminOrdersHydratedRef.current = false;
    knownAdminOrderIdsRef.current = new Set();
    setAdminSession(null);
    setCoupons([]);
    setOrderHistory([]);
    setOrdersLoadState("loading");
    setAdminUsers([]);
    setAdminUsersError("");
    setAdminUsersSearch("");
    setAdminUsersUpdatedAt("");
    setSecurityMetrics(null);
    setSecurityMetricsError("");
    setSecurityMetricsUpdatedAt("");
    setOrderLiveAlert(null);
    setContactSyncFeedback(null);
    closeAdminPanel();
    setSelectedProduct(null);
    setEditorMessage("Sesión de administración cerrada.");
    setEditorError("");
    if (closeMobileNav) {
      setShowMobileNav(false);
    }
    showToastMessage("Sesión administrativa cerrada.", "success");
  };

  const openAdminPanel = async ({ closeMobileNav = false } = {}) => {
    const result = await touchAdminSession();
    if (result.ok && result.isAdmin && result.session) {
      adminTouchWarningShownRef.current = false;
      setAdminSession({
        username: result.session.username,
        expiresAt: Number(result.session.expiresAt) || 0,
        issuedAt: Number(result.session.issuedAt) || Date.now(),
      });
      const catalogResult = await getCatalogState({ admin: true, preferCache: true, force: false });
      if (catalogResult.ok && catalogResult.data) {
        applyCatalogStateFromServer(catalogResult.data);
        setCatalogReady(true);
      }
      await refreshSecurityMetrics({ silent: true, preferCache: true });
      await refreshAdminUsers({ silent: true, preferCache: true });
      await refreshOrdersFromServer({ silent: true, preferCache: true, notifyAdminOnNew: false });
      setOrderLiveAlert(null);
      setShowAdminPanel(true);
      setAdminTab("resumen");
      if (typeof window !== "undefined") {
        window.history.pushState({ [ADMIN_WORKSPACE_HISTORY_KEY]: true }, document.title, "/admin/hoy");
        setPathname("/admin/hoy");
      }
      if (closeMobileNav) {
        setShowMobileNav(false);
      }
      return;
    }
    setAdminSession(null);
    closeAdminPanel();
    if (closeMobileNav) {
      setShowMobileNav(false);
    }
    showToastMessage("La sesión administrativa expiró. Inicia sesión nuevamente.", "error");
  };

  const resetAddressBookEditor = () => {
    setAddressBookEditingId("");
    setAddressBookDraft({
      label: "",
      fullName: "",
      idNumber: "",
      address: "",
      city: "",
      reference: "",
      phone: "",
      isDefault: false,
    });
  };

  const openProfileModal = (section = "datos") => {
    if (!currentUser?.id) {
      openUserAuth({ mode: "login" });
      return;
    }
    const normalizedAddressBook = normalizeAddressBook(currentUser.addressBook);
    const defaultAddress = getDefaultAddressBookEntry(normalizedAddressBook);
    const safeSection = section === "password" || section === "direccion" ? section : "datos";
    setProfileDraft({
      name: sanitizeLine(currentUser.name || ""),
      lastName: sanitizeLine(currentUser.lastName || ""),
      idNumber: sanitizeLine(currentUser.idNumber || ""),
      phone: normalizeUserPhoneNumber(currentUser.phone || ""),
      email: normalizeEmail(currentUser.email || ""),
      shippingAddress: sanitizeParagraph(defaultAddress?.address || currentUser.shippingAddress || ""),
      addressBook: normalizedAddressBook,
    });
    resetAddressBookEditor();
    setPasswordDraft({ currentPassword: "", newPassword: "", confirmPassword: "" });
    setProfileFeedback(null);
    setPasswordFeedback(null);
    setProfileModalSection(safeSection);
    setShowProfileQuickMenu(false);
    setShowProfileModal(true);
  };

  const openProfileQuickMenu = (event = null) => {
    if (!currentUser?.id) {
      openUserAuth({ mode: "login" });
      return;
    }
    const menuWidth = 232;
    const menuHeight = 212;
    const margin = 10;

    const viewportWidth = typeof window !== "undefined" ? window.innerWidth : 360;
    const viewportHeight = typeof window !== "undefined" ? window.innerHeight : 640;

    const triggerRect = event?.currentTarget?.getBoundingClientRect?.();
    const proposedLeft = triggerRect ? (triggerRect.right - menuWidth) : (viewportWidth - menuWidth - margin);
    const proposedTop = triggerRect ? (triggerRect.bottom + 8) : 86;

    const nextLeft = Math.max(margin, Math.min(proposedLeft, viewportWidth - menuWidth - margin));
    const nextTop = Math.max(66, Math.min(proposedTop, viewportHeight - menuHeight - margin));

    setProfileQuickMenuPosition({ top: nextTop, left: nextLeft });
    setShowProfileQuickMenu(true);
  };

  const openProfileActionFromMenu = (section) => {
    setShowProfileQuickMenu(false);
    openProfileModal(section);
  };

  const openOrdersFromProfileMenu = () => {
    openOrdersPage();
  };

  const handleProfileFieldChange = (field, value) => {
    setProfileDraft((previous) => ({
      ...previous,
      [field]: field === "phone"
        ? normalizeUserPhoneNumber(value)
        : field === "idNumber"
          ? String(value || "").replace(/\D/g, "").slice(0, 13)
          : stripDangerousContent(value).replace(/[\r\n\t]+/g, " "),
    }));
  };

  const handleAddressBookDraftFieldChange = (field, value) => {
    setAddressBookDraft((previous) => ({
      ...previous,
      [field]: field === "isDefault"
        ? Boolean(value)
        : field === "phone"
          ? normalizeUserPhoneNumber(value)
          : field === "idNumber"
            ? String(value || "").replace(/\D/g, "").slice(0, 13)
            : stripDangerousContent(value).replace(/[\r\n\t]+/g, " "),
    }));
  };

  const syncAddressBookForCurrentUser = async (nextBook = [], options = {}) => {
    if (!currentUser?.id) {
      return { ok: false, message: "Inicia sesión para actualizar tus direcciones." };
    }

    const normalizedAddressBook = normalizeAddressBook(nextBook);
    const defaultAddress = getDefaultAddressBookEntry(normalizedAddressBook);
    const effectiveIdNumber = sanitizeLine(defaultAddress?.idNumber || currentUser.idNumber || profileDraft.idNumber || "");
    const effectivePhone = normalizeUserPhoneNumber(defaultAddress?.phone || currentUser.phone || profileDraft.phone || "");

    const response = await updateUserProfile({
      name: sanitizeLine(currentUser.name || ""),
      lastName: sanitizeLine(currentUser.lastName || ""),
      idNumber: effectiveIdNumber,
      phone: effectivePhone,
      email: normalizeEmail(currentUser.email || ""),
      shippingAddress: sanitizeParagraph(defaultAddress?.address || ""),
      addressBook: normalizedAddressBook,
    });

    if (!response.ok || !response.user) {
      const errorMessage = options.errorMessage || "No pudimos guardar tus direcciones. Inténtalo nuevamente.";
      if (!options.silent) {
        setProfileFeedback({ tone: "error", message: errorMessage });
      }
      return { ok: false, message: errorMessage };
    }

    const nextAddressBook = normalizeAddressBook(response.user.addressBook);
    const nextDefaultAddress = getDefaultAddressBookEntry(nextAddressBook);
    const nextUser = {
      ...response.user,
      idNumber: sanitizeLine(response.user.idNumber || effectiveIdNumber),
      phone: normalizeUserPhoneNumber(response.user.phone || effectivePhone),
      shippingAddress: sanitizeParagraph(response.user.shippingAddress || nextDefaultAddress?.address || ""),
      addressBook: nextAddressBook,
    };
    setCurrentUser(nextUser);
    setProfileDraft((previous) => ({
      ...previous,
      idNumber: nextUser.idNumber,
      phone: nextUser.phone,
      shippingAddress: nextUser.shippingAddress,
      addressBook: nextAddressBook,
    }));

    if (options.successMessage) {
      setProfileFeedback({ tone: "success", message: options.successMessage });
    }

    return {
      ok: true,
      user: nextUser,
      addressBook: nextAddressBook,
      defaultAddress: nextDefaultAddress,
    };
  };

  const handleSelectAddressBookEntry = async (entryId) => {
    const normalizedEntryId = normalizeEntityId(entryId);
    if (!normalizedEntryId) return;
    const currentBook = normalizeAddressBook(profileDraft.addressBook);
    const selectedEntry = currentBook.find((entry) => String(entry.id) === normalizedEntryId);
    if (!selectedEntry) return;
    const nextBook = currentBook.map((entry) => ({
      ...entry,
      isDefault: String(entry.id) === normalizedEntryId,
    }));
    setProfileDraft((previous) => ({
      ...previous,
      shippingAddress: selectedEntry.address || previous.shippingAddress,
      addressBook: nextBook,
    }));
    await syncAddressBookForCurrentUser(nextBook, {
      successMessage: "Dirección principal actualizada.",
      errorMessage: "No pudimos actualizar la dirección principal.",
    });
  };

  const handleEditAddressBookEntry = (entryId) => {
    const normalizedEntryId = normalizeEntityId(entryId);
    if (!normalizedEntryId) return;
    const targetEntry = (profileDraft.addressBook || []).find((entry) => String(entry.id) === normalizedEntryId);
    if (!targetEntry) return;
    setAddressBookEditingId(normalizedEntryId);
    setAddressBookDraft({
      label: sanitizeLine(targetEntry.label || ""),
      fullName: sanitizeLine(targetEntry.fullName || targetEntry.recipientName || ""),
      idNumber: sanitizeLine(targetEntry.idNumber || ""),
      address: sanitizeParagraph(targetEntry.address || ""),
      city: sanitizeLine(targetEntry.city || ""),
      reference: sanitizeParagraph(targetEntry.reference || ""),
      phone: normalizeUserPhoneNumber(targetEntry.phone || ""),
      isDefault: Boolean(targetEntry.isDefault),
    });
  };

  const handleDeleteAddressBookEntry = async (entryId) => {
    const normalizedEntryId = normalizeEntityId(entryId);
    if (!normalizedEntryId) return;
    const nextBook = normalizeAddressBook(
      (profileDraft.addressBook || []).filter((entry) => String(entry.id) !== normalizedEntryId),
    );
    setProfileDraft((previous) => ({
      ...previous,
      addressBook: nextBook,
      shippingAddress: sanitizeParagraph(getDefaultAddressBookEntry(nextBook)?.address || ""),
    }));
    if (String(addressBookEditingId || "") === normalizedEntryId) {
      resetAddressBookEditor();
    }
    await syncAddressBookForCurrentUser(nextBook, {
      successMessage: "Dirección eliminada de tu libreta.",
      errorMessage: "No pudimos eliminar la dirección en este momento.",
    });
  };

  const handleSaveAddressBookEntry = async () => {
    const normalizedEntry = normalizeAddressBookEntry({
      ...addressBookDraft,
      fullName: sanitizeLine(addressBookDraft.fullName || profileDraft.name || currentUser?.name || ""),
      idNumber: sanitizeLine(addressBookDraft.idNumber || profileDraft.idNumber || currentUser?.idNumber || ""),
      phone: normalizeUserPhoneNumber(addressBookDraft.phone || profileDraft.phone || currentUser?.phone || ""),
      id: addressBookEditingId || createUid(),
    });
    if (!normalizedEntry || !normalizedEntry.address) {
      setProfileFeedback({ tone: "error", message: "Ingresa una dirección válida para guardarla." });
      return { ok: false };
    }
    if (!normalizedEntry.city) {
      setProfileFeedback({ tone: "error", message: "Ingresa la ciudad para esta dirección." });
      return { ok: false };
    }
    if (!normalizedEntry.phone || normalizedEntry.phone.length !== AUTH_FIELD_LIMITS.phone) {
      setProfileFeedback({ tone: "error", message: "Ingresa un número de teléfono de 10 dígitos obligatorio." });
      return { ok: false };
    }

    const currentBook = normalizeAddressBook(profileDraft.addressBook);
    const isEditing = Boolean(addressBookEditingId);
    const mergedBook = isEditing
      ? currentBook.map((entry) => (String(entry.id) === String(addressBookEditingId) ? normalizedEntry : entry))
      : [normalizedEntry, ...currentBook];
    const trimmedBook = mergedBook.slice(0, MAX_ADDRESS_BOOK_ENTRIES);
    const nextBook = normalizeAddressBook(trimmedBook.map((entry) => ({
      ...entry,
      isDefault: normalizedEntry.isDefault
        ? String(entry.id) === String(normalizedEntry.id)
        : entry.isDefault,
    })));

    setProfileDraft((previous) => ({
      ...previous,
      shippingAddress: sanitizeParagraph(getDefaultAddressBookEntry(nextBook)?.address || previous.shippingAddress),
      addressBook: nextBook,
    }));

    const syncResult = await syncAddressBookForCurrentUser(nextBook, {
      successMessage: addressBookEditingId ? "Dirección actualizada." : "Dirección guardada.",
      errorMessage: "No pudimos guardar la dirección.",
    });
    if (syncResult.ok) {
      resetAddressBookEditor();
    }
    return syncResult;
  };

  const handleSaveProfile = async () => {
    if (!currentUser?.id) return;
    const email = normalizeEmail(profileDraft.email);
    const name = sanitizeLine(profileDraft.name);
    const lastName = sanitizeLine(profileDraft.lastName);
    const idNumber = sanitizeLine(profileDraft.idNumber || "");
    const phone = normalizeUserPhoneNumber(profileDraft.phone);
    const baseAddressBook = normalizeAddressBook(profileDraft.addressBook);
    const addressBook = baseAddressBook.map((entry, index) => {
      if (entry.isDefault || (index === 0 && !baseAddressBook.some((e) => e.isDefault))) {
        return {
          ...entry,
          fullName: entry.fullName || [name, lastName].filter(Boolean).join(" ").trim() || name,
          idNumber: idNumber || entry.idNumber || "",
          phone: phone || entry.phone || "",
        };
      }
      return entry;
    });
    const shippingAddress = sanitizeParagraph(getDefaultAddressBookEntry(addressBook)?.address || profileDraft.shippingAddress || "");

    if (!name) {
      setProfileFeedback({ tone: "error", message: "Ingresa tu nombre." });
      return;
    }
    if (!isValidEmail(email)) {
      setProfileFeedback({ tone: "error", message: "Ingresa un correo electrónico válido." });
      return;
    }
    if (phone && phone.length !== AUTH_FIELD_LIMITS.phone) {
      setProfileFeedback({ tone: "error", message: "El teléfono debe tener 10 dígitos." });
      return;
    }

    const response = await updateUserProfile({
      name,
      lastName,
      idNumber,
      phone,
      email,
      shippingAddress,
      addressBook,
    });
    if (!response.ok) {
      setProfileFeedback({ tone: "error", message: response.message || "No pudimos actualizar el perfil." });
      return;
    }
    if (response.user) {
      const normalizedResponseAddressBook = normalizeAddressBook(response.user.addressBook);
      const normalizedResponseDefaultAddress = getDefaultAddressBookEntry(normalizedResponseAddressBook);
      setCurrentUser({
        ...response.user,
        shippingAddress: sanitizeParagraph(response.user.shippingAddress || normalizedResponseDefaultAddress?.address || ""),
        addressBook: normalizedResponseAddressBook,
      });
      setProfileDraft({
        name: sanitizeLine(response.user.name || ""),
        lastName: sanitizeLine(response.user.lastName || ""),
        idNumber: sanitizeLine(response.user.idNumber || idNumber),
        phone: normalizeUserPhoneNumber(response.user.phone || ""),
        email: normalizeEmail(response.user.email || ""),
        shippingAddress: sanitizeParagraph(response.user.shippingAddress || normalizedResponseDefaultAddress?.address || ""),
        addressBook: normalizedResponseAddressBook,
      });
    }
    setProfileFeedback({ tone: "success", message: "Datos personales actualizados correctamente." });
    showToastMessage("Datos personales actualizados.", "success");
  };

  const saveCheckoutAddressToBook = async (payload = {}) => {
    if (!currentUser?.id) {
      return { ok: false, message: "Inicia sesión para guardar direcciones." };
    }

    const currentBook = normalizeAddressBook(currentUser.addressBook);
    const existingIndex = currentBook.findIndex((entry) => (
      (payload.id && String(entry.id) === String(payload.id)) || isSameAddressBookEntry(entry, payload)
    ));

    const normalizedEntry = normalizeAddressBookEntry({
      id: existingIndex >= 0 ? currentBook[existingIndex].id : (payload.id || createUid()),
      label: payload.label || (existingIndex >= 0 ? currentBook[existingIndex].label : "Entrega"),
      fullName: payload.fullName || currentUser.name || "",
      idNumber: payload.idNumber || currentUser.idNumber || "",
      address: payload.address,
      city: payload.city,
      reference: payload.reference,
      phone: payload.phone,
      isDefault: existingIndex >= 0 ? currentBook[existingIndex].isDefault : Boolean(payload.isDefault),
    });

    if (!normalizedEntry || !normalizedEntry.address) {
      return { ok: false, message: "Ingresa una dirección válida para guardarla." };
    }

    let nextBook;
    if (existingIndex >= 0) {
      nextBook = currentBook.map((entry, idx) => (idx === existingIndex ? normalizedEntry : entry));
    } else {
      nextBook = [normalizedEntry, ...currentBook].slice(0, MAX_ADDRESS_BOOK_ENTRIES);
      if (!currentBook.length || normalizedEntry.isDefault) {
        nextBook = nextBook.map((entry) => ({
          ...entry,
          isDefault: String(entry.id) === String(normalizedEntry.id),
        }));
      }
    }
    nextBook = normalizeAddressBook(nextBook);

    const syncResult = await syncAddressBookForCurrentUser(nextBook, {
      silent: true,
      errorMessage: "No pudimos guardar la dirección.",
    });
    if (!syncResult.ok) {
      return { ok: false, message: syncResult.message || "No pudimos guardar la dirección." };
    }

    const syncedBook = normalizeAddressBook(syncResult.addressBook);
    const syncedMatch = syncedBook.find((entry) => isSameAddressBookEntry(entry, normalizedEntry));
    return {
      ok: true,
      savedEntryId: String(syncedMatch?.id || normalizedEntry.id || ""),
      addressBook: syncedBook,
    };
  };

  const handlePasswordFieldChange = (field, value) => {
    setPasswordDraft((previous) => ({ ...previous, [field]: value }));
  };

  const handleChangePassword = async () => {
    if (!currentUser?.id) return;
    const currentPassword = String(passwordDraft.currentPassword || "").trim();
    const newPassword = String(passwordDraft.newPassword || "").trim();
    const confirmPassword = String(passwordDraft.confirmPassword || "").trim();

    if (!currentPassword || !newPassword || !confirmPassword) {
      setPasswordFeedback({ tone: "error", message: "Completa todos los campos de contraseña." });
      return;
    }
    if (!hasStrongPassword(newPassword)) {
      setPasswordFeedback({ tone: "error", message: `La nueva contraseña debe tener mínimo ${PASSWORD_SECURITY.minLength} caracteres con letras y números.` });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordFeedback({ tone: "error", message: "La confirmación no coincide con la nueva contraseña." });
      return;
    }

    const response = await changeUserPassword({
      currentPassword,
      newPassword,
      confirmPassword,
    });
    if (!response.ok) {
      setPasswordFeedback({ tone: "error", message: response.message || "No pudimos actualizar la contraseña." });
      return;
    }

    setPasswordDraft({ currentPassword: "", newPassword: "", confirmPassword: "" });
    setPasswordFeedback({ tone: "success", message: "Contraseña actualizada correctamente." });
    showToastMessage("Contraseña actualizada.", "success");
  };

  const handleCouponDraftFieldChange = (field, value) => {
    setCouponDraft((previous) => ({ ...previous, [field]: value }));
  };

  const toggleCouponDraftProduct = (productId) => {
    setCouponDraft((previous) => {
      const selectedIds = new Set(previous.excludedProductIds || []);
      if (selectedIds.has(productId)) {
        selectedIds.delete(productId);
      } else {
        selectedIds.add(productId);
      }
      return {
        ...previous,
        excludedProductIds: [...selectedIds],
      };
    });
  };

  const toggleCouponDraftProductType = (productTypeName) => {
    const normalizedType = normalizeOptionLabel(productTypeName);
    if (!normalizedType) return;

    setCouponDraft((previous) => {
      const currentTypes = splitFilterTagsText(previous.excludedProductTypesText || "");
      const exists = currentTypes.some((entry) => entry.toLowerCase() === normalizedType.toLowerCase());
      const nextTypes = exists
        ? currentTypes.filter((entry) => entry.toLowerCase() !== normalizedType.toLowerCase())
        : [...currentTypes, normalizedType];

      return {
        ...previous,
        excludedProductTypesText: nextTypes.join(", "),
      };
    });
  };

  const resetCouponDraft = () => {
    setCouponDraft(createEmptyCouponDraft());
    setCouponEditorMessage("");
    setCouponEditorError("");
  };

  const startEditingCoupon = (coupon) => {
    setCouponDraft(couponToDraft(coupon));
    setCouponEditorMessage("");
    setCouponEditorError("");
    setAdminTab("cupones");
  };

  const saveCoupon = async () => {
    if (couponSaveBusyRef.current) return;
    const previousCoupons = couponsRef.current;
    const previousCouponDraft = couponDraft;
    const existingCoupon = previousCoupons.find((coupon) => coupon.id === couponDraft.id);
    const parsed = parseCouponDraft(couponDraft);
    if (parsed.error || !parsed.value) {
      setCouponEditorMessage("");
      setCouponEditorError(parsed.error || "No pudimos guardar el cupón.");
      return;
    }
    const normalized = {
      ...parsed.value,
      usageTotal: existingCoupon ? Number(existingCoupon.usageTotal) || 0 : Number(parsed.value.usageTotal) || 0,
      usageByUser: existingCoupon ? { ...(existingCoupon.usageByUser || {}) } : { ...(parsed.value.usageByUser || {}) },
      createdAt: existingCoupon?.createdAt || parsed.value.createdAt || new Date().toISOString(),
    };

    const duplicated = previousCoupons.some((coupon) => (
      coupon.id !== normalized.id && normalizeCode(coupon.code) === normalizeCode(normalized.code)
    ));
    if (duplicated) {
      setCouponEditorMessage("");
      setCouponEditorError("Ya existe un cupón con ese código.");
      return;
    }

    const nextCoupons = (() => {
      const exists = previousCoupons.some((coupon) => coupon.id === normalized.id);
      if (exists) {
        return previousCoupons.map((coupon) => (coupon.id === normalized.id ? { ...coupon, ...normalized, updatedAt: new Date().toISOString() } : coupon));
      }
      return [{ ...normalized, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }, ...previousCoupons];
    })();
    couponSaveBusyRef.current = true;
    setCouponSaveBusy(true);
    setCoupons(nextCoupons);
    couponsRef.current = nextCoupons;
    setCouponEditorError("");
    setCouponEditorMessage(`Guardando cupón ${normalized.code}...`);

    try {
      const syncResult = await syncCatalogSnapshot({
        coupons: nextCoupons,
      }, { silent: true });
      if (!syncResult.ok) {
        setCoupons(previousCoupons);
        couponsRef.current = previousCoupons;
        setCouponDraft(previousCouponDraft);
        setCouponEditorMessage("");
        setCouponEditorError(syncResult.message || "No pudimos guardar el cupón. Conservamos el formulario para que puedas reintentar.");
        return { ok: false };
      }
      const persistedCoupons = Array.isArray(syncResult.data?.coupons)
        ? normalizeCouponList(syncResult.data.coupons)
        : null;
      const persistedCoupon = persistedCoupons?.find((coupon) => String(coupon.id) === String(normalized.id));
      if (!persistedCoupon || persistedCoupon.code !== normalized.code
        || persistedCoupon.active !== normalized.active
        || persistedCoupon.discountType !== normalized.discountType
        || persistedCoupon.discountValue !== normalized.discountValue) {
        const confirmedCoupons = persistedCoupons || previousCoupons;
        setCoupons(confirmedCoupons);
        couponsRef.current = confirmedCoupons;
        setCouponDraft(previousCouponDraft);
        setCouponEditorMessage("");
        setCouponEditorError("El servidor no confirmó el cupón. Revisa el listado antes de reintentar.");
        return { ok: false };
      }
      setCoupons(persistedCoupons);
      couponsRef.current = persistedCoupons;
      setCouponEditorError("");
      setCouponEditorMessage(`Cupón ${normalized.code} guardado correctamente.`);
      setCouponDraft(createEmptyCouponDraft());
      showToastMessage(`Cupón ${normalized.code} sincronizado.`, "success");
      return { ok: true };
    } catch {
      setCoupons(previousCoupons);
      couponsRef.current = previousCoupons;
      setCouponDraft(previousCouponDraft);
      setCouponEditorMessage("");
      setCouponEditorError("No pudimos guardar el cupón. Revisa tu conexión y vuelve a intentarlo.");
      return { ok: false };
    } finally {
      couponSaveBusyRef.current = false;
      setCouponSaveBusy(false);
    }
  };

  const toggleCouponActive = async (couponId) => {
    if (couponSaveBusyRef.current) return;
    const previousCoupons = couponsRef.current;
    const normalizedCouponId = normalizeEntityId(couponId);
    const nextCoupons = previousCoupons.map((coupon) => (
      normalizeEntityId(coupon.id) === normalizedCouponId
        ? { ...coupon, active: coupon.active === false, updatedAt: new Date().toISOString() }
        : coupon
    ));
    couponSaveBusyRef.current = true;
    setCouponSaveBusy(true);
    setCoupons(nextCoupons);
    couponsRef.current = nextCoupons;
    try {
      const syncResult = await syncCatalogSnapshot({ coupons: nextCoupons }, { silent: true });
      if (!syncResult.ok) {
        setCoupons(previousCoupons);
        couponsRef.current = previousCoupons;
        showToastMessage(syncResult.message || "No pudimos sincronizar el cambio de estado del cupón.", "error");
        return;
      }
      const persistedCoupons = Array.isArray(syncResult.data?.coupons)
        ? normalizeCouponList(syncResult.data.coupons)
        : null;
      const expectedCoupon = nextCoupons.find((coupon) => normalizeEntityId(coupon.id) === normalizedCouponId);
      const persistedCoupon = persistedCoupons?.find((coupon) => normalizeEntityId(coupon.id) === normalizedCouponId);
      if (!persistedCoupon || persistedCoupon.active !== expectedCoupon?.active) {
        const confirmedCoupons = persistedCoupons || previousCoupons;
        setCoupons(confirmedCoupons);
        couponsRef.current = confirmedCoupons;
        showToastMessage("El servidor no confirmó el estado del cupón. Revisa el listado antes de reintentar.", "error");
        return;
      }
      setCoupons(persistedCoupons);
      couponsRef.current = persistedCoupons;
      showToastMessage("Estado del cupón actualizado.", "success");
    } catch {
      setCoupons(previousCoupons);
      couponsRef.current = previousCoupons;
      showToastMessage("No pudimos actualizar el cupón. Revisa tu conexión y reintenta.", "error");
    } finally {
      couponSaveBusyRef.current = false;
      setCouponSaveBusy(false);
    }
  };

  const deleteCoupon = async (couponId) => {
    if (couponSaveBusyRef.current) return;
    const normalizedCouponId = normalizeEntityId(couponId);
    const previousCoupons = couponsRef.current;
    const target = previousCoupons.find((coupon) => normalizeEntityId(coupon.id) === normalizedCouponId);
    if (!target) return;
    const confirmed = await requestDestructiveConfirmation({
      title: `¿Eliminar el cupón “${target.code}”?`,
      description: "Dejará de ser válido para nuevas compras. Los pedidos históricos no se modificarán.",
    });
    if (!confirmed) return;
    const nextCoupons = previousCoupons.filter((coupon) => normalizeEntityId(coupon.id) !== normalizedCouponId);
    couponSaveBusyRef.current = true;
    setCouponSaveBusy(true);
    setCoupons(nextCoupons);
    couponsRef.current = nextCoupons;
    setCouponEditorError("");
    setCouponEditorMessage(`Eliminando cupón ${target.code}...`);
    try {
      const syncResult = await syncCatalogSnapshot({
        coupons: nextCoupons,
      }, { silent: true });
      if (!syncResult.ok) {
        setCoupons(previousCoupons);
        couponsRef.current = previousCoupons;
        setCouponEditorMessage("");
        setCouponEditorError(syncResult.message || "No pudimos eliminar el cupón. No se aplicó ningún cambio.");
        return;
      }
      const persistedCoupons = Array.isArray(syncResult.data?.coupons)
        ? normalizeCouponList(syncResult.data.coupons)
        : null;
      if (!persistedCoupons || persistedCoupons.some((coupon) => normalizeEntityId(coupon.id) === normalizedCouponId)) {
        const confirmedCoupons = persistedCoupons || previousCoupons;
        setCoupons(confirmedCoupons);
        couponsRef.current = confirmedCoupons;
        setCouponEditorMessage("");
        setCouponEditorError("El servidor no confirmó la eliminación. Revisa el listado antes de reintentar.");
        return;
      }
      setCoupons(persistedCoupons);
      couponsRef.current = persistedCoupons;
      if (activeCouponCode && normalizeCode(target.code) === normalizeCode(activeCouponCode)) {
        clearActiveCoupon();
      }
      setCouponEditorMessage(`Cupón ${target.code} eliminado.`);
      showToastMessage(`Cupón ${target.code} eliminado y sincronizado.`, "success");
    } catch {
      setCoupons(previousCoupons);
      couponsRef.current = previousCoupons;
      setCouponEditorMessage("");
      setCouponEditorError("No pudimos eliminar el cupón. Revisa tu conexión y vuelve a intentarlo.");
    } finally {
      couponSaveBusyRef.current = false;
      setCouponSaveBusy(false);
    }
  };

  const applyCouponFromInput = () => {
    if (couponBusy) return;
    const normalized = normalizeCode(couponInputCode);
    if (!normalized) {
      showToastMessage("Ingresa un código de cupón para aplicarlo.", "error");
      return;
    }

    setCouponInputCode(normalized);
    setCouponBusy(true);
    pendingCouponCelebrationRef.current = normalized;
    setActiveCouponCode(normalized);
    setCouponApplyNonce((previous) => previous + 1);
  };

  const clearActiveCoupon = () => {
    setCouponInputCode("");
    setActiveCouponCode("");
    setAcceptedCouponCode("");
    setCouponState(null);
    setCouponBusy(false);
    pendingCouponCelebrationRef.current = "";
  };

  const handleGoHome = useCallback(() => {
    setActiveMobileSection("inicio");
    setSearch("");
    setCategory("Todos");
    setProductTypeFilter("Todos");
    setSortBy("destacados");
    setCatalogPage(1);
    setEditingCartItemKey(null);
    setShowMobileNav(false);

    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
      if (LEGAL_ROUTE_TO_TAB[window.location.pathname]) {
        window.history.pushState({ adriegoNavigation: true }, document.title, "/");
        setPathname("/");
      } else if (window.history && window.location.search) {
        window.history.pushState(null, "", window.location.pathname);
      }
    }
  }, []);

  const scrollToCatalogResults = useCallback(() => {
    if (typeof window === "undefined") return;
    window.requestAnimationFrame(() => {
      document.getElementById("coleccion")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }, []);

  const handleOuterwearFinderSelection = useCallback((option) => {
    startTransition(() => {
      setSearch(option.query);
      setCategory("Todos");
      setProductTypeFilter("Todos");
      setSortBy("destacados");
      setCatalogPage(1);
    });
    scrollToCatalogResults();
  }, [scrollToCatalogResults]);

  const handleOuterwearFinderBrowseAll = useCallback(() => {
    startTransition(() => {
      setSearch("");
      setCategory("Todos");
      setProductTypeFilter("Todos");
      setSortBy("destacados");
      setCatalogPage(1);
    });
    scrollToCatalogResults();
  }, [scrollToCatalogResults]);

  const stageGuestStateMerge = (user) => {
    const guestCart = normalizeAccountCartState(cart);
    const guestFavorites = normalizeStoredFavorites(favorites);
    pendingGuestStateMergeRef.current = guestCart.length || guestFavorites.length
      ? {
          userId: String(user?.id || ""),
          cart: guestCart,
          favorites: guestFavorites,
        }
      : null;
  };

  const handleUserAuthSubmit = async (event) => {
    event.preventDefault();
    if (authBusy) return;
    if (!authValidation.canSubmit) {
      setAuthError(authValidation.firstError || "Revisa los campos para continuar.");
      return;
    }

    if (authMode === "forgot") {
      const { email } = authValidation.forgotPayload;
      setAuthBusy(true);
      try {
        const response = await requestUserPasswordReset({ email });
        if (!response.ok) {
          if (response.status === 429) {
            setAuthError("Demasiados intentos. Espera un momento e intenta de nuevo.");
            return;
          }
          setAuthError(response.message || "No pudimos iniciar la recuperación en este momento.");
          return;
        }

        setAuthMode("login");
        setAuthResetEmailLocked(false);
        setAuthError("");
        setAuthForm((previous) => ({
          ...previous,
          email,
          password: "",
          confirmPassword: "",
          resetToken: "",
        }));
        showToastMessage({
          title: "Revisa tu correo",
          message: "Si existe una cuenta con ese correo, te enviamos un enlace para restablecer tu contraseña.",
        }, "success");
      } finally {
        setAuthBusy(false);
      }
      return;
    }

    if (authMode === "reset") {
      const { email, token, password, confirmPassword } = authValidation.resetPayload;
      setAuthBusy(true);
      try {
        const response = await confirmUserPasswordReset({
          email,
          token,
          newPassword: password,
          confirmPassword,
        });
        if (!response.ok) {
          setAuthError(response.message || "No pudimos restablecer tu contraseña.");
          return;
        }

        setAuthMode("login");
        setAuthResetEmailLocked(false);
        setAuthError("");
        setAuthForm((previous) => ({
          ...previous,
          email,
          resetToken: "",
          password: "",
          confirmPassword: "",
        }));
        showToastMessage({
          title: "Contraseña actualizada",
          message: "Ya puedes iniciar sesión con tu nueva contraseña.",
        }, "success");
      } finally {
        setAuthBusy(false);
      }
      return;
    }

    if (authMode === "register") {
      const {
        name,
        email,
        username,
        password,
        phone,
        confirmPassword,
      } = authValidation.registerPayload;

      setAuthBusy(true);
      try {
        const registerResponse = await registerUserAccount({
          name,
          email,
          username,
          password,
          phone,
          confirmPassword,
        });
        if (!registerResponse.ok || !registerResponse.user) {
          setAuthError(registerResponse.message || "No pudimos crear tu cuenta.");
          return;
        }

        await logoutAdminSession();
        stageGuestStateMerge(registerResponse.user);
        setCurrentUser(registerResponse.user);
        setAdminSession(null);
        setShowUserAuth(false);
        setAuthError("");
        const nextDestination = postAuthDestination;
        setPostAuthDestination(null);
        resetAuthForm();
        const firstName = (name.split(" ")[0] || "cliente");
        triggerConfetti("welcome");
        showToastMessage({
          title: `Te damos la bienvenida, ${firstName}`,
          message: "Tu cuenta está activa. Gracias por confiar en nosotros.",
        }, "success");
        if (nextDestination === "cart") {
          setShowCartSummary(true);
        }
      } finally {
        setAuthBusy(false);
      }
      return;
    }

    const { identifier, password } = authValidation.loginPayload;
    setAuthBusy(true);
    try {
      const adminLoginResult = await loginAdminSession(identifier, password);
      if (adminLoginResult.ok && adminLoginResult.isAdmin && adminLoginResult.session) {
        await logoutUserAccount();
        adminTouchWarningShownRef.current = false;
        pendingGuestStateMergeRef.current = null;
        setCurrentUser(null);
        setAdminSession({
          username: adminLoginResult.session.username,
          expiresAt: Number(adminLoginResult.session.expiresAt) || 0,
          issuedAt: Number(adminLoginResult.session.issuedAt) || Date.now(),
        });
        const catalogResult = await getCatalogState({ admin: true, preferCache: false, force: true });
        if (catalogResult.ok && catalogResult.data) {
          applyCatalogStateFromServer(catalogResult.data);
          if (catalogResult.data.storeSettings) {
            setStoreDraft(mergeStoreSettings(catalogResult.data.storeSettings));
          }
          if (catalogResult.data.contactSettings) {
            setContactDraft(resolveContactSettingsWithServerFallback(catalogResult.data.contactSettings, defaultContactSettings));
          }
          setCatalogReady(true);
        }
        await refreshSecurityMetrics({ silent: true, preferCache: true });
        await refreshAdminUsers({ silent: true, preferCache: true });
        await refreshOrdersFromServer({ silent: true, preferCache: true, notifyAdminOnNew: false });
        setOrderLiveAlert(null);
        setShowUserAuth(false);
        setPostAuthDestination(null);
        const requestedAdminPath = typeof window !== "undefined" && isAdminRoute(window.location.pathname)
          ? window.location.pathname
          : "/admin/hoy";
        setShowAdminPanel(true);
        setAdminTab(resolveAdminTabFromPath(requestedAdminPath));
        if (typeof window !== "undefined") {
          window.history.replaceState({}, document.title, requestedAdminPath);
          setPathname(requestedAdminPath);
        }
        setAuthMode("login");
        setAuthError("");
        resetAuthForm();
        setEditorMessage("");
        setEditorError("");
        showToastMessage({
          title: "Sesión administrativa activa",
          message: "Acceso confirmado al panel de administración.",
        }, "success");
        return;
      }
      if (adminLoginResult.status === 429 && Number(adminLoginResult.lockUntil) > Date.now()) {
        setAuthError(`Acceso administrativo temporalmente bloqueado. Intenta de nuevo en ${formatMinutesRemaining(adminLoginResult.lockUntil)}.`);
        return;
      }

      const userLoginResponse = await loginUserAccount({
        identifier,
        password,
      });
      if (!userLoginResponse.ok || !userLoginResponse.user) {
        setAuthError(userLoginResponse.message || "Correo, usuario o contraseña incorrectos.");
        return;
      }

      const nextDestination = postAuthDestination;
      const firstName = ((userLoginResponse.user.name || "cliente").split(" ")[0] || "cliente");

      await logoutAdminSession();
      stageGuestStateMerge(userLoginResponse.user);
      setCurrentUser(userLoginResponse.user);
      setAdminSession(null);
      setShowUserAuth(false);
      setAuthError("");
      setPostAuthDestination(null);
      resetAuthForm();
      triggerConfetti("welcome");
      showToastMessage({
        title: `¡Hola de nuevo, ${firstName}!`,
        message: "Es un placer volver a verte. Tu cuenta ya está lista.",
      }, "success");

      if (nextDestination === "cart") {
        setShowCartSummary(true);
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const completeOrder = (response) => {
    checkoutAttemptRef.current = { signature: "", idempotencyKey: "" };
    removeStorage(STORAGE_KEYS.pendingOrder);
    clearCheckoutReservation();
    // An order found later may not be the whole cart: what was added since stays.
    const orderItems = Array.isArray(response.order.items) ? response.order.items : [];
    const addedSince = cart.filter((line) => !orderItems.some((item) => (
      String(item.id) === String(line.id) && item.color === line.color && item.size === line.size
    )));
    setGuestOrderId(response.guestId || "");

    trackAnalyticsEvent("order_created", {
      order_id: String(response.order.id || ""),
      total: Number(response.order.total ?? response.order.subtotal ?? 0),
      discount_amount: Number(response.order.discountAmount || 0),
      item_count: Number(response.order.itemCount || cart.length),
      delivery_type: response.order.deliveryType === "delivery" ? "delivery" : "pickup",
      coupon_used: Boolean(response.order.couponCode),
    });

    if (Array.isArray(response.products)) {
      setProducts(response.products.map(normalizeProduct));
    }
    if (Array.isArray(response.orderHistory)) {
      const normalizedResponseOrder = normalizeOrderRecord(response.order);
      const normalizedHistory = response.orderHistory.map(normalizeOrderRecord);
      const hasNewOrder = normalizedHistory.some((order) => String(order.id || "") === String(normalizedResponseOrder.id || ""));
      setOrderHistory(hasNewOrder ? normalizedHistory : [normalizedResponseOrder, ...normalizedHistory].slice(0, 200));
      setLiveOrdersUpdatedAt(new Date().toISOString());
    } else {
      const normalizedResponseOrder = normalizeOrderRecord(response.order);
      setOrderHistory((previous) => {
        const withoutCurrent = previous.filter((order) => String(order.id || "") !== String(normalizedResponseOrder.id || ""));
        return [normalizedResponseOrder, ...withoutCurrent].slice(0, 200);
      });
      setLiveOrdersUpdatedAt(new Date().toISOString());
    }

    void refreshOrdersFromServer({ silent: true, force: true, preferCache: false, notifyAdminOnNew: false });

    const firstName = sanitizeLine(currentUser?.name || response.order.customerName || "").split(" ")[0];
    const thanks = firstName ? `Gracias, ${firstName}.` : "Gracias.";
    const whatsappTarget = buildWhatsAppOrderUrl(response.order, response.whatsappUrl || "", {
      mobile: isMobileViewport,
    });

    setShowCartSummary(false);
    clearActiveCoupon();
    clearCartState();
    if (response.foundLater && addedSince.length) setCart(addedSince);

    const pendingWhatsAppConfirmation = createPendingWhatsAppConfirmation({
      order: response.order,
      whatsappUrl: whatsappTarget.url,
    });
    if (pendingWhatsAppConfirmation) {
      saveStorage(STORAGE_KEYS.pendingWhatsAppConfirmation, pendingWhatsAppConfirmation);
    }
    setOrderSuccessModal(pendingWhatsAppConfirmation || createOrderSuccessModalState({
      order: response.order,
      whatsappUrl: whatsappTarget.url,
    }) || createEmptyPendingWhatsAppConfirmation());

    triggerConfetti("checkout");
    showToastMessage({
      title: `Pedido ${response.order.code} recibido`,
      message: normalizePaymentMethod(response.order.paymentMethod) === PAYMENT_METHODS.cardLink
        ? `${thanks} Solicita tu enlace de pago por WhatsApp.`
        : `${thanks} Revisaremos tu comprobante de transferencia.`,
    }, "success");
  };

  const completeOrderRef = useRef(null);
  useEffect(() => { completeOrderRef.current = completeOrder; });

  // The answer to an order was lost: as soon as the store answers again (also on
  // the next visit) find out whether it arrived, so nobody pays or orders twice.
  useEffect(() => {
    const pending = readStorage(STORAGE_KEYS.pendingOrder, null);
    if (!catalogLoaded || isAdmin || !pending?.key) return undefined;
    return askUntilAnswered(() => listServerOrders({ force: true, preferCache: false }), {
      onAnswer: (result) => {
        // The shopper is sending it again: that answer settles it.
        if (checkoutBusyRef.current) return;
        const order = result.ok && Array.isArray(result.orderHistory)
          ? result.orderHistory.find((entry) => entry.idempotencyKey === pending.key)
          : null;
        if (order) completeOrderRef.current?.({ order, orderHistory: result.orderHistory, guestId: result.guestId, foundLater: true });
        else if (Date.now() - Number(pending.at || 0) > 120000) removeStorage(STORAGE_KEYS.pendingOrder);
      },
    });
  }, [catalogLoaded, isAdmin, pendingOrderCheck]);

  const handleCheckoutViaWhatsApp = async (checkoutPayload = null) => {
    if (!cart.length || checkoutBusy || checkoutBusyRef.current) return;

    if (!currentUser?.email && !checkoutPayload?.guestCheckout) {
      setShowCartSummary(false);
      openUserAuth({
        mode: "login",
        destination: "cart",
        error: "Inicia sesión o crea tu cuenta para guardar y seguir tu pedido antes de enviarlo por WhatsApp.",
      });
      return;
    }

    checkoutBusyRef.current = true;
    setCheckoutBusy(true);
    try {
    const availability = await retryBriefly(() => verifyCheckoutAvailability(cart, { reservationOnly: true }));
    if (!availability.ok) {
      if (!showCartSummary) notifyStockWarning(availability);
      setShowCartSummary(true);
      return availability;
    }

    if (couponBlocksCheckout) {
      showToastMessage(appliedCouponState.message || "El cupón no es válido para este carrito. Corrígelo o quítalo para continuar.", "error");
      return;
    }

    const unavailableCartLine = !availability.reservationId && cart.find((line) => {
      const product = productsById.get(normalizeEntityId(line.id));
      if (!product || product.isPublic === false) return true;
      const availableStock = getStockForVariant(product, line.color, line.size);
      return availableStock <= 0 || Number(line.quantity || 0) > availableStock;
    });
    if (unavailableCartLine) {
      const product = productsById.get(normalizeEntityId(unavailableCartLine.id));
      const availableStock = product ? getStockForVariant(product, unavailableCartLine.color, unavailableCartLine.size) : 0;
      notifyStockWarning({
        code: availableStock <= 0 ? "OUT_OF_STOCK" : "INSUFFICIENT_STOCK",
        message: availableStock <= 0
          ? `${unavailableCartLine.name} (${unavailableCartLine.color} / ${unavailableCartLine.size}) se agotó.`
          : `Solo quedan ${availableStock} unidades de ${unavailableCartLine.name} (${unavailableCartLine.color} / ${unavailableCartLine.size}).`,
      });
      setShowCartSummary(true);
      return;
    }

    const deliveryType = checkoutPayload?.deliveryType === "delivery" ? "delivery" : "pickup";
    const paymentMethod = normalizePaymentMethod(checkoutPayload?.paymentMethod);
    const paymentProof = paymentMethod === PAYMENT_METHODS.transfer
      ? normalizeImageSource(checkoutPayload?.paymentProof || "")
      : "";
    const bankAccountId = paymentMethod === PAYMENT_METHODS.transfer
      ? sanitizeLine(checkoutPayload?.bankAccountId || "")
      : "";
    const selectedAddressId = normalizeEntityId(checkoutPayload?.selectedAddressId || "");
    const payloadDetails = checkoutPayload?.deliveryDetails || {};
    const deliveryDetails = {
      fullName: sanitizeLine(payloadDetails.fullName || currentUser?.name || ""),
      idNumber: sanitizeLine(payloadDetails.idNumber || ""),
      city: sanitizeLine(payloadDetails.city || ""),
      address: sanitizeParagraph(payloadDetails.address || currentUser?.shippingAddress || ""),
      reference: sanitizeParagraph(payloadDetails.reference || ""),
      phone: normalizeUserPhoneNumber(payloadDetails.phone || currentUser?.phone || ""),
    };

    if (paymentMethod === PAYMENT_METHODS.transfer && !paymentProof) {
      showToastMessage("Es obligatorio adjuntar el comprobante de transferencia antes de confirmar tu pedido.", "error");
      return;
    }

    if (deliveryType === "delivery") {
      if (!deliveryDetails.fullName || !deliveryDetails.idNumber || !deliveryDetails.city || !deliveryDetails.address) {
        showToastMessage("Completa nombre, cédula, ciudad, dirección y teléfono para el envío.", "error");
        return;
      }
      if (deliveryDetails.phone.length !== AUTH_FIELD_LIMITS.phone) {
        showToastMessage("El teléfono para envío debe tener 10 dígitos.", "error");
        return;
      }

      if (currentUser?.id) {
        const addressBook = normalizeAddressBook(currentUser?.addressBook);
        const selectedAddress = addressBook.find((entry) => String(entry.id || "") === selectedAddressId);
        const hasMatchingAddress = selectedAddress || addressBook.some((entry) => isSameAddressBookEntry(entry, deliveryDetails));
        if (!hasMatchingAddress) {
          void saveCheckoutAddressToBook({
            label: "Entrega",
            fullName: deliveryDetails.fullName,
            idNumber: deliveryDetails.idNumber,
            city: deliveryDetails.city,
            address: deliveryDetails.address,
            reference: deliveryDetails.reference,
            phone: deliveryDetails.phone,
            isDefault: addressBook.length === 0,
          });
        }
      }
    }

    trackAnalyticsEvent("checkout_started", {
      subtotal: Number(subtotal || 0),
      item_count: Number(totalItems || 0),
      unique_products: new Set(cart.map((line) => String(line.id || ""))).size,
      coupon_applied: Boolean(appliedCouponState?.ok),
      delivery_type_selected: deliveryType,
    });
    setCheckoutBusy(true);
    showToastMessage({
      tone: "info",
      title: "Estamos preparando tu pedido",
      message: "Un momento mientras confirmamos los datos.",
    }, "info");
    try {
      const checkoutRequest = {
        cart,
        reservationId: availability.reservationId,
        guestCheckout: !currentUser?.email && checkoutPayload?.guestCheckout === true,
        couponCode: appliedCouponState?.ok ? activeCouponCode : "",
        paymentMethod,
        paymentProof,
        bankAccountId,
        delivery: {
          type: deliveryType,
          ...deliveryDetails,
        },
      };
      const checkoutSignature = JSON.stringify(checkoutRequest);
      const idempotencyKey = checkoutAttemptRef.current.signature === checkoutSignature
        ? checkoutAttemptRef.current.idempotencyKey
        : createUuid();
      // From here until the store answers, the order may already have used the
      // hold: the hold is not asked for, and the order can be looked up later.
      checkoutAttemptRef.current = {
        signature: checkoutSignature,
        idempotencyKey,
        unanswered: {
          availability,
          cart: JSON.stringify(cart),
          until: Date.now() + Math.max(0, availability.expiresAt - availability.serverNow),
        },
      };
      saveStorage(STORAGE_KEYS.pendingOrder, { key: idempotencyKey, at: Date.now() });
      const response = await createServerCheckoutOrder({ ...checkoutRequest, idempotencyKey });
      if (isUnansweredRequest(response) && response.status !== 429) {
        setPendingOrderCheck((current) => current + 1);
        showToastMessage({
          title: "No pudimos confirmar tu pedido",
          message: "Se cortó la conexión. No vuelvas a pagar: toca otra vez el botón para reenviarlo.",
        }, "error");
        return;
      }
      checkoutAttemptRef.current.unanswered = null;
      removeStorage(STORAGE_KEYS.pendingOrder);
      if (!response.ok || !response.order) {
        const errorDetail = response?.message || "No pudimos recibir tu pedido. Revisa tu carrito e inténtalo nuevamente.";
        const availabilityFailure = response?.code === "RESERVATION_EXPIRED" || /agot|stock|disponib|carrito cambió/i.test(errorDetail);
        if (!availabilityFailure) showToastMessage(errorDetail, "error");
        if (Array.isArray(response?.products)) {
          setProducts(response.products.map(normalizeProduct));
        }
        setShowCartSummary(true);
        return availabilityFailure ? { ...response, ok: false, message: errorDetail } : undefined;
      }
      completeOrder(response);
    } catch {
      showToastMessage("No pudimos recibir tu pedido. Revisa tu conexión e inténtalo nuevamente.", "error");
    }
    } finally {
      checkoutBusyRef.current = false;
      setCheckoutBusy(false);
    }
  };

  const handleLaunchOrderSuccessWhatsApp = () => {
    if (!orderSuccessModal.order || !orderSuccessModal.whatsappUrl) return;
    const launchResult = launchWhatsAppUrl(orderSuccessModal.whatsappUrl, {
      isMobile: isMobileViewport,
      fallbackDelayMs: isMobileViewport ? 1200 : 800,
    });
    if (launchResult.launched) {
      trackAnalyticsEvent("whatsapp_opened", {
        order_id: String(orderSuccessModal.order.id || ""),
        total: Number(orderSuccessModal.order.total ?? orderSuccessModal.order.subtotal ?? 0),
        device_type: isMobileViewport ? "mobile" : "desktop",
        is_reopen: false,
      });
    }
  };

  const handleMarkOrderSuccessWhatsAppOpened = () => {
    const pendingWhatsAppConfirmation = markPendingWhatsAppAsOpened(orderSuccessModal);
    if (!pendingWhatsAppConfirmation) return;
    saveStorage(STORAGE_KEYS.pendingWhatsAppConfirmation, pendingWhatsAppConfirmation);
    setOrderSuccessModal(pendingWhatsAppConfirmation);
  };

  const handleConfirmOrderSuccessWhatsAppSent = () => {
    removeStorage(STORAGE_KEYS.pendingWhatsAppConfirmation);
    setOrderSuccessModal(createEmptyPendingWhatsAppConfirmation());
    openOrdersPage();
  };

  const handleDismissTransferOrderSuccess = () => {
    if (orderSuccessModal.order?.paymentMethod === PAYMENT_METHODS.cardLink) return;
    setOrderSuccessModal(createEmptyPendingWhatsAppConfirmation());
    openOrdersPage();
  };

  const openProductFromCartItem = (item) => {
    if (checkoutBusyRef.current) return;
    const product = productsById.get(normalizeEntityId(item.id));
    if (!product) return;
    openProductDetail(product, { color: item.color, size: item.size });
  };

  const startEditingCartItem = (item) => {
    if (checkoutBusyRef.current) return;
    const product = productsById.get(normalizeEntityId(item.id));
    if (!product) return;
    setEditingCartItemKey(item.key);
    openProductDetail(product, { color: item.color, size: item.size }, { fromCartEdit: true });
  };

  const toggleFavorite = (productId) => {
    const normalizedProductId = normalizeEntityId(productId);
    if (!normalizedProductId) return;
    setFavorites((previous) => (
      previous.includes(normalizedProductId)
        ? previous.filter((item) => item !== normalizedProductId)
        : [...previous, normalizedProductId]
    ));
  };

  const resetEditor = (options = {}) => {
    const { returnToCatalog = false } = typeof options === "boolean" ? { returnToCatalog: options } : options;
    const emptyForm = createEmptyProductForm();
    emptyForm.productType = activeProductTypeNames[0] || "General";
    emptyForm.isPublic = false;
    setProductForm(emptyForm);
    setProductFormBaseline(getProductFormSignature(emptyForm));
    discardProductDraft();
    setPreviewColor(emptyForm.colorsData[0]?.name || "");
    setPreviewImageIndex(0);
    setCustomProductTypeInput("");
    setCustomFilterTagInput("");
    setEditorMessage("");
    setEditorError("");
    if (returnToCatalog || adminTab === "producto") {
      setAdminTab("catalogo");
      if (typeof window !== "undefined") {
        const nextRoute = "/admin/catalogo";
        window.history.replaceState(window.history.state || {}, document.title, nextRoute);
        setPathname(nextRoute);
      }
    }
  };

  const startEditingProduct = (product) => {
    const form = createProductForm(product);
    setProductForm(form);
    setProductFormBaseline(getProductFormSignature(form));
    discardProductDraft();
    setPreviewColor(form.catalogColor || form.colorsData[0]?.name || "");
    setPreviewImageIndex(0);
    setCustomProductTypeInput("");
    setCustomFilterTagInput("");
    setEditorMessage("");
    setEditorError("");
    setSelectedProduct(null);
    setShowAdminPanel(true);
    setAdminTab("producto");
    if (typeof window !== "undefined") {
      const nextRoute = `/admin/catalogo/${encodeURIComponent(normalizeEntityId(product.id))}`;
      window.history.pushState({ [ADMIN_WORKSPACE_HISTORY_KEY]: true }, document.title, nextRoute);
      setPathname(nextRoute);
    }
    if (typeof document !== "undefined") {
      window.setTimeout(() => {
        document.getElementById("admin-editor")?.scrollIntoView({ behavior: "smooth", block: "start" });
        touchAdminSession();
      }, 80);
    }
  };

  const createProductFromPhotoBatch = async (draft = {}) => {
    const colors = Array.isArray(draft.colors) ? draft.colors : [];
    if (!draft.name || !colors.length) {
      showToastMessage("No encontramos fotos válidas para crear este producto.", "error");
      return { ok: false };
    }
    if (colors.length > PRODUCT_FORM_LIMITS.maxColors || colors.some((color) => (color.photos || []).length > PRODUCT_FORM_LIMITS.maxImagesPerColor)) {
      showToastMessage(`Admite hasta ${PRODUCT_FORM_LIMITS.maxColors} colores y ${PRODUCT_FORM_LIMITS.maxImagesPerColor} fotos por color. Reduce la selección antes de subir.`, "error");
      return { ok: false };
    }

    setEditorMessage(`Subiendo las fotos de “${draft.name}” a ImageKit...`);
    setEditorError("");
    const uploadedColors = [];
    for (const color of colors) {
      const files = (color.photos || []).map((photo) => photo.file).filter(Boolean).slice(0, PRODUCT_FORM_LIMITS.maxImagesPerColor);
      const result = await uploadCatalogImageFiles(files, {
        uploadOne: (file) => uploadCatalogProductImage(file),
      });
      if (result.failures.length || !result.urls.length) {
        const detail = result.failures[0]?.message || "No se pudo subir una de las fotos.";
        setEditorMessage("");
        setEditorError(`${detail} Corrige la carga y vuelve a intentarlo.`);
        showToastMessage(`No pudimos preparar “${draft.name}”.`, "error");
        return { ok: false };
      }
      uploadedColors.push({
        name: color.name,
        images: result.urls,
        imageViews: (color.photos || []).map((photo) => photo.view || ""),
      });
    }

    const form = createEmptyProductForm();
    form.name = sanitizeLine(draft.name);
    form.productType = activeProductTypeNames[0] || "General";
    form.catalogColor = uploadedColors[0]?.name || "";
    form.isPublic = false;
    form.colorsData = uploadedColors.map((color) => ({
      uid: createUid(),
      name: color.name,
      hex: getProductColorSwatch(color.name),
      images: color.images,
      imageViews: color.imageViews,
      sizes: [{ uid: createUid(), size: "", stock: "0" }],
    }));
    setProductForm(form);
    const emptyBaseline = createEmptyProductForm();
    emptyBaseline.productType = activeProductTypeNames[0] || "General";
    emptyBaseline.isPublic = false;
    setProductFormBaseline(getProductFormSignature(emptyBaseline));
    setPreviewColor(form.catalogColor);
    setPreviewImageIndex(0);
    setEditorMessage("Fotos organizadas. Completa los datos físicos antes de publicar.");
    setEditorError("");
    setShowAdminPanel(true);
    setAdminTab("producto");
    if (typeof window !== "undefined") {
      window.history.pushState({ [ADMIN_WORKSPACE_HISTORY_KEY]: true }, document.title, "/admin/catalogo/nuevo");
      setPathname("/admin/catalogo/nuevo");
    }
    showToastMessage(`Fotos de “${form.name}” listas para completar.`, "success");
    return { ok: true };
  };

  const openRecommendedProduct = (product) => {
    if (!product) return;
    const productSlug = slugify(product.slug || product.name || product.id || "");
    if (productSlug && typeof window !== "undefined") {
      const nextPath = `/producto/${encodeURIComponent(productSlug)}`;
      // Back shows the previous product; closing leaves the whole chain at once.
      const depth = window.location.pathname.startsWith("/producto/") ? (Number(window.history.state?.[PRODUCT_DEPTH_HISTORY_KEY]) || 1) + 1 : 1;
      window.history.pushState({ [PRODUCT_PAGE_HISTORY_KEY]: true, [PRODUCT_DEPTH_HISTORY_KEY]: depth }, document.title, nextPath);
      setPathname(nextPath);
    }
    openProductDetail(product, null, { source: "product_recommendation", syncRoute: false });
  };

  const duplicateProductForAdmin = (product) => {
    const form = createProductForm(product);
    form.id = null;
    form.name = `${sanitizeLine(product?.name || "Producto")} (Copia)`;
    form.isPublic = false;
    form.featured = false;
    const emptyBaseline = createEmptyProductForm();
    emptyBaseline.productType = activeProductTypeNames[0] || "General";
    setProductForm(form);
    setProductFormBaseline(getProductFormSignature(emptyBaseline));
    discardProductDraft();
    setPreviewColor(form.catalogColor || form.colorsData[0]?.name || "");
    setPreviewImageIndex(0);
    setCustomProductTypeInput("");
    setCustomFilterTagInput("");
    setEditorMessage(`Copia de "${product?.name || "Producto"}" lista para revisar. Se mantendrá oculta hasta que decidas publicarla.`);
    setEditorError("");
    showToastMessage(`Prenda "${product?.name || "Producto"}" duplicada. Ajusta los datos y guarda.`, "success");
    setSelectedProduct(null);
    setShowAdminPanel(true);
    setAdminTab("producto");
    if (typeof window !== "undefined") {
      window.history.pushState({ [ADMIN_WORKSPACE_HISTORY_KEY]: true }, document.title, "/admin/catalogo/nuevo");
      setPathname("/admin/catalogo/nuevo");
    }
  };

  const handleDeleteProduct = async (productId) => {
    const normalizedProductId = normalizeEntityId(productId);
    const target = products.find((product) => normalizeEntityId(product.id) === normalizedProductId);
    if (!target) return;
    const confirmed = await requestDestructiveConfirmation({
      title: `¿Eliminar “${target.name}”?`,
      description: "Esta acción no se puede deshacer. El producto se quitará del catálogo y de los favoritos de los usuarios.",
    });
    if (!confirmed) return;

    const nextProducts = products.filter((product) => normalizeEntityId(product.id) !== normalizedProductId);
    const nextFavorites = favorites.filter((favoriteId) => normalizeEntityId(favoriteId) !== normalizedProductId);
    setProducts(nextProducts);
    setFavorites(nextFavorites);
    productsRef.current = nextProducts;

    if (selectedProduct?.id === normalizedProductId) {
      setSelectedProduct(null);
    }
    if (productForm.id === normalizedProductId) {
      resetEditor();
    }

    const syncResult = await syncCatalogSnapshot({
      products: nextProducts,
    }, { silent: true });

    if (!syncResult.ok) {
      setProducts(products);
      setFavorites(favorites);
      productsRef.current = products;
      setEditorError(syncResult.message || "No pudimos sincronizar la eliminacion con el servidor.");
      setEditorMessage("");
      showToastMessage(syncResult.message || "No pudimos sincronizar la eliminacion con el servidor.", "error");
      return;
    }

    setEditorMessage(`"${target.name}" fue eliminado del catálogo.`);
    setEditorError("");
    showToastMessage(`"${target.name}" eliminado y sincronizado.`, "success");
  };

  const bulkDeleteCatalogProducts = async (productIds = []) => {
    const idSet = new Set((Array.isArray(productIds) ? productIds : []).map((item) => normalizeEntityId(item)).filter(Boolean));
    if (!idSet.size) {
      return { ok: false, removed: 0, message: "No hay productos seleccionados." };
    }

    const previousProducts = productsRef.current;
    const previousFavorites = favorites;
    const removedProducts = previousProducts.filter((product) => idSet.has(normalizeEntityId(product.id)));
    const nextProducts = previousProducts.filter((product) => !idSet.has(normalizeEntityId(product.id)));
    const nextFavorites = favorites.filter((favoriteId) => !idSet.has(normalizeEntityId(favoriteId)));

    if (!removedProducts.length) {
      return { ok: false, removed: 0, message: "No encontramos productos válidos para eliminar." };
    }

    setProducts(nextProducts);
    setFavorites(nextFavorites);
    productsRef.current = nextProducts;

    if (selectedProduct?.id && idSet.has(normalizeEntityId(selectedProduct.id))) {
      setSelectedProduct(null);
    }
    if (productForm.id && idSet.has(normalizeEntityId(productForm.id))) {
      resetEditor();
    }

    const syncResult = await syncCatalogSnapshot({
      products: nextProducts,
    }, { silent: true });

    if (!syncResult.ok) {
      setProducts(previousProducts);
      setFavorites(previousFavorites);
      productsRef.current = previousProducts;
      showToastMessage(syncResult.message || "No pudimos sincronizar la eliminación masiva.", "error");
      return { ok: false, removed: 0, message: syncResult.message || "sync-error" };
    }

    setEditorMessage(`${removedProducts.length} producto(s) eliminados del catálogo.`);
    setEditorError("");
    showToastMessage(`${removedProducts.length} producto(s) eliminados y sincronizados.`, "success");
    return { ok: true, removed: removedProducts.length };
  };

  const bulkSetCatalogFeatured = async (productIds = [], featured = true) => {
    const idSet = new Set((Array.isArray(productIds) ? productIds : []).map((item) => normalizeEntityId(item)).filter(Boolean));
    if (!idSet.size) {
      return { ok: false, updated: 0, message: "No hay productos seleccionados." };
    }

    const previousProducts = productsRef.current;
    let updatedCount = 0;
    const nextProducts = previousProducts.map((product) => {
      const productId = normalizeEntityId(product.id);
      if (!idSet.has(productId)) return product;
      if (Boolean(product.featured) === Boolean(featured)) return product;
      updatedCount += 1;
      return normalizeProduct({
        ...product,
        featured: Boolean(featured),
      });
    });

    if (!updatedCount) {
      return { ok: true, updated: 0 };
    }

    setProducts(nextProducts);
    productsRef.current = nextProducts;

    const syncResult = await syncCatalogSnapshot({
      products: nextProducts,
    }, { silent: true });
    if (!syncResult.ok) {
      setProducts(previousProducts);
      productsRef.current = previousProducts;
      showToastMessage(syncResult.message || "No pudimos sincronizar la acción masiva.", "error");
      return { ok: false, updated: 0, message: syncResult.message || "sync-error" };
    }

    const label = featured ? "destacados" : "sin destacado";
    setEditorMessage(`${updatedCount} producto(s) actualizados como ${label}.`);
    setEditorError("");
    showToastMessage(`${updatedCount} producto(s) actualizados.`, "success");
    return { ok: true, updated: updatedCount };
  };

  const bulkSetCatalogVisibility = async (productIds = [], isPublic = true) => {
    const idSet = new Set((Array.isArray(productIds) ? productIds : []).map((item) => normalizeEntityId(item)).filter(Boolean));
    if (!idSet.size) return { ok: false, updated: 0, message: "No hay productos seleccionados." };
    const previousProducts = productsRef.current;
    let updatedCount = 0;
    const nextProducts = previousProducts.map((product) => {
      if (!idSet.has(normalizeEntityId(product.id)) || Boolean(product.isPublic !== false) === Boolean(isPublic)) return product;
      updatedCount += 1;
      return normalizeProduct({ ...product, isPublic: Boolean(isPublic) });
    });
    if (!updatedCount) return { ok: true, updated: 0 };
    setProducts(nextProducts);
    productsRef.current = nextProducts;
    const result = await syncCatalogSnapshot({ products: nextProducts }, { silent: true });
    if (!result.ok) {
      setProducts(previousProducts);
      productsRef.current = previousProducts;
      showToastMessage(result.message || "No pudimos cambiar la visibilidad seleccionada.", "error");
      return { ok: false, updated: 0, message: result.message };
    }
    showToastMessage(`${updatedCount} producto(s) ${isPublic ? "publicados" : "ocultados"}.`, "success");
    return { ok: true, updated: updatedCount };
  };

  const toggleProductPublicVisibility = async (productId, nextPublicValue = null) => {
    const normalizedProductId = normalizeEntityId(productId);
    if (!normalizedProductId) return { ok: false, message: "Producto inválido." };

    const previousProducts = productsRef.current;
    const targetProduct = previousProducts.find((product) => normalizeEntityId(product.id) === normalizedProductId);
    if (!targetProduct) return { ok: false, message: "Producto no encontrado." };

    const resolvedIsPublic = nextPublicValue == null
      ? targetProduct.isPublic === false
      : Boolean(nextPublicValue);

    if (Boolean(targetProduct.isPublic !== false) === resolvedIsPublic) {
      return { ok: true, unchanged: true };
    }

    const nextProducts = previousProducts.map((product) => (
      normalizeEntityId(product.id) === normalizedProductId
        ? normalizeProduct({ ...product, isPublic: resolvedIsPublic })
        : product
    ));

    setProducts(nextProducts);
    productsRef.current = nextProducts;
    setProductForm((previous) => (
      normalizeEntityId(previous.id) === normalizedProductId
        ? { ...previous, isPublic: resolvedIsPublic }
        : previous
    ));

    const syncResult = await syncCatalogSnapshot({
      products: nextProducts,
    }, { silent: true });

    if (!syncResult.ok) {
      setProducts(previousProducts);
      productsRef.current = previousProducts;
      setProductForm((previous) => (
        normalizeEntityId(previous.id) === normalizedProductId
          ? { ...previous, isPublic: targetProduct.isPublic !== false }
          : previous
      ));
      showToastMessage(syncResult.message || "No pudimos sincronizar la visibilidad del producto.", "error");
      return { ok: false, message: syncResult.message || "sync-error" };
    }

    const stateLabel = resolvedIsPublic ? "visible al público" : "oculto del público";
    setEditorMessage(`Producto "${targetProduct.name}" ahora esta ${stateLabel}.`);
    setEditorError("");
    showToastMessage(`Producto ${resolvedIsPublic ? "publicado" : "ocultado"} correctamente.`, "success");
    return { ok: true };
  };

  const toggleProductFeatured = async (productId, nextFeaturedValue = null) => {
    const normalizedProductId = normalizeEntityId(productId);
    if (!normalizedProductId) return { ok: false, message: "Producto inválido." };

    const previousProducts = productsRef.current;
    const targetProduct = previousProducts.find((product) => normalizeEntityId(product.id) === normalizedProductId);
    if (!targetProduct) return { ok: false, message: "Producto no encontrado." };

    const resolvedFeatured = nextFeaturedValue == null
      ? !targetProduct.featured
      : Boolean(nextFeaturedValue);

    if (Boolean(targetProduct.featured) === resolvedFeatured) {
      return { ok: true, unchanged: true };
    }

    const nextProducts = previousProducts.map((product) => (
      normalizeEntityId(product.id) === normalizedProductId
        ? normalizeProduct({ ...product, featured: resolvedFeatured })
        : product
    ));

    setProducts(nextProducts);
    productsRef.current = nextProducts;
    setProductForm((previous) => (
      normalizeEntityId(previous.id) === normalizedProductId
        ? { ...previous, featured: resolvedFeatured }
        : previous
    ));

    const syncResult = await syncCatalogSnapshot({
      products: nextProducts,
    }, { silent: true });

    if (!syncResult.ok) {
      setProducts(previousProducts);
      productsRef.current = previousProducts;
      setProductForm((previous) => (
        normalizeEntityId(previous.id) === normalizedProductId
          ? { ...previous, featured: Boolean(targetProduct.featured) }
          : previous
      ));
      showToastMessage(syncResult.message || "No pudimos sincronizar el estado destacado del producto.", "error");
      return { ok: false, message: syncResult.message || "sync-error" };
    }

    const stateLabel = resolvedFeatured ? "marcado como destacado" : "quitado de destacados";
    setEditorMessage(`Producto "${targetProduct.name}" ahora esta ${stateLabel}.`);
    setEditorError("");
    showToastMessage(`Producto ${resolvedFeatured ? "destacado" : "desmarcado"} correctamente.`, "success");
    return { ok: true };
  };

  const changeCatalogPrincipalColor = async (productId, color) => {
    const normalizedProductId = normalizeEntityId(productId);
    const result = await saveCatalogPrincipalColor({
      productId: normalizedProductId,
      color,
      products: productsRef.current,
      normalizeId: normalizeEntityId,
      normalizeProduct,
      commitServerState: (data) => applyCatalogStateFromServer(data, { source: "confirmed-write" }),
      syncProducts: (nextProducts) => syncCatalogSnapshot({ products: nextProducts }, { silent: true }),
    });
    if (!result.ok || result.unchanged) return result;
    const { updated, target } = result;
    setSelections((previous) => ({
      ...previous,
      [normalizedProductId]: getSelectionForColor(updated, { color: updated.catalogColor }),
    }));
    showToastMessage(`El color principal de ${target.name} ahora es ${updated.catalogColor}.`, "success");
    return { ok: true };
  };

  const handleProductFieldChange = (field, value) => {
    const shouldSanitizeNumeric = ["offerExtraDiscount", "offerDiscountValue"].includes(field);
    const nextValue = shouldSanitizeNumeric
      ? String(value)
        .replace(",", ".")
        .replace(/[^\d.]/g, "")
        .replace(/(\..*?)\..*/g, "$1")
      : value;
    setProductForm((previous) => ({ ...previous, [field]: nextValue }));
    if (field === "catalogColor") {
      setPreviewColor(nextValue);
      setPreviewImageIndex(0);
    }
  };

  const addManagedProductType = async () => {
    const normalizedValue = normalizeOptionLabel(customProductTypeInput);
    if (!normalizedValue) {
      setEditorError("Ingresa un nombre válido para el tipo de producto.");
      return;
    }
    const previousRecords = productTypeRecordsRef.current;
    const nextRecords = ensureManagedEntity(previousRecords, normalizedValue, "product-type");
    setProductTypeRecords(nextRecords);
    productTypeRecordsRef.current = nextRecords;
    setProductForm((previous) => ({ ...previous, productType: normalizedValue }));
    setCustomProductTypeInput("");
    setEditorMessage(`Tipo de prenda "${normalizedValue}" agregado.`);
    setEditorError("");

    const result = await syncCatalogSnapshot({ productTypeRecords: nextRecords }, { silent: true });
    if (!result.ok) {
      setProductTypeRecords(previousRecords);
      productTypeRecordsRef.current = previousRecords;
      setEditorError(result.message || "No pudimos guardar el tipo de producto.");
      showToastMessage(result.message || "No pudimos guardar el tipo de producto.", "error");
      return;
    }
    showToastMessage(`Tipo de prenda "${normalizedValue}" agregado y sincronizado.`, "success");
  };

  const handleManagedProductTypeDraftChange = (recordId, field, value) => {
    setProductTypeRecords((previous) => previous.map((record) => {
      if (record.id !== recordId) return record;
      if (field === "draftName") {
        const nextName = stripDangerousContent(value).replace(/[\r\n\t]+/g, " ");
        return {
          ...record,
          draftName: nextName,
          draftSlug: record.draftSlug || record.slug || slugify(nextName),
        };
      }
      return {
        ...record,
        draftSlug: slugify(value),
      };
    }));
  };

  const saveManagedProductType = async (recordId) => {
    const currentRecords = productTypeRecordsRef.current;
    const record = currentRecords.find((entry) => entry.id === recordId);
    if (!record) return;

    const nextName = normalizeOptionLabel(record.draftName || record.name);
    const nextSlug = slugify(record.draftSlug || record.slug || nextName);

    if (!nextName) {
      setEditorError("El tipo de producto no puede quedar vacío.");
      return;
    }

    const duplicated = currentRecords.some((entry) => entry.id !== recordId && entry.name.toLowerCase() === nextName.toLowerCase());
    if (duplicated) {
      setEditorError("Ya existe otro tipo de producto con ese nombre.");
      return;
    }

    const previousRecords = currentRecords;
    const previousProducts = productsRef.current;
    const previousProductForm = productForm;

    const nextRecords = currentRecords.map((entry) => entry.id === recordId ? { ...entry, name: nextName, slug: nextSlug, draftName: nextName, draftSlug: nextSlug, active: true } : entry);
    const nameChanged = record.name.toLowerCase() !== nextName.toLowerCase();
    const nextProducts = nameChanged
      ? previousProducts.map((product) => normalizeOptionLabel(product.productType || "").toLowerCase() === record.name.toLowerCase() ? normalizeProduct({ ...product, productType: nextName }) : product)
      : previousProducts;

    setProductTypeRecords(nextRecords);
    productTypeRecordsRef.current = nextRecords;

    if (nameChanged) {
      setProducts(nextProducts);
      productsRef.current = nextProducts;
      setProductForm((previous) => normalizeOptionLabel(previous.productType || "").toLowerCase() === record.name.toLowerCase() ? { ...previous, productType: nextName } : previous);
      setProductTypeFilter((previous) => previous.toLowerCase() === record.name.toLowerCase() ? nextName : previous);
    }

    const result = await syncCatalogSnapshot(
      { products: nextProducts, productTypeRecords: nextRecords },
      { silent: true }
    );

    if (!result.ok) {
      setProductTypeRecords(previousRecords);
      productTypeRecordsRef.current = previousRecords;
      if (nameChanged) {
        setProducts(previousProducts);
        productsRef.current = previousProducts;
        setProductForm(previousProductForm);
      }
      setEditorError(result.message || "No pudimos guardar los cambios.");
      showToastMessage(result.message || "No pudimos guardar los cambios.", "error");
      return;
    }

    setEditorMessage(`Tipo de producto actualizado a "${nextName}".`);
    setEditorError("");
    showToastMessage(`Tipo de producto "${nextName}" actualizado y sincronizado.`, "success");
  };

  const toggleManagedProductTypeActive = async (recordId) => {
    const previousRecords = productTypeRecordsRef.current;
    const nextRecords = previousRecords.map((record) => record.id === recordId ? { ...record, active: !record.active } : record);
    setProductTypeRecords(nextRecords);
    productTypeRecordsRef.current = nextRecords;

    const result = await syncCatalogSnapshot({ productTypeRecords: nextRecords }, { silent: true });
    if (!result.ok) {
      setProductTypeRecords(previousRecords);
      productTypeRecordsRef.current = previousRecords;
      showToastMessage(result.message || "No pudimos actualizar la visibilidad del tipo.", "error");
      return;
    }
    const updated = nextRecords.find((r) => r.id === recordId);
    showToastMessage(`Tipo "${updated?.name}" ${updated?.active ? "activado" : "ocultado"}.`, "success");
  };

  const deleteManagedProductType = async (recordId, replacementName) => {
    const currentRecords = productTypeRecordsRef.current;
    const record = currentRecords.find((entry) => entry.id === recordId);
    if (!record) return;

    const currentProducts = productsRef.current;
    const recordNameLower = record.name.toLowerCase();
    const associatedCount = currentProducts.filter(
      (product) => normalizeOptionLabel(product.productType || "").toLowerCase() === recordNameLower
    ).length;
    const replacement = normalizeOptionLabel(replacementName);
    const fallbackReplacement = currentRecords.find((entry) => entry.id !== recordId && entry.active)?.name
      || (recordNameLower === "general" ? "Sin tipo" : "General");
    const effectiveReplacement = associatedCount > 0 ? (replacement || fallbackReplacement) : replacement;

    if (associatedCount > 0 && !effectiveReplacement) {
      setEditorError("No encontramos un tipo de reemplazo válido para reasignar productos.");
      return;
    }

    const confirmed = await requestDestructiveConfirmation({
      title: `¿Eliminar el tipo “${record.name}”?`,
      description: associatedCount > 0
        ? `Los ${associatedCount} producto(s) afectados se reasignarán a “${effectiveReplacement}”. Esta acción no se puede deshacer.`
        : "Esta acción no se puede deshacer.",
    });
    if (!confirmed) return;

    const previousRecords = currentRecords;
    const previousProducts = currentProducts;
    const previousProductForm = productForm;

    let nextRecords = currentRecords.filter((entry) => entry.id !== recordId);
    if (associatedCount > 0 && effectiveReplacement) {
      nextRecords = ensureManagedEntity(nextRecords, effectiveReplacement, "product-type");
    }

    const nextProducts = associatedCount > 0
      ? currentProducts.map((product) =>
          normalizeOptionLabel(product.productType || "").toLowerCase() === recordNameLower
            ? normalizeProduct({ ...product, productType: effectiveReplacement })
            : product
        )
      : currentProducts;

    setProductTypeRecords(nextRecords);
    productTypeRecordsRef.current = nextRecords;
    setProducts(nextProducts);
    productsRef.current = nextProducts;

    if (associatedCount > 0) {
      setProductForm((previous) =>
        normalizeOptionLabel(previous.productType || "").toLowerCase() === recordNameLower
          ? { ...previous, productType: effectiveReplacement }
          : previous
      );
      setProductTypeFilter((previous) =>
        previous.toLowerCase() === recordNameLower ? effectiveReplacement : previous
      );
    }

    const result = await syncCatalogSnapshot(
      { products: nextProducts, productTypeRecords: nextRecords },
      { silent: true }
    );

    if (!result.ok) {
      setProductTypeRecords(previousRecords);
      productTypeRecordsRef.current = previousRecords;
      setProducts(previousProducts);
      productsRef.current = previousProducts;
      setProductForm(previousProductForm);
      setEditorError(result.message || "No pudimos eliminar el tipo de producto.");
      showToastMessage(result.message || "No pudimos eliminar el tipo de producto.", "error");
      return;
    }

    setEditorMessage(`Tipo de producto "${record.name}" eliminado${associatedCount > 0 && effectiveReplacement ? ` y reasignado a "${effectiveReplacement}"` : ""}.`);
    setEditorError("");
    showToastMessage(`Tipo "${record.name}" eliminado y sincronizado.`, "success");
  };

  const bulkSetManagedProductTypesActive = async (recordIds = [], active = true) => {
    const idSet = new Set((Array.isArray(recordIds) ? recordIds : []).map(String));
    if (!idSet.size) return { ok: false, message: "No hay tipos seleccionados." };
    const confirmed = await requestDestructiveConfirmation({
      title: `¿${active ? "Activar" : "Ocultar"} ${idSet.size} tipo${idSet.size === 1 ? "" : "s"}?`,
      description: active
        ? "Los tipos seleccionados volverán a estar disponibles en la administración."
        : "Los productos conservarán su tipo, pero dejará de estar disponible para nuevas asignaciones.",
    });
    if (!confirmed) return { ok: false, cancelled: true };
    const previousRecords = productTypeRecordsRef.current;
    const nextRecords = previousRecords.map((record) => idSet.has(String(record.id)) ? { ...record, active: Boolean(active) } : record);
    setProductTypeRecords(nextRecords);
    productTypeRecordsRef.current = nextRecords;
    const result = await syncCatalogSnapshot({ productTypeRecords: nextRecords }, { silent: true });
    if (!result.ok) {
      setProductTypeRecords(previousRecords);
      productTypeRecordsRef.current = previousRecords;
      showToastMessage(result.message || "No pudimos actualizar los tipos seleccionados.", "error");
      return { ok: false, message: result.message };
    }
    showToastMessage(`${idSet.size} tipo(s) ${active ? "activados" : "ocultados"}.`, "success");
    return { ok: true };
  };

  const bulkDeleteManagedProductTypes = async (recordIds = []) => {
    const idSet = new Set((Array.isArray(recordIds) ? recordIds : []).map(String));
    const currentRecords = productTypeRecordsRef.current;
    const selectedRecords = currentRecords.filter((record) => idSet.has(String(record.id)));
    if (!selectedRecords.length) return { ok: false, message: "No hay tipos seleccionados." };
    const selectedNames = new Set(selectedRecords.map((record) => record.name.toLowerCase()));
    const affectedCount = productsRef.current.filter((product) => selectedNames.has(normalizeOptionLabel(product.productType || "").toLowerCase())).length;
    const replacementName = currentRecords.find((record) => !idSet.has(String(record.id)) && record.active)?.name
      || (selectedNames.has("general") ? "Sin tipo" : "General");
    const confirmed = await requestDestructiveConfirmation({
      title: `¿Eliminar ${selectedRecords.length} tipo${selectedRecords.length === 1 ? "" : "s"}?`,
      description: affectedCount > 0
        ? `${affectedCount} producto(s) se reasignarán a “${replacementName}”. Esta acción no se puede deshacer.`
        : "No están asociados a productos. Esta acción no se puede deshacer.",
    });
    if (!confirmed) return { ok: false, cancelled: true };

    const previousProducts = productsRef.current;
    const previousProductForm = productForm;
    let nextRecords = currentRecords.filter((record) => !idSet.has(String(record.id)));
    if (affectedCount > 0) nextRecords = ensureManagedEntity(nextRecords, replacementName, "product-type");
    const nextProducts = previousProducts.map((product) => selectedNames.has(normalizeOptionLabel(product.productType || "").toLowerCase())
      ? normalizeProduct({ ...product, productType: replacementName })
      : product);
    setProductTypeRecords(nextRecords);
    productTypeRecordsRef.current = nextRecords;
    setProducts(nextProducts);
    productsRef.current = nextProducts;
    setProductForm((previous) => selectedNames.has(normalizeOptionLabel(previous.productType || "").toLowerCase())
      ? { ...previous, productType: replacementName }
      : previous);
    const result = await syncCatalogSnapshot({ products: nextProducts, productTypeRecords: nextRecords }, { silent: true });
    if (!result.ok) {
      setProductTypeRecords(currentRecords);
      productTypeRecordsRef.current = currentRecords;
      setProducts(previousProducts);
      productsRef.current = previousProducts;
      setProductForm(previousProductForm);
      showToastMessage(result.message || "No pudimos eliminar los tipos seleccionados.", "error");
      return { ok: false, message: result.message };
    }
    showToastMessage(`${selectedRecords.length} tipo(s) eliminados.`, "success");
    return { ok: true };
  };

  const appendFilterTagToForm = (rawTag) => {
    const normalizedValue = normalizeOptionLabel(rawTag);
    if (!normalizedValue) return;

    const nextRecords = ensureManagedEntity(filterTagRecordsRef.current, normalizedValue, "filter-tag");
    setFilterTagRecords(nextRecords);
    filterTagRecordsRef.current = nextRecords;
    setProductForm((previous) => {
      const currentTags = splitFilterTagsText(previous.filterTagsText);
      if (currentTags.some((tag) => tag.toLowerCase() === normalizedValue.toLowerCase())) return previous;
      return { ...previous, filterTagsText: [...currentTags, normalizedValue].join(", ") };
    });
    setCustomFilterTagInput("");
  };

  const removeFilterTagFromForm = (tagToRemove) => {
    setProductForm((previous) => ({
      ...previous,
      filterTagsText: splitFilterTagsText(previous.filterTagsText)
        .filter((tag) => tag.toLowerCase() !== tagToRemove.toLowerCase())
        .join(", "),
    }));
  };

  const addManagedFilterTag = async () => {
    const normalizedValue = normalizeOptionLabel(customFilterTagInput);
    if (!normalizedValue) {
      setEditorError("Ingresa un nombre válido para el filtro.");
      return;
    }
    const previousRecords = filterTagRecordsRef.current;
    const nextRecords = ensureManagedEntity(previousRecords, normalizedValue, "filter-tag");
    setFilterTagRecords(nextRecords);
    filterTagRecordsRef.current = nextRecords;
    if (adminTab === "producto") {
      appendFilterTagToForm(normalizedValue);
    }
    setCustomFilterTagInput("");
    setEditorMessage(`Filtro "${normalizedValue}" agregado.`);
    setEditorError("");

    const result = await syncCatalogSnapshot({ filterTagRecords: nextRecords }, { silent: true });
    if (!result.ok) {
      setFilterTagRecords(previousRecords);
      filterTagRecordsRef.current = previousRecords;
      setEditorError(result.message || "No pudimos guardar el filtro.");
      showToastMessage(result.message || "No pudimos guardar el filtro.", "error");
      return;
    }
    showToastMessage(`Filtro "${normalizedValue}" agregado y sincronizado.`, "success");
  };

  const handleManagedFilterTagDraftChange = (recordId, field, value) => {
    setFilterTagRecords((previous) => previous.map((record) => {
      if (record.id !== recordId) return record;
      if (field === "draftName") {
        const nextName = stripDangerousContent(value).replace(/[\r\n\t]+/g, " ");
        return {
          ...record,
          draftName: nextName,
          draftSlug: record.draftSlug || record.slug || slugify(nextName),
        };
      }
      return {
        ...record,
        draftSlug: slugify(value),
      };
    }));
  };

  const saveManagedFilterTag = async (recordId) => {
    const currentRecords = filterTagRecordsRef.current;
    const record = currentRecords.find((entry) => entry.id === recordId);
    if (!record) return;

    const nextName = normalizeOptionLabel(record.draftName || record.name);
    const nextSlug = slugify(record.draftSlug || record.slug || nextName);

    if (!nextName) {
      setEditorError("El filtro no puede quedar vacío.");
      return;
    }

    const duplicated = currentRecords.some((entry) => entry.id !== recordId && entry.name.toLowerCase() === nextName.toLowerCase());
    if (duplicated) {
      setEditorError("Ya existe otro filtro con ese nombre.");
      return;
    }

    const previousRecords = currentRecords;
    const previousProducts = productsRef.current;
    const previousProductForm = productForm;

    const nextRecords = currentRecords.map((entry) => entry.id === recordId ? { ...entry, name: nextName, slug: nextSlug, draftName: nextName, draftSlug: nextSlug, active: true } : entry);
    const nameChanged = record.name.toLowerCase() !== nextName.toLowerCase();
    const nextProducts = nameChanged
      ? previousProducts.map((product) => {
          const nextTags = (product.filterTags || []).map((tag) => normalizeOptionLabel(tag).toLowerCase() === record.name.toLowerCase() ? nextName : tag);
          return normalizeProduct({ ...product, filterTags: [...new Set(nextTags.map((tag) => normalizeOptionLabel(tag)).filter(Boolean))] });
        })
      : previousProducts;

    setFilterTagRecords(nextRecords);
    filterTagRecordsRef.current = nextRecords;

    if (nameChanged) {
      setProducts(nextProducts);
      productsRef.current = nextProducts;
      setProductForm((previous) => ({
        ...previous,
        filterTagsText: splitFilterTagsText(previous.filterTagsText).map((tag) => tag.toLowerCase() === record.name.toLowerCase() ? nextName : tag).join(", "),
      }));
    }

    const result = await syncCatalogSnapshot(
      { products: nextProducts, filterTagRecords: nextRecords },
      { silent: true }
    );

    if (!result.ok) {
      setFilterTagRecords(previousRecords);
      filterTagRecordsRef.current = previousRecords;
      if (nameChanged) {
        setProducts(previousProducts);
        productsRef.current = previousProducts;
        setProductForm(previousProductForm);
      }
      setEditorError(result.message || "No pudimos guardar los cambios del filtro.");
      showToastMessage(result.message || "No pudimos guardar los cambios del filtro.", "error");
      return;
    }

    setEditorMessage(`Filtro actualizado a "${nextName}".`);
    setEditorError("");
    showToastMessage(`Filtro "${nextName}" actualizado y sincronizado.`, "success");
  };

  const toggleManagedFilterTagActive = async (recordId) => {
    const previousRecords = filterTagRecordsRef.current;
    const nextRecords = previousRecords.map((record) => record.id === recordId ? { ...record, active: !record.active } : record);
    setFilterTagRecords(nextRecords);
    filterTagRecordsRef.current = nextRecords;

    const result = await syncCatalogSnapshot({ filterTagRecords: nextRecords }, { silent: true });
    if (!result.ok) {
      setFilterTagRecords(previousRecords);
      filterTagRecordsRef.current = previousRecords;
      showToastMessage(result.message || "No pudimos actualizar la visibilidad del filtro.", "error");
      return;
    }
    const updated = nextRecords.find((r) => r.id === recordId);
    showToastMessage(`Filtro "${updated?.name}" ${updated?.active ? "activado" : "ocultado"}.`, "success");
  };

  const deleteManagedFilterTag = async (recordId, replacementName) => {
    const currentRecords = filterTagRecordsRef.current;
    const record = currentRecords.find((entry) => entry.id === recordId);
    if (!record) return;

    const currentProducts = productsRef.current;
    const recordNameLower = record.name.toLowerCase();
    const replacement = normalizeOptionLabel(replacementName);

    const associatedCount = currentProducts.filter((product) => (
      product.filterTags || []
    ).some((tag) => normalizeOptionLabel(tag).toLowerCase() === recordNameLower)).length;
    const confirmed = await requestDestructiveConfirmation({
      title: `¿Eliminar el filtro “${record.name}”?`,
      description: associatedCount > 0
        ? `Se eliminará de ${associatedCount} producto(s)${replacement ? ` y se reemplazará por “${replacement}”` : ""}. Esta acción no se puede deshacer.`
        : "Esta acción no se puede deshacer.",
    });
    if (!confirmed) return;

    const previousRecords = currentRecords;
    const previousProducts = currentProducts;
    const previousProductForm = productForm;

    let nextRecords = currentRecords.filter((entry) => entry.id !== recordId);
    if (associatedCount > 0 && replacement) {
      nextRecords = ensureManagedEntity(nextRecords, replacement, "filter-tag");
    }

    const nextProducts = currentProducts.map((product) => {
      const currentTags = splitFilterTagsText((product.filterTags || []).join(", "));
      const withoutDeleted = currentTags.filter((tag) => tag.toLowerCase() !== recordNameLower);
      const nextTags = replacement ? [...withoutDeleted, replacement] : withoutDeleted;
      return normalizeProduct({ ...product, filterTags: [...new Set(nextTags)] });
    });

    setFilterTagRecords(nextRecords);
    filterTagRecordsRef.current = nextRecords;
    setProducts(nextProducts);
    productsRef.current = nextProducts;

    setProductForm((previous) => {
      const currentTags = splitFilterTagsText(previous.filterTagsText).filter((tag) => tag.toLowerCase() !== recordNameLower);
      const nextTags = replacement ? [...currentTags, replacement] : currentTags;
      return { ...previous, filterTagsText: [...new Set(nextTags)].join(", ") };
    });

    const result = await syncCatalogSnapshot(
      { products: nextProducts, filterTagRecords: nextRecords },
      { silent: true }
    );

    if (!result.ok) {
      setFilterTagRecords(previousRecords);
      filterTagRecordsRef.current = previousRecords;
      setProducts(previousProducts);
      productsRef.current = previousProducts;
      setProductForm(previousProductForm);
      setEditorError(result.message || "No pudimos eliminar el filtro.");
      showToastMessage(result.message || "No pudimos eliminar el filtro.", "error");
      return;
    }

    setEditorMessage(`Filtro "${record.name}" eliminado${replacement ? ` y reemplazado por "${replacement}"` : ""}.`);
    setEditorError("");
    showToastMessage(`Filtro "${record.name}" eliminado y sincronizado.`, "success");
  };

  const bulkSetManagedFilterTagsActive = async (recordIds = [], active = true) => {
    const idSet = new Set((Array.isArray(recordIds) ? recordIds : []).map(String));
    if (!idSet.size) return { ok: false, message: "No hay tags seleccionados." };
    const confirmed = await requestDestructiveConfirmation({
      title: `¿${active ? "Activar" : "Ocultar"} ${idSet.size} tag${idSet.size === 1 ? "" : "s"}?`,
      description: active
        ? "Los tags seleccionados volverán a estar disponibles en filtros y edición."
        : "Los productos conservarán sus tags, pero dejarán de estar disponibles para nuevas asignaciones.",
    });
    if (!confirmed) return { ok: false, cancelled: true };
    const previousRecords = filterTagRecordsRef.current;
    const nextRecords = previousRecords.map((record) => idSet.has(String(record.id)) ? { ...record, active: Boolean(active) } : record);
    setFilterTagRecords(nextRecords);
    filterTagRecordsRef.current = nextRecords;
    const result = await syncCatalogSnapshot({ filterTagRecords: nextRecords }, { silent: true });
    if (!result.ok) {
      setFilterTagRecords(previousRecords);
      filterTagRecordsRef.current = previousRecords;
      showToastMessage(result.message || "No pudimos actualizar los tags seleccionados.", "error");
      return { ok: false, message: result.message };
    }
    showToastMessage(`${idSet.size} tag(s) ${active ? "activados" : "ocultados"}.`, "success");
    return { ok: true };
  };

  const bulkDeleteManagedFilterTags = async (recordIds = []) => {
    const idSet = new Set((Array.isArray(recordIds) ? recordIds : []).map(String));
    const currentRecords = filterTagRecordsRef.current;
    const selectedRecords = currentRecords.filter((record) => idSet.has(String(record.id)));
    if (!selectedRecords.length) return { ok: false, message: "No hay tags seleccionados." };
    const selectedNames = new Set(selectedRecords.map((record) => record.name.toLowerCase()));
    const affectedCount = productsRef.current.filter((product) => (product.filterTags || []).some((tag) => selectedNames.has(normalizeOptionLabel(tag).toLowerCase()))).length;
    const confirmed = await requestDestructiveConfirmation({
      title: `¿Eliminar ${selectedRecords.length} tag${selectedRecords.length === 1 ? "" : "s"}?`,
      description: affectedCount > 0
        ? `Se quitarán de ${affectedCount} producto(s). Esta acción no se puede deshacer.`
        : "No están asociados a productos. Esta acción no se puede deshacer.",
    });
    if (!confirmed) return { ok: false, cancelled: true };

    const previousProducts = productsRef.current;
    const previousProductForm = productForm;
    const nextRecords = currentRecords.filter((record) => !idSet.has(String(record.id)));
    const nextProducts = previousProducts.map((product) => normalizeProduct({
      ...product,
      filterTags: (product.filterTags || []).filter((tag) => !selectedNames.has(normalizeOptionLabel(tag).toLowerCase())),
    }));
    setFilterTagRecords(nextRecords);
    filterTagRecordsRef.current = nextRecords;
    setProducts(nextProducts);
    productsRef.current = nextProducts;
    setProductForm((previous) => ({
      ...previous,
      filterTagsText: splitFilterTagsText(previous.filterTagsText).filter((tag) => !selectedNames.has(tag.toLowerCase())).join(", "),
    }));
    const result = await syncCatalogSnapshot({ products: nextProducts, filterTagRecords: nextRecords }, { silent: true });
    if (!result.ok) {
      setFilterTagRecords(currentRecords);
      filterTagRecordsRef.current = currentRecords;
      setProducts(previousProducts);
      productsRef.current = previousProducts;
      setProductForm(previousProductForm);
      showToastMessage(result.message || "No pudimos eliminar los tags seleccionados.", "error");
      return { ok: false, message: result.message };
    }
    showToastMessage(`${selectedRecords.length} tag(s) eliminados.`, "success");
    return { ok: true };
  };

  const handleColorFieldChange = (uid, field, value) => {
    setProductForm((previous) => {
      const currentColor = previous.colorsData.find((color) => color.uid === uid);
      const nextValue = field === "name" ? stripDangerousContent(value).replace(/[\r\n\t]+/g, " ") : value;
      return {
        ...previous,
        catalogColor: field === "name" && currentColor?.name === previous.catalogColor
          ? nextValue
          : previous.catalogColor,
        colorsData: previous.colorsData.map((color) => {
          if (color.uid !== uid) return color;
          if (field !== "name") return { ...color, [field]: nextValue };
          const currentInferredTone = getProductColorSwatch(color.name);
          const shouldInferNextTone = !normalizeProductColorHex(color.hex)
            || color.hex.toLowerCase() === "#c8c4bc"
            || color.hex.toLowerCase() === currentInferredTone;
          return {
            ...color,
            name: nextValue,
            hex: shouldInferNextTone ? getProductColorSwatch(nextValue) : color.hex,
          };
        }),
      };
    });
  };

  useEffect(() => {
    if (!isAdmin || !catalogLoaded) return;
    const match = normalizedPathname.match(/^\/admin\/catalogo\/([^/]+)$/);
    if (!match || match[1] === "nuevo") return;
    const productId = decodeRouteSegment(match[1]);
    const product = products.find((entry) => normalizeEntityId(entry.id) === normalizeEntityId(productId));
    if (!product) {
      setEditorError("El producto solicitado ya no existe o no está disponible.");
      setAdminTab("catalogo");
      window.history.replaceState({}, document.title, "/admin/catalogo");
      setPathname("/admin/catalogo");
      return;
    }
    if (normalizeEntityId(productForm.id) === normalizeEntityId(product.id)) return;
    const form = createProductForm(product);
    setProductForm(form);
    setProductFormBaseline(getProductFormSignature(form));
    discardProductDraft();
    setPreviewColor(form.catalogColor || form.colorsData[0]?.name || "");
    setPreviewImageIndex(0);
    setCustomProductTypeInput("");
    setCustomFilterTagInput("");
    setEditorMessage("");
    setEditorError("");
  }, [catalogLoaded, discardProductDraft, isAdmin, normalizedPathname, productForm.id, products]);

  const handleColorImageChange = (uid, imageIndex, value) => {
    setProductForm((previous) => ({
      ...previous,
      colorsData: previous.colorsData.map((color) => {
        if (color.uid !== uid) return color;
        return {
          ...color,
          images: color.images.map((image, index) => index === imageIndex ? value : image),
          imageViews: color.images.map((_, index) => index === imageIndex ? "" : (color.imageViews?.[index] || "")),
        };
      }),
    }));
  };

  const addSizeRow = (uid, initialSize = "") => {
    const safeInitialSize = stripDangerousContent(initialSize).replace(/[\r\n\t]+/g, " ").trim().slice(0, 20);
    setProductForm((previous) => ({
      ...previous,
      colorsData: safeInitialSize
        ? addSizeToColorDrafts(previous.colorsData, safeInitialSize, {
          colorUid: uid,
          maxSizes: PRODUCT_FORM_LIMITS.maxSizesPerColor,
          createUid,
        })
        : previous.colorsData.map((color) => color.uid === uid && (color.sizes || []).length < PRODUCT_FORM_LIMITS.maxSizesPerColor ? {
          ...color,
          sizes: [...(color.sizes || []), { uid: createUid(), size: "", stock: "0" }],
        } : color),
    }));
  };

  const addSizeToAllColors = (initialSize) => {
    const safeInitialSize = stripDangerousContent(initialSize).replace(/[\r\n\t]+/g, " ").trim().slice(0, 20);
    if (!safeInitialSize) return;
    setProductForm((previous) => ({
      ...previous,
      colorsData: addSizeToColorDrafts(previous.colorsData, safeInitialSize, {
        maxSizes: PRODUCT_FORM_LIMITS.maxSizesPerColor,
        createUid,
      }),
    }));
    setEditorError("");
  };

  const removeSizeFromAllColors = (size) => {
    setProductForm((previous) => ({
      ...previous,
      colorsData: removeSizeFromColorDrafts(previous.colorsData, size, { createUid }),
    }));
    setEditorError("");
  };

  const handleSizeRowChange = (colorUid, sizeUid, field, value) => {
    setProductForm((previous) => ({
      ...previous,
      colorsData: previous.colorsData.map((color) => color.uid === colorUid ? {
        ...color,
        sizes: (color.sizes || []).map((entry) => entry.uid === sizeUid ? {
          ...entry,
          [field]: field === "size" ? stripDangerousContent(value).replace(/[\r\n\t]+/g, " ") : value,
        } : entry),
      } : color),
    }));
  };

  const removeSizeRow = (colorUid, sizeUid) => {
    setProductForm((previous) => ({
      ...previous,
      colorsData: previous.colorsData.map((color) => {
        if (color.uid !== colorUid) return color;
        const nextSizes = (color.sizes || []).filter((entry) => entry.uid !== sizeUid);
        return {
          ...color,
          sizes: nextSizes.length ? nextSizes : [{ uid: createUid(), size: "", stock: "0" }],
        };
      }),
    }));
  };

  const addColorVariant = () => {
    setProductForm((previous) => ({
      ...previous,
      colorsData: [
        ...previous.colorsData,
        {
          uid: createUid(),
          name: "",
          hex: "#c8c4bc",
          images: [""],
          imageViews: [""],
          sizes: [{ uid: createUid(), size: "", stock: "0" }],
        },
      ],
    }));
    setEditorError("");
  };

  const removeColorVariant = (uid) => {
    setProductForm((previous) => {
      if (previous.colorsData.length === 1) return previous;
      const removedColor = previous.colorsData.find((color) => color.uid === uid)?.name;
      const nextColors = previous.colorsData.filter((color) => color.uid !== uid);
      return {
        ...previous,
        colorsData: nextColors,
        catalogColor: previous.catalogColor === removedColor ? nextColors[0]?.name || "" : previous.catalogColor,
      };
    });
  };

  const addImageField = (uid) => {
    setProductForm((previous) => ({
      ...previous,
      colorsData: previous.colorsData.map((color) => {
        if (color.uid !== uid) return color;
        return { ...color, images: [...color.images, ""], imageViews: [...color.images.map((_, index) => color.imageViews?.[index] || ""), ""] };
      }),
    }));
  };

  const removeImageField = (uid, imageIndex) => {
    setProductForm((previous) => ({
      ...previous,
      colorsData: previous.colorsData.map((color) => {
        if (color.uid !== uid) return color;
        const nextImages = color.images.filter((_, index) => index !== imageIndex);
        const nextImageViews = (color.imageViews || []).filter((_, index) => index !== imageIndex);
        return { ...color, images: nextImages.length ? nextImages : [""], imageViews: nextImages.length ? nextImageViews : [""] };
      }),
    }));
  };

  const moveImageField = (uid, fromIndex, toIndex) => {
    setProductForm((previous) => {
      const colorsData = moveColorImageInDrafts(previous.colorsData, uid, fromIndex, toIndex);
      return colorsData === previous.colorsData ? previous : { ...previous, colorsData };
    });
  };

  const handleColorFilesUpload = async (uid, event) => {
    const inputElement = event.target;
    const files = Array.from(inputElement?.files || []);
    if (!files.length) return;
    const color = productForm.colorsData.find((entry) => entry.uid === uid);
    const currentCount = (color?.images || []).filter(Boolean).length;
    const remainingSlots = Math.max(0, PRODUCT_FORM_LIMITS.maxImagesPerColor - currentCount);
    if (!remainingSlots) {
      const message = `Cada color admite hasta ${PRODUCT_FORM_LIMITS.maxImagesPerColor} fotos.`;
      setEditorError(message);
      showToastMessage(message, "warning");
      inputElement.value = "";
      return;
    }
    const selectedFiles = files.slice(0, remainingSlots);
    const uploadController = new AbortController();
    catalogImageUploadControllersRef.current.get(uid)?.abort();
    catalogImageUploadControllersRef.current.set(uid, uploadController);
    setCatalogImageUploadStateByColor((previous) => ({
      ...previous,
      [uid]: { status: "uploading", completed: 0, total: selectedFiles.length, succeeded: 0, failed: 0 },
    }));
    try {
      const result = await uploadCatalogImageFiles(selectedFiles, {
        uploadOne: (file, context) => uploadCatalogProductImage(file, {
          signal: uploadController.signal,
          onProgress: ({ percent }) => setCatalogImageUploadStateByColor((previous) => ({
            ...previous,
            [uid]: {
              status: "uploading",
              completed: context.index,
              total: context.total,
              succeeded: previous[uid]?.succeeded || 0,
              failed: previous[uid]?.failed || 0,
              percent,
            },
          })),
        }),
        onProgress: (progress) => setCatalogImageUploadStateByColor((previous) => ({
          ...previous,
          [uid]: { status: "uploading", ...progress, percent: 0 },
        })),
      });
      const uploadedImages = result.urls;

      if (uploadedImages.length) {
        setProductForm((previous) => ({
          ...previous,
          colorsData: previous.colorsData.map((entry) => {
            if (entry.uid !== uid) return entry;
            const currentImages = entry.images.filter(Boolean);
            return {
              ...entry,
              images: [...currentImages, ...uploadedImages],
              imageViews: [...entry.images.flatMap((image, index) => image ? [entry.imageViews?.[index] || ""] : []), ...uploadedImages.map(() => "")],
            };
          }),
        }));
      }

      if (result.failures.length) {
        const failedNames = result.failures.map((failure) => failure.fileName).join(", ");
        const message = uploadedImages.length
          ? `${uploadedImages.length} foto(s) guardadas. No se pudieron subir: ${failedNames}.`
          : (result.failures[0]?.message || "No se pudo subir ninguna foto.");
        setEditorError(message);
        showToastMessage(message, uploadedImages.length ? "warning" : "error");
      } else {
        setEditorError("");
        showToastMessage(`${uploadedImages.length} foto(s) guardadas en ImageKit.`, "success");
      }
      setCatalogImageUploadStateByColor((previous) => ({
        ...previous,
        [uid]: {
          status: result.failures.length ? "partial" : "done",
          completed: selectedFiles.length,
          total: selectedFiles.length,
          succeeded: uploadedImages.length,
          failed: result.failures.length,
        },
      }));
    } catch (error) {
      const message = error instanceof Error ? error.message : "No pudimos cargar una o más imágenes.";
      setEditorError(message);
      showToastMessage(message, "error");
      setCatalogImageUploadStateByColor((previous) => ({
        ...previous,
        [uid]: { status: "error", completed: 0, total: selectedFiles.length, succeeded: 0, failed: selectedFiles.length },
      }));
    } finally {
      if (catalogImageUploadControllersRef.current.get(uid) === uploadController) {
        catalogImageUploadControllersRef.current.delete(uid);
      }
      if (inputElement) inputElement.value = "";
    }
  };

  const cancelCatalogImageUpload = (uid) => {
    catalogImageUploadControllersRef.current.get(uid)?.abort();
  };

  const migrateLegacyColorImages = async (uid) => {
    const color = productForm.colorsData.find((entry) => entry.uid === uid);
    const legacyImages = (color?.images || []).filter((image) => isLegacyInlineCatalogImage(image));
    if (!legacyImages.length) return null;

    const uploadController = new AbortController();
    catalogImageUploadControllersRef.current.get(uid)?.abort();
    catalogImageUploadControllersRef.current.set(uid, uploadController);
    setCatalogImageUploadStateByColor((previous) => ({
      ...previous,
      [uid]: { status: "uploading", completed: 0, total: legacyImages.length, succeeded: 0, failed: 0 },
    }));

    try {
      const result = await migrateLegacyCatalogImages(color.images, {
        uploadOne: (dataUrl, context) => uploadPreparedCatalogImage(dataUrlToBlob(dataUrl), {
          signal: uploadController.signal,
          onProgress: ({ percent }) => setCatalogImageUploadStateByColor((previous) => ({
            ...previous,
            [uid]: {
              status: "uploading",
              completed: context.index,
              total: context.total,
              succeeded: previous[uid]?.succeeded || 0,
              failed: previous[uid]?.failed || 0,
              percent,
            },
          })),
        }),
        onProgress: (progress) => setCatalogImageUploadStateByColor((previous) => ({
          ...previous,
          [uid]: { status: "uploading", ...progress, percent: 0 },
        })),
      });
      setProductForm((previous) => ({
        ...previous,
        colorsData: previous.colorsData.map((entry) => entry.uid === uid ? {
          ...entry,
          images: result.images,
          imageViews: result.images.map((_, index) => entry.imageViews?.[index] || ""),
        } : entry),
      }));
      const message = result.failures.length
        ? `${result.migrated} foto(s) migradas; ${result.failures.length} conservaron su versión anterior.`
        : `${result.migrated} foto(s) migradas a ImageKit. Guarda el producto para publicar el cambio.`;
      if (result.failures.length) setEditorError(message);
      else setEditorError("");
      showToastMessage(message, result.failures.length ? "warning" : "success");
      setCatalogImageUploadStateByColor((previous) => ({
        ...previous,
        [uid]: {
          status: result.failures.length ? "partial" : "done",
          completed: result.total,
          total: result.total,
          succeeded: result.migrated,
          failed: result.failures.length,
        },
      }));
      return result;
    } catch (error) {
      const message = error instanceof Error ? error.message : "No se pudieron migrar las fotos antiguas.";
      setEditorError(message);
      showToastMessage(message, "error");
      setCatalogImageUploadStateByColor((previous) => ({
        ...previous,
        [uid]: { status: "error", completed: 0, total: legacyImages.length, succeeded: 0, failed: legacyImages.length },
      }));
      return null;
    } finally {
      if (catalogImageUploadControllersRef.current.get(uid) === uploadController) {
        catalogImageUploadControllersRef.current.delete(uid);
      }
    }
  };

  const migrateAllLegacyImages = async () => {
    const colorsWithLegacy = (productForm.colorsData || []).filter((color) =>
      (color.images || []).some((img) => isLegacyInlineCatalogImage(img))
    );
    if (!colorsWithLegacy.length) {
      showToastMessage("No hay fotos antiguas pendientes en este producto.", "info");
      return;
    }

    let totalMigrated = 0;
    let totalFailures = 0;
    for (const color of colorsWithLegacy) {
      const result = await migrateLegacyColorImages(color.uid);
      if (result) {
        totalMigrated += result.migrated || 0;
        totalFailures += result.failures?.length || 0;
      }
    }

    const summaryMessage = totalFailures > 0
      ? `${totalMigrated} foto(s) migradas; ${totalFailures} conservaron su versión previa. Guarda el producto para aplicar.`
      : `${totalMigrated} foto(s) migradas a ImageKit exitosamente. Guarda el producto para publicar el cambio.`;
    showToastMessage(summaryMessage, totalFailures > 0 ? "warning" : "success");
  };

  const handleStoreSlideImageUpload = async (slideId, event) => {
    const inputElement = event.target;
    const file = inputElement?.files?.[0];
    if (!file) return;
    try {
      const image = await fileToDataUrl(file);
      setStoreDraft((previous) => ({
        ...previous,
        heroSlides: previous.heroSlides.map((slide) => slide.id === slideId ? { ...slide, image } : slide),
      }));
      showToastMessage("Slide actualizado.", "success");
    } catch (error) {
      const message = error instanceof Error ? error.message : "No pudimos subir la imagen del slide.";
      setEditorError(message);
      showToastMessage(message, "error");
    } finally {
      if (inputElement) inputElement.value = "";
    }
  };

  const handleOuterwearFinderImageUpload = async (event) => {
    const inputElement = event.target;
    const file = inputElement?.files?.[0];
    if (!file) return;
    try {
      const image = await fileToDataUrl(file);
      setStoreDraft((previous) => ({
        ...previous,
        outerwearFinder: {
          ...normalizeOuterwearFinder(previous.outerwearFinder),
          image,
        },
      }));
      showToastMessage("Imagen del selector actualizada. Guarda los ajustes para publicarla.", "success");
    } catch (error) {
      const message = error instanceof Error ? error.message : "No pudimos cargar la imagen del selector.";
      setEditorError(message);
      showToastMessage(message, "error");
    } finally {
      if (inputElement) inputElement.value = "";
    }
  };

  // Inside the settings, every visitor downloads these images before seeing the
  // store. Those that cannot be uploaded stay as they are and are tried next time.
  const moveInlineImages = async (images, { original = false } = {}) => {
    const sources = [...new Set(images.filter(isLegacyInlineCatalogImage))];
    const { images: moved, failures } = await migrateLegacyCatalogImages(sources, {
      uploadOne: async (source) => {
        const url = await uploadPreparedCatalogImage(dataUrlToBlob(source));
        if (!original) return url;
        // A QR must arrive exactly as it was loaded, never compressed again, and
        // the previous one is only replaced once the new address really opens.
        const exactUrl = new URL(url);
        exactUrl.searchParams.set("tr", "orig-true");
        await confirmImageOpens(exactUrl.href);
        return exactUrl.href;
      },
    });
    const byImage = new Map(sources.map((source, index) => [source, moved[index]]));
    return { replace: (image) => byImage.get(image) || image, pending: failures.length, moved: sources.length - failures.length };
  };

  const handleBankImageUpload = async (accountId, field, event) => {
    if (field !== "bankLogoImage" && field !== "bankQrImage") return;
    const inputElement = event.target;
    const file = inputElement?.files?.[0];
    if (!file) return;
    setBankQrUploadBusy(true);
    try {
      const bankImage = await fileToDataUrl(file);
      setContactDraft((previous) => ({
        ...previous,
        paymentSettings: withBankAccounts(
          previous.paymentSettings,
          normalizeBankAccounts(
            previous.paymentSettings,
            { keepEmpty: true, preserveWhitespace: true },
          ).map((account) => (
            account.id === accountId ? { ...account, [field]: bankImage } : account
          )),
        ),
      }));
      showToastMessage(field === "bankLogoImage" ? "Logo bancario cargado." : "QR bancario cargado.", "success");
    } catch (error) {
      const message = error instanceof Error ? error.message : "No pudimos cargar la imagen bancaria.";
      setEditorError(message);
      showToastMessage(message, "error");
    } finally {
      setBankQrUploadBusy(false);
      if (inputElement) inputElement.value = "";
    }
  };

  const addHeroSlide = () => {
    setStoreDraft((previous) => ({
      ...previous,
      heroSlides: [
        ...previous.heroSlides,
        {
          id: createUid(),
          title: `Slide ${previous.heroSlides.length + 1}`,
          subtitle: "Describe aquí el mensaje del slide.",
          image: FALLBACK_IMAGE,
          linkedProductId: "",
          targetUrl: "",
        },
      ],
    }));
  };

  const removeHeroSlide = (slideId) => {
    setStoreDraft((previous) => {
      if (previous.heroSlides.length === 1) return previous;
      return {
        ...previous,
        heroSlides: previous.heroSlides.filter((slide) => slide.id !== slideId),
      };
    });
  };

  const applyOfferPatchToProduct = useCallback((product, patch = {}) => {
    const basePrice = Math.max(0, Number(product.basePrice != null ? product.basePrice : product.price) || 0);
    const previousMode = normalizeOfferDiscountMode(product.offerDiscountMode);
    const nextMode = normalizeOfferDiscountMode(
      patch.offerDiscountMode != null ? patch.offerDiscountMode : previousMode,
    );
    const currentFallbackValue = product.offerDiscountValue != null
      ? product.offerDiscountValue
      : (previousMode === "amount"
        ? (product.offerExtraAmount != null ? product.offerExtraAmount : 0)
        : (product.offerExtraDiscount != null ? product.offerExtraDiscount : 0));

    const rawNextValue = patch.offerDiscountValue != null
      ? patch.offerDiscountValue
      : currentFallbackValue;

    const resolvedOffer = resolveOfferDiscount(basePrice, nextMode, rawNextValue);
    const offerEnabled = patch.offerEnabled != null
      ? Boolean(patch.offerEnabled)
      : Boolean(product.offerEnabled);
    const nextPrice = offerEnabled ? computeOfferPrice(basePrice, resolvedOffer.percent) : basePrice;

    return normalizeProduct({
      ...product,
      offerEnabled,
      offerDiscountMode: resolvedOffer.mode,
      offerDiscountValue: resolvedOffer.value,
      offerExtraDiscount: resolvedOffer.percent,
      offerExtraAmount: resolvedOffer.amount,
      basePrice,
      price: nextPrice,
    });
  }, []);

  const saveOffersFromAdmin = async (draftById = {}) => {
    if (offerSaveBusy) return { ok: false, saved: 0 };
    if (!draftById || typeof draftById !== "object") {
      return { ok: false, saved: 0 };
    }
    const pendingIds = new Set(Object.keys(draftById).map((entry) => String(entry)));
    if (!pendingIds.size) {
      return { ok: true, saved: 0 };
    }

    const invalidOffer = productsRef.current.find((product) => {
      const patch = draftById[String(product.id)];
      if (!patch?.offerEnabled) return false;
      const value = parseLoosePositiveNumber(patch.offerDiscountValue);
      if (value === 0 || String(patch.offerDiscountValue).trim().startsWith("-")) return true;
      const basePrice = Number(product.basePrice ?? product.price) || 0;
      return basePrice <= 0 || (patch.offerDiscountMode === "amount" ? value >= basePrice : value > 99);
    });
    if (invalidOffer) {
      showToastMessage(`Revisa la oferta de "${invalidOffer.name}": el producto debe tener precio y el descuento ser de 1 a 99 % o un monto menor que el precio.`, "error");
      return { ok: false, saved: 0 };
    }

    const previousProducts = productsRef.current;
    const previousProductForm = productForm;
    let savedCount = 0;
    const nextProductsSnapshot = previousProducts.map((product) => {
      const productId = String(product.id);
      if (!pendingIds.has(productId)) return product;
      const patch = draftById[productId] || draftById[product.id];
      if (!patch) return product;
      const nextProduct = applyOfferPatchToProduct(product, patch);
      const unchanged = nextProduct.offerEnabled === product.offerEnabled
        && nextProduct.offerDiscountMode === product.offerDiscountMode
        && Number(nextProduct.offerDiscountValue) === Number(product.offerDiscountValue)
        && Number(nextProduct.offerExtraDiscount) === Number(product.offerExtraDiscount)
        && Number(nextProduct.offerExtraAmount) === Number(product.offerExtraAmount)
        && Number(nextProduct.price) === Number(product.price)
        && Number(nextProduct.basePrice) === Number(product.basePrice);
      if (unchanged) return product;
      savedCount += 1;
      return nextProduct;
    });

    if (savedCount === 0) {
      setEditorMessage("No había cambios pendientes para guardar en ofertas.");
      setEditorError("");
      return { ok: true, saved: 0 };
    }

    setProducts(nextProductsSnapshot);
    productsRef.current = nextProductsSnapshot;
    if (productForm.id != null) {
      const updatedProduct = nextProductsSnapshot.find(
        (product) => String(product.id) === String(productForm.id),
      );
      if (updatedProduct) {
        setProductForm(createProductForm(updatedProduct));
      }
    }

    setOfferSaveBusy(true);
    try {
      const syncResult = await syncCatalogSnapshot({
        products: nextProductsSnapshot,
      }, { silent: true });

      if (!syncResult.ok) {
        setProducts(previousProducts);
        productsRef.current = previousProducts;
        setProductForm(previousProductForm);
        const message = syncResult.message || "No pudimos guardar las ofertas. Conservamos tus cambios para que puedas reintentar.";
        setEditorMessage("");
        setEditorError(message);
        showToastMessage(message, "error");
        return { ok: false, saved: savedCount };
      }

      catalogSyncErrorShownRef.current = false;
      setEditorMessage(`${savedCount} oferta${savedCount === 1 ? "" : "s"} guardada${savedCount === 1 ? "" : "s"} correctamente.`);
      setEditorError("");
      showToastMessage("Ofertas sincronizadas con el servidor.", "success");
      return { ok: true, saved: savedCount };
    } catch {
      setProducts(previousProducts);
      productsRef.current = previousProducts;
      setProductForm(previousProductForm);
      const message = "No pudimos guardar las ofertas. Revisa tu conexión y vuelve a intentarlo.";
      setEditorMessage("");
      setEditorError(message);
      showToastMessage(message, "error");
      return { ok: false, saved: savedCount };
    } finally {
      setOfferSaveBusy(false);
    }
  };

  const saveProduct = async (options = {}) => {
    if (productSaveBusyRef.current) return;
    if (Object.values(catalogImageUploadStateByColor).some((state) => state?.status === "uploading")) {
      const message = "Espera a que termine la subida de fotos antes de guardar el producto.";
      setEditorError(message);
      showToastMessage(message, "warning");
      return;
    }
    const formToBuild = options?.isPublic !== undefined
      ? { ...productForm, isPublic: Boolean(options.isPublic) }
      : productForm;
    const builtProduct = buildProductFromForm(formToBuild);
    if (builtProduct.error) {
      setEditorError(builtProduct.error);
      setEditorMessage("");
      return;
    }

    const previousProducts = productsRef.current;
    const currentProduct = previousProducts.find(
      (product) => normalizeEntityId(product.id) === normalizeEntityId(builtProduct.value.id),
    );
    const savedAt = new Date().toISOString();
    const normalizedProduct = normalizeProduct({
      ...builtProduct.value,
      createdAt: currentProduct?.createdAt || savedAt,
      updatedAt: savedAt,
    });
    const previousTypeRecords = productTypeRecordsRef.current;
    const previousTagRecords = filterTagRecordsRef.current;
    productSaveBusyRef.current = true;
    setProductSaveBusy(true);

    try {
      const nextProductTypeRecords = ensureManagedEntity(previousTypeRecords, normalizedProduct.productType, "product-type");
      const nextFilterTagRecords = normalizedProduct.filterTags.reduce(
        (records, tag) => ensureManagedEntity(records, tag, "filter-tag"),
        previousTagRecords,
      );
      const nextProducts = productForm.id
        ? previousProducts.map((product) => normalizeEntityId(product.id) === normalizeEntityId(normalizedProduct.id) ? normalizedProduct : product)
        : [normalizedProduct, ...previousProducts];

      setProductTypeRecords(nextProductTypeRecords);
      setFilterTagRecords(nextFilterTagRecords);
      setProducts(nextProducts);
      productsRef.current = nextProducts;
      const savedSelection = getSelectionForColor(normalizedProduct, { color: normalizedProduct.catalogColor });
      setSelections((previous) => ({
        ...previous,
        [normalizedProduct.id]: {
          color: savedSelection.color,
          size: savedSelection.size,
        },
      }));
      productTypeRecordsRef.current = nextProductTypeRecords;
      filterTagRecordsRef.current = nextFilterTagRecords;

      const actionText = normalizedProduct.isPublic ? "Publicando" : "Guardando";
      setEditorMessage(`${actionText} "${normalizedProduct.name}" en el servidor...`);
      setEditorError("");

      const syncResult = await syncCatalogSnapshot({
        products: nextProducts,
        productTypeRecords: nextProductTypeRecords,
        filterTagRecords: nextFilterTagRecords,
      }, { silent: true });

      if (!syncResult.ok) {
        setProducts(previousProducts);
        productsRef.current = previousProducts;
        setProductTypeRecords(previousTypeRecords);
        productTypeRecordsRef.current = previousTypeRecords;
        setFilterTagRecords(previousTagRecords);
        filterTagRecordsRef.current = previousTagRecords;

        setEditorMessage("");
        setEditorError(syncResult.message || "No pudimos sincronizar. El formulario sigue abierto para que puedas reintentar.");
        showToastMessage(syncResult.message || "No pudimos sincronizar. Conservamos tus cambios para reintentar.", "warning");
        return;
      }

      resetEditor();
      const visibilityLabel = normalizedProduct.isPublic
        ? "publicado en la tienda"
        : "guardado como borrador (oculto al público)";
      const successMessage = productForm.id
        ? `Producto "${normalizedProduct.name}" actualizado y ${visibilityLabel}.`
        : `Producto "${normalizedProduct.name}" agregado y ${visibilityLabel}.`;
      setEditorMessage(successMessage);
      showToastMessage(`Producto "${normalizedProduct.name}" sincronizado con el servidor.`, "success");
    } catch {
      setProducts(previousProducts);
      productsRef.current = previousProducts;
      setProductTypeRecords(previousTypeRecords);
      productTypeRecordsRef.current = previousTypeRecords;
      setFilterTagRecords(previousTagRecords);
      filterTagRecordsRef.current = previousTagRecords;
      setEditorMessage("");
      setEditorError("No pudimos guardar el producto. Conservamos el formulario para que puedas reintentar.");
      showToastMessage("No pudimos guardar el producto. Revisa tu conexión y vuelve a intentarlo.", "error");
    } finally {
      productSaveBusyRef.current = false;
      setProductSaveBusy(false);
    }
  };

  const importCatalogProducts = async (importedProducts = []) => {
    if (!Array.isArray(importedProducts) || !importedProducts.length) {
      return { ok: false, message: "No hay productos válidos para importar." };
    }
    const previousProducts = productsRef.current;
    const importedIds = new Set(importedProducts.map((product) => normalizeEntityId(product.id)).filter(Boolean));
    const normalizedImported = importedProducts.map((product) => normalizeProduct(product));
    const nextProducts = [
      ...normalizedImported,
      ...previousProducts.filter((product) => !importedIds.has(normalizeEntityId(product.id))),
    ];
    const nextTypeRecords = normalizedImported.reduce(
      (records, product) => ensureManagedEntity(records, product.productType || "General", "product-type"),
      productTypeRecordsRef.current,
    );
    const nextTagRecords = normalizedImported.flatMap((product) => product.filterTags || []).reduce(
      (records, tag) => ensureManagedEntity(records, tag, "filter-tag"),
      filterTagRecordsRef.current,
    );
    const importSnapshot = {
      products: nextProducts,
      productTypeRecords: nextTypeRecords,
      filterTagRecords: nextTagRecords,
    };
    const estimatedBytes = new TextEncoder().encode(JSON.stringify(importSnapshot)).byteLength;
    if (estimatedBytes > MAX_IMPORT_SYNC_BYTES) {
      const message = `La sincronización pesaría ${(estimatedBytes / 1024 / 1024).toFixed(1)} MB. Divide la importación para mantener cada guardado por debajo de 4 MB.`;
      setEditorMessage("");
      setEditorError(message);
      return { ok: false, message };
    }

    setEditorMessage("Validación terminada. Guardando el catálogo importado...");
    setEditorError("");
    const result = await syncCatalogSnapshot(importSnapshot, { silent: true });
    if (!result.ok) {
      setEditorMessage("");
      setEditorError(result.message || "La importación no se aplicó. Corrige el conflicto y vuelve a intentarlo.");
      showToastMessage(result.message || "La importación no se aplicó.", "error");
      return { ok: false, message: result.message };
    }
    setProducts(nextProducts);
    productsRef.current = nextProducts;
    setProductTypeRecords(nextTypeRecords);
    productTypeRecordsRef.current = nextTypeRecords;
    setFilterTagRecords(nextTagRecords);
    filterTagRecordsRef.current = nextTagRecords;
    setEditorMessage(`${normalizedImported.length} producto${normalizedImported.length === 1 ? "" : "s"} importado${normalizedImported.length === 1 ? "" : "s"} correctamente.`);
    setEditorError("");
    showToastMessage("Importación del catálogo completada.", "success");
    setAdminTab("catalogo");
    if (typeof window !== "undefined") {
      window.history.pushState({}, "", "/admin/catalogo");
      setPathname("/admin/catalogo");
    }
    return { ok: true };
  };

  const adjustInventory = async ({ productId, color, size, delta, reason }) => {
    if (inventoryAdjustmentBusyRef.current) {
      return { ok: false, message: "Espera a que termine el movimiento anterior." };
    }
    const normalizedId = normalizeEntityId(productId);
    const quantityDelta = Number(delta);
    const cleanReason = sanitizeLine(reason || "").slice(0, 120);
    const currentProducts = productsRef.current;
    const target = currentProducts.find((product) => normalizeEntityId(product.id) === normalizedId);
    if (!target || !color || !size || !Number.isSafeInteger(quantityDelta) || quantityDelta === 0 || !cleanReason) {
      return { ok: false, message: "Selecciona una variante, indica una cantidad entera y escribe el motivo." };
    }
    const currentVariant = (target.variants || []).find((variant) => variant.color === color && variant.size === size);
    if (!currentVariant) return { ok: false, message: "La variante seleccionada ya no existe." };
    const previousStock = Math.max(0, Number(currentVariant.stock) || 0);
    const nextStock = previousStock + quantityDelta;
    if (nextStock < 0) return { ok: false, message: `El ajuste dejaría el stock en ${nextStock}. Reduce la salida.` };
    if (Math.abs(quantityDelta) > 999 || nextStock > 999) {
      return { ok: false, message: "Cada movimiento y el stock final deben ser de 999 unidades o menos." };
    }

    const nextProduct = normalizeProduct({
      ...target,
      variants: (target.variants || []).map((variant) => (
        variant.color === color && variant.size === size ? { ...variant, stock: nextStock } : variant
      )),
    });
    const nextProducts = currentProducts.map((product) => normalizeEntityId(product.id) === normalizedId ? nextProduct : product);
    const movement = {
      id: `mov-${createUid()}`,
      productId: normalizedId,
      productName: target.name,
      color,
      size,
      delta: quantityDelta,
      previousStock,
      nextStock,
      reason: cleanReason,
      source: "admin",
      status: "active",
      createdAt: new Date().toISOString(),
    };
    inventoryAdjustmentBusyRef.current = true;
    try {
      const result = await syncCatalogSnapshot({ products: nextProducts, inventoryMovement: movement }, { silent: true });
      if (!result.ok) return { ok: false, message: result.message || "No se pudo guardar el movimiento. Intenta nuevamente." };

      const confirmedProducts = Array.isArray(result.data?.products)
        ? result.data.products.map(normalizeProduct)
        : null;
      const confirmedProduct = confirmedProducts?.find((product) => normalizeEntityId(product.id) === normalizedId);
      const confirmedVariant = confirmedProduct?.variants?.find((variant) => variant.color === color && variant.size === size);
      const confirmedEvents = result.data?.physicalStockEvents;
      const confirmedMovement = Array.isArray(confirmedEvents)
        ? confirmedEvents.find((event) => event.id === movement.id)
        : null;
      if (confirmedProducts) {
        setProducts(confirmedProducts);
        productsRef.current = confirmedProducts;
      }
      if (Array.isArray(confirmedEvents)) setPhysicalStockEvents(confirmedEvents);
      if (Number(confirmedVariant?.stock) !== nextStock || !confirmedMovement || Number(confirmedMovement.nextStock) !== nextStock) {
        return { ok: false, message: "El servidor no confirmó completamente el movimiento. Revisa las existencias antes de reintentar para evitar duplicados." };
      }
      showToastMessage(`Stock de ${target.name} actualizado a ${nextStock}.`, "success");
      return { ok: true, movement: confirmedMovement };
    } finally {
      inventoryAdjustmentBusyRef.current = false;
    }
  };

  const saveContactConfiguration = async () => {
    if (contactSaveBusy || bankQrUploadBusy) return;
    const emailDraft = normalizeEmail(contactDraft.email || "");
    if (emailDraft && !isValidEmail(emailDraft)) {
      setEditorError("El correo de contacto no tiene un formato válido.");
      setEditorMessage("");
      setContactSyncFeedback({
        tone: "error",
        message: "No se pudo sincronizar: correo de contacto inválido.",
      });
      return;
    }
    const rawMapsLink = sanitizeLine(contactDraft.mapsLink || "");
    const normalizedMapsLink = normalizeSafeUrl(rawMapsLink);
    if (rawMapsLink && !/^https?:\/\//i.test(normalizedMapsLink)) {
      setEditorError("El enlace de Google Maps no es válido. Copia el enlace completo desde Google Maps.");
      setEditorMessage("");
      setContactSyncFeedback({
        tone: "error",
        message: "No se pudo guardar: revisa el enlace de Google Maps.",
      });
      return;
    }
    const rawEmbedUrl = sanitizeLine(contactDraft.mapsEmbedUrl || "");
    const normalizedEmbedUrl = normalizeMapsEmbedUrl(rawEmbedUrl);
    if (rawEmbedUrl && !normalizedEmbedUrl) {
      setEditorError("La URL de embed del mapa no es válida. Debe ser una URL de Google Maps Embed (https://www.google.com/maps/embed?pb=...).");
      setEditorMessage("");
      setContactSyncFeedback({
        tone: "error",
        message: "No se pudo guardar: revisa la URL de embed del mapa.",
      });
      return;
    }
    const nextContactSettings = normalizeContactSettings({
      ...contactDraft,
      mapsLink: normalizedMapsLink,
      mapsEmbedUrl: normalizedEmbedUrl,
    });
    if (!nextContactSettings.whatsappNumber && !nextContactSettings.whatsappLink) {
      setEditorError("Configura al menos un número o enlace de WhatsApp para permitir checkout.");
      setEditorMessage("");
      setContactSyncFeedback({
        tone: "error",
        message: "No se pudo sincronizar: falta WhatsApp para checkout.",
      });
      return;
    }
    const nextStoreSettings = mergeStoreSettings({
      ...storeSettingsRef.current,
      footerTitle: sanitizeLine(storeDraft.footerTitle || ""),
      footerText: sanitizeParagraph(storeDraft.footerText || ""),
    });
    if (!isAdmin || !catalogLoaded) {
      setEditorError("Necesitas una sesión administrativa activa para guardar esta configuración.");
      setEditorMessage("");
      setContactSyncFeedback({
        tone: "error",
        message: "No se guardó: la sesión administrativa no está disponible.",
      });
      return;
    }

    setContactSaveBusy(true);
    setEditorError("");
    setEditorMessage("");
    setContactSyncFeedback({ tone: "warning", message: "Guardando cuentas bancarias y datos de contacto..." });
    const bankImages = await moveInlineImages(
      normalizeBankAccounts(nextContactSettings.paymentSettings).flatMap((account) => [account.bankLogoImage, account.bankQrImage]),
      { original: true },
    );
    if (bankImages.moved) {
      const withMovedImages = (paymentSettings) => withBankAccounts(
        paymentSettings,
        normalizeBankAccounts(paymentSettings, { keepEmpty: true, preserveWhitespace: true }).map((account) => ({
          ...account,
          bankLogoImage: bankImages.replace(account.bankLogoImage),
          bankQrImage: bankImages.replace(account.bankQrImage),
        })),
      );
      nextContactSettings.paymentSettings = withMovedImages(nextContactSettings.paymentSettings);
      setContactDraft((previous) => ({ ...previous, paymentSettings: withMovedImages(previous.paymentSettings) }));
    }
    const previousContactSettings = contactSettingsRef.current;
    const previousStoreSettings = storeSettingsRef.current;
    contactSettingsRef.current = nextContactSettings;
    storeSettingsRef.current = nextStoreSettings;
    try {
      const syncResult = await enqueueAsyncOperation(
        catalogSyncQueueRef,
        () => syncContactState(nextContactSettings, nextStoreSettings),
      );
      if (!syncResult.ok) {
        if (contactSettingsRef.current === nextContactSettings) {
          contactSettingsRef.current = previousContactSettings;
        }
        if (storeSettingsRef.current === nextStoreSettings) {
          storeSettingsRef.current = previousStoreSettings;
        }
        const message = syncResult.message || "No pudimos guardar la configuración en el servidor.";
        setEditorError(message);
        showToastMessage(message, "error");
        setContactSyncFeedback({ tone: "error", message: `No se guardó: ${message}` });
        return;
      }

      const verifiedContactSettings = syncResult.data?.contactSettings
        ? resolveContactSettingsWithServerFallback(
            syncResult.data.contactSettings,
            defaultContactSettings,
          )
        : null;
      if (
        !verifiedContactSettings
        || !paymentSettingsMatch(
          nextContactSettings.paymentSettings,
          verifiedContactSettings.paymentSettings,
        )
      ) {
        const message = "El servidor no confirmó todas las cuentas bancarias, sus logos o sus QR. Tus cambios siguen en el formulario para que puedas reintentar.";
        setContactSettings(previousContactSettings);
        setContactDraft(nextContactSettings);
        contactSettingsRef.current = previousContactSettings;
        storeSettingsRef.current = previousStoreSettings;
        setEditorError(message);
        showToastMessage(message, "error");
        setContactSyncFeedback({ tone: "error", message });
        return;
      }

      const persistedContactSettings = resolveContactSettingsWithServerFallback(
        syncResult.data.contactSettings,
        defaultContactSettings,
      );
      const persistedStoreSettings = mergeStoreSettings(
        syncResult.data?.storeSettings || nextStoreSettings,
      );
      setContactSettings(persistedContactSettings);
      setContactDraft(persistedContactSettings);
      setStoreSettings(persistedStoreSettings);
      setStoreDraft((previous) => ({
        ...previous,
        footerTitle: persistedStoreSettings.footerTitle,
        footerText: persistedStoreSettings.footerText,
      }));
      contactSettingsRef.current = persistedContactSettings;
      storeSettingsRef.current = persistedStoreSettings;
      catalogSyncErrorShownRef.current = false;
      const syncedAt = new Date().toISOString();
      setEditorMessage("Las cuentas bancarias y los datos de contacto quedaron guardados.");
      if (bankImages.pending) {
        const message = "Datos guardados. Algún logo o QR no se pudo aligerar; guarda de nuevo para reintentarlo.";
        showToastMessage(message, "warning");
        setContactSyncFeedback({ tone: "warning", message });
      } else {
        showToastMessage("Datos guardados correctamente.", "success");
        setContactSyncFeedback({
          tone: "success",
          message: `Guardado en servidor: ${formatAdminTimestamp(syncedAt)}`,
        });
      }
    } finally {
      setContactSaveBusy(false);
    }
  };

  const saveBrandSeoConfiguration = async (draft) => {
    if (!isAdmin || !catalogLoaded) return { ok: false, message: "Espera a que la tienda termine de cargar y vuelve a guardar." };
    const next = mergeStoreSettings({
      ...storeSettingsRef.current, brandName: draft.brandName, brandLabel: draft.brandLabel,
      seoSettings: normalizeSeoSettings(draft.seoSettings),
    });
    const result = await syncCatalogSnapshot({ storeSettings: next }, { silent: true });
    if (!result.ok) return { ok: false, message: result.message || "No se guardaron los cambios. Reintenta." };
    const saved = mergeStoreSettings(result.data?.storeSettings || { ...next, maintenanceSettings: storeSettingsRef.current.maintenanceSettings });
    storeSettingsRef.current = saved;
    setStoreSettings(saved);
    setStoreDraft(previous => ({ ...previous, brandName: saved.brandName, brandLabel: saved.brandLabel, seoSettings: saved.seoSettings }));
    return { ok: true, data: saved };
  };

  const saveStoreConfiguration = async () => {
    if (storeSaveBusyRef.current || maintenanceSaveBusy || !isAdmin || !catalogLoaded) return;
    const nextStoreSettings = mergeStoreSettings({ ...storeDraft,
      brandName: storeSettingsRef.current.brandName, brandLabel: storeSettingsRef.current.brandLabel,
      seoSettings: storeSettingsRef.current.seoSettings });
    storeSaveBusyRef.current = true;
    setStoreSaveBusy(true);
    setEditorMessage("Guardando ajustes, tarifas y portada...");
    setEditorError("");
    try {
      const storeImages = await moveInlineImages([
        nextStoreSettings.outerwearFinder.image,
        ...nextStoreSettings.heroSlides.map((slide) => slide.image),
      ]);
      if (storeImages.moved) {
        const withMovedImages = (settings) => ({
          ...settings,
          outerwearFinder: { ...settings.outerwearFinder, image: storeImages.replace(settings.outerwearFinder?.image) },
          heroSlides: (settings.heroSlides || []).map((slide) => ({ ...slide, image: storeImages.replace(slide.image) })),
        });
        Object.assign(nextStoreSettings, withMovedImages(nextStoreSettings));
        setStoreDraft(withMovedImages);
      }
      if (nextStoreSettings.heroSlides.some((slide) => isLegacyInlineCatalogImage(slide.image))) {
        // The server only accepts addresses for the cover: sent like this, the
        // photo would be lost and a stock one would take its place.
        const message = "No pudimos subir la foto de portada. Tus cambios siguen aquí; vuelve a guardar.";
        setEditorMessage("");
        setEditorError(message);
        showToastMessage(message, "error");
        return;
      }
      const syncResult = await syncCatalogSnapshot({
        storeSettings: nextStoreSettings,
      }, { silent: true, updateMaintenanceSettings: true });
      if (!syncResult.ok) {
        setEditorMessage("");
        setEditorError(syncResult.message || "No pudimos guardar la configuración. Tus cambios siguen en el formulario para reintentar.");
        showToastMessage(syncResult.message || "No pudimos guardar la configuración. Vuelve a intentarlo.", "error");
        return;
      }
      const confirmedStoreSettings = syncResult.data?.storeSettings
        ? mergeStoreSettings(syncResult.data.storeSettings)
        : null;
      if (confirmedStoreSettings) {
        setStoreSettings(confirmedStoreSettings);
        storeSettingsRef.current = confirmedStoreSettings;
      }
      const maintenanceConfirmed = confirmedStoreSettings
        && JSON.stringify(confirmedStoreSettings.maintenanceSettings) === JSON.stringify(nextStoreSettings.maintenanceSettings);
      const shippingConfirmed = confirmedStoreSettings
        && JSON.stringify(confirmedStoreSettings.shippingSettings) === JSON.stringify(nextStoreSettings.shippingSettings);
      if (!maintenanceConfirmed || !shippingConfirmed) {
        setEditorMessage("");
        setEditorError("El servidor no confirmó todos los ajustes. Revisa mantenimiento y envíos antes de reintentar.");
        showToastMessage("No pudimos confirmar todos los ajustes guardados.", "error");
        return;
      }
      setStoreDraft(confirmedStoreSettings);
      setEditorMessage("Ajustes de tienda guardados correctamente.");
      setEditorError("");
      showToastMessage(storeImages.pending
        ? "Ajustes guardados. Alguna fotografía no se pudo aligerar; guarda de nuevo para reintentarlo."
        : "Portada, envíos y mantenimiento guardados y sincronizados.", storeImages.pending ? "warning" : "success");
    } catch {
      setEditorMessage("");
      setEditorError("No pudimos guardar la configuración. Revisa tu conexión y vuelve a intentarlo.");
      showToastMessage("No pudimos guardar la configuración. Tus cambios siguen disponibles.", "error");
    } finally {
      storeSaveBusyRef.current = false;
      setStoreSaveBusy(false);
    }
  };

  const saveMaintenanceConfiguration = async (settings) => {
    if (maintenanceSaveBusy || storeSaveBusyRef.current || !isAdmin || !catalogLoaded) return;
    setMaintenanceSaveBusy(true);
    try {
      const result = await syncMaintenanceState(normalizeMaintenanceSettings(settings));
      if (!result.ok) {
        showToastMessage(result.message || "No se pudo guardar el mantenimiento. Reintenta.", "error");
        return;
      }
      const maintenanceSettings = normalizeMaintenanceSettings(result.data.maintenanceSettings);
      storeSettingsRef.current = { ...storeSettingsRef.current, maintenanceSettings };
      setStoreSettings((previous) => ({ ...previous, maintenanceSettings }));
      setStoreDraft((previous) => ({ ...previous, maintenanceSettings }));
      adoptCatalogVersion(result.data.catalogVersion);
      realtimeSyncVersionsRef.current.catalog = Number(result.data.catalogVersion);
      showToastMessage(maintenanceSettings.enabled ? "Mantenimiento activado. El administrador conserva el acceso." : "Tienda abierta. Mantenimiento desactivado.", "success");
    } catch {
      showToastMessage("No se pudo guardar el mantenimiento. Revisa tu conexión y reintenta.", "error");
    } finally {
      setMaintenanceSaveBusy(false);
    }
  };

  const updateOrderStatus = async (orderId, nextStatus) => {
    const targetOrder = orderHistory.find((order) => order.id === orderId);
    const normalizedStatus = normalizeOrderStatusForOrder(nextStatus, targetOrder?.deliveryType || "delivery");
    const response = await updateServerOrder({
      orderId,
      status: normalizedStatus,
    });
    if (!response.ok) {
      showToastMessage(response.message || "No pudimos actualizar el estado del pedido.", "error");
      return;
    }
    if (Array.isArray(response.orderHistory)) {
      setOrderHistory(response.orderHistory.map(normalizeOrderRecord));
      setLiveOrdersUpdatedAt(new Date().toISOString());
    }
    const serverMessage = sanitizeLine(response.message || "");
    const serverWarning = sanitizeLine(response.warning || "");
    const summaryMessage = serverMessage || `Estado del pedido actualizado a "${normalizedStatus}".`;
    setEditorMessage(summaryMessage);
    setEditorError("");
    showToastMessage(summaryMessage, "success");
    if (serverWarning) {
      showToastMessage(serverWarning, "warning");
    }
  };

  const bulkUpdateOrderStatus = async (orderIds = [], nextStatus) => {
    const idSet = new Set((Array.isArray(orderIds) ? orderIds : []).map(String).filter(Boolean));
    if (!idSet.size) return { ok: false, updated: 0, message: "No hay pedidos seleccionados." };
    if (idSet.size > 25) return { ok: false, updated: 0, message: "Selecciona un máximo de 25 pedidos por lote." };
    const selectedOrders = orderHistory.filter((order) => idSet.has(String(order.id)));
    let updated = 0;
    let latestHistory = null;
    for (const order of selectedOrders) {
      const normalizedStatus = normalizeOrderStatusForOrder(nextStatus, order.deliveryType || "delivery");
      const response = await updateServerOrder({ orderId: order.id, status: normalizedStatus });
      if (!response.ok) {
        const message = updated > 0
          ? `${updated} pedido(s) se actualizaron antes del error. ${response.message || "Revisa el resto y reintenta."}`
          : (response.message || "No pudimos actualizar los pedidos seleccionados.");
        if (Array.isArray(latestHistory)) setOrderHistory(latestHistory.map(normalizeOrderRecord));
        showToastMessage(message, "error");
        return { ok: false, updated, message };
      }
      updated += 1;
      if (Array.isArray(response.orderHistory)) latestHistory = response.orderHistory;
    }
    if (Array.isArray(latestHistory)) {
      setOrderHistory(latestHistory.map(normalizeOrderRecord));
      setLiveOrdersUpdatedAt(new Date().toISOString());
    }
    const message = `${updated} pedido(s) actualizados a “${normalizeOrderStatusForOrder(nextStatus)}”.`;
    setEditorMessage(message);
    setEditorError("");
    showToastMessage(message, "success");
    return { ok: true, updated };
  };
  const clearAdminOrderFilters = () => {
    setOrderSearch("");
    setOrderStatusFilter("all");
    setOrderDeliveryFilter("all");
    setOrderDateFilter("all");
    setOrderCustomerFilter("");
  };

  const scheduleOrderPatchSync = (orderId, patch) => {
    if (orderDeletionLocksRef.current.has(orderId)) return;
    const currentTimer = orderPatchTimersRef.current.get(orderId);
    if (currentTimer?.id) {
      window.clearTimeout(currentTimer.id);
    }
    const mergedPatch = {
      ...(currentTimer?.patch || {}),
      ...patch,
    };
    setOrderPatchStateById((previous) => ({ ...previous, [orderId]: { status: "pending", patch: mergedPatch } }));
    const timerId = window.setTimeout(async () => {
      const entry = orderPatchTimersRef.current.get(orderId);
      if (!entry || entry.id !== timerId) return;
      entry.promise = updateServerOrder({
        orderId,
        ...mergedPatch,
      });
      const response = await entry.promise;
      if (orderDeletionLocksRef.current.has(orderId)
        || orderPatchTimersRef.current.get(orderId) !== entry) return;
      if (!response.ok) {
        setOrderPatchStateById((previous) => ({ ...previous, [orderId]: { status: "error", patch: mergedPatch, message: response.message || "No pudimos sincronizar los cambios." } }));
        showToastMessage(response.message || "No pudimos sincronizar los cambios del pedido.", "error");
      } else {
        if (Array.isArray(response.orderHistory)) {
          setOrderHistory(response.orderHistory.map(normalizeOrderRecord));
          setLiveOrdersUpdatedAt(new Date().toISOString());
        }
        setOrderPatchStateById((previous) => ({ ...previous, [orderId]: { status: "saved", patch: {} } }));
      }
      orderPatchTimersRef.current.delete(orderId);
    }, 450);
    orderPatchTimersRef.current.set(orderId, {
      id: timerId,
      patch: mergedPatch,
    });
  };

  const updateOrderGuide = async (orderId, guideNumber) => {
    const safeGuideNumber = sanitizeLine(guideNumber);
    let safeCourierName = undefined;
    let actualGuide = safeGuideNumber;

    if (safeGuideNumber.includes(":")) {
      const parts = safeGuideNumber.split(":");
      const extractedCourier = sanitizeLine(parts[0]);
      const extractedGuide = sanitizeLine(parts.slice(1).join(":"));
      if (extractedGuide) {
        safeCourierName = extractedCourier;
        actualGuide = extractedGuide;
      }
    }

    setOrderHistory((previous) => previous.map((order) => {
      if (order.id !== orderId) return order;
      return {
        ...order,
        guideNumber: actualGuide,
        ...(safeCourierName ? { courierName: safeCourierName } : {}),
      };
    }));
    scheduleOrderPatchSync(orderId, {
      guideNumber: actualGuide,
      ...(safeCourierName ? { courierName: safeCourierName } : {}),
    });
  };

  const updateOrderCourier = async (orderId, courierName) => {
    const safeCourierName = sanitizeLine(courierName);
    setOrderHistory((previous) => previous.map((order) => (
      order.id === orderId ? { ...order, courierName: safeCourierName } : order
    )));
    scheduleOrderPatchSync(orderId, { courierName: safeCourierName });
  };

  const updateOrderInternalNote = (orderId, internalNote) => {
    const safeNote = String(internalNote || "").slice(0, 600);
    setOrderHistory((previous) => previous.map((order) => (
      order.id === orderId ? { ...order, internalNote: safeNote } : order
    )));
    scheduleOrderPatchSync(orderId, { internalNote: safeNote });
  };

  const retryOrderPatch = (orderId) => {
    const failedPatch = orderPatchStateById[orderId]?.patch;
    if (!failedPatch || !Object.keys(failedPatch).length) return;
    scheduleOrderPatchSync(orderId, failedPatch);
  };

  const updateOrderPaymentProof = async (orderId, paymentProof, { immediate = false } = {}) => {
    if (orderDeletionLocksRef.current.has(orderId)) return { ok: false };
    if (!immediate) {
      setOrderHistory((previous) => previous.map((order) => order.id === orderId ? { ...order, paymentProof } : order));
      scheduleOrderPatchSync(orderId, { paymentProof });
      return { ok: true, pending: true };
    }
    const previousPatch = orderPatchTimersRef.current.get(orderId);
    if (previousPatch?.id) window.clearTimeout(previousPatch.id);
    const patch = { ...(previousPatch?.patch || {}), paymentProof };
    const entry = { patch };
    orderPatchTimersRef.current.set(orderId, entry);
    setOrderPatchStateById((previous) => ({ ...previous, [orderId]: { status: "pending", patch } }));
    // Image removals must be acknowledged by the server, not just a local preview.
    entry.promise = (async () => {
      if (previousPatch?.promise) await previousPatch.promise;
      if (orderDeletionLocksRef.current.has(orderId)) return { ok: false };
      return updateServerOrder({ orderId, ...patch });
    })();
    const response = await entry.promise;
    if (orderDeletionLocksRef.current.has(orderId)
      || orderPatchTimersRef.current.get(orderId) !== entry) return response;
    orderPatchTimersRef.current.delete(orderId);
    if (!response.ok) {
      const message = response.message || "No pudimos guardar el comprobante.";
      setOrderPatchStateById((previous) => ({ ...previous, [orderId]: { status: "error", patch, message } }));
      showToastMessage(message, "error");
      return response;
    }
    if (Array.isArray(response.orderHistory)) {
      setOrderHistory(response.orderHistory.map(normalizeOrderRecord));
      setLiveOrdersUpdatedAt(new Date().toISOString());
    }
    setOrderPatchStateById((previous) => ({ ...previous, [orderId]: { status: "saved", patch: {} } }));
    return response;
  };

  const clearOrderPaymentProof = async (orderId) => {
    const response = await updateOrderPaymentProof(orderId, "", { immediate: true });
    if (!response.ok) return;
    setEditorMessage("La foto del comprobante fue eliminada.");
    setEditorError("");
    showToastMessage("Comprobante eliminado.", "success");
  };

  const handleOrderProofUpload = async (orderId, event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const image = await fileToDataUrl(file);
      const response = await updateOrderPaymentProof(orderId, image, { immediate: true });
      if (response.ok) showToastMessage("Comprobante cargado correctamente.", "success");
    } catch (error) {
      const message = error instanceof Error ? error.message : "No pudimos cargar el comprobante.";
      setEditorError(message);
      showToastMessage(message, "error");
    }
    event.target.value = "";
  };

  const bulkDeleteOrders = async (orderIds = []) => {
    const ids = [...new Set(orderIds.map(String))];
    if (!ids.length || ids.length > 25) return { ok: false, message: "Selecciona entre 1 y 25 pedidos." };
    if (orderDeleteConfirmationRef.current || ids.some((id) => orderDeletionLocksRef.current.has(id))) {
      return { ok: false, message: "Espera a que termine la eliminación en curso." };
    }
    orderDeleteConfirmationRef.current = true;
    try {
      const confirmed = await requestDestructiveConfirmation({
        title: `¿Eliminar ${ids.length} pedido${ids.length === 1 ? "" : "s"}?`,
        description: "Se borrarán solo los pedidos seleccionados, sus comprobantes y sus copias en los respaldos internos. Desaparecerán del historial del cliente y se reintegrará el stock reservado cuando corresponda. Las fotos del catálogo se conservarán. Esta acción no se puede deshacer.",
        confirmLabel: `Eliminar ${ids.length} pedido${ids.length === 1 ? "" : "s"} y adjuntos`,
        cancelLabel: "Conservar pedidos",
      });
      if (!confirmed) return { ok: false, cancelled: true };
      for (const id of ids) orderDeletionLocksRef.current.add(id);
      setDeletingOrderIds((previous) => [...new Set([...previous, ...ids])]);
      // Block edits first, then finish already-started saves before the single batch request.
      const pendingSaves = [];
      for (const id of ids) {
        const pending = orderPatchTimersRef.current.get(id);
        if (pending?.id) window.clearTimeout(pending.id);
        if (pending?.promise) pendingSaves.push(pending.promise);
      }
      await Promise.all(pendingSaves);
      for (const id of ids) orderPatchTimersRef.current.delete(id);
      const response = await deleteServerOrders({ orderIds: ids });
      if (!response.ok) return response;
      if (Array.isArray(response.orderHistory)) {
        setOrderHistory(response.orderHistory.map(normalizeOrderRecord));
        setLiveOrdersUpdatedAt(new Date().toISOString());
      }
      setOrderPatchStateById((previous) => {
        const next = { ...previous };
        for (const id of ids) delete next[id];
        return next;
      });
      const message = response.deleted
        ? `${response.deleted} pedido${response.deleted === 1 ? "" : "s"} y sus adjuntos eliminados.${response.missingIds?.length ? " Los demás ya no existían." : ""}`
        : "Los pedidos seleccionados ya habían sido eliminados.";
      setEditorMessage(message);
      setEditorError("");
      return { ...response, message };
    } catch {
      return { ok: false, message: "La conexión falló. Los pedidos siguen seleccionados para que puedas reintentar." };
    } finally {
      orderDeleteConfirmationRef.current = false;
      for (const id of ids) orderDeletionLocksRef.current.delete(id);
      setDeletingOrderIds((previous) => previous.filter((id) => !ids.includes(String(id))));
    }
  };

  const deleteOrder = async (orderId) => {
    const target = orderHistory.find((order) => order.id === orderId);
    if (!target || orderDeleteConfirmationRef.current || orderDeletionLocksRef.current.has(orderId)) return;
    orderDeleteConfirmationRef.current = true;
    let confirmed;
    try {
      confirmed = await requestDestructiveConfirmation({
        title: `¿Eliminar el pedido ${target.code}?`,
        description: "Se borrarán el pedido, sus comprobantes y sus copias en los respaldos internos. También desaparecerá del historial del cliente. Las fotos del catálogo no se eliminarán. Esta acción no se puede deshacer.",
        confirmLabel: "Eliminar pedido y adjuntos",
        cancelLabel: "Conservar pedido",
      });
    } finally {
      orderDeleteConfirmationRef.current = false;
    }
    if (!confirmed) return;
    orderDeletionLocksRef.current.add(orderId);
    setDeletingOrderIds((previous) => [...previous, orderId]);
    try {
      const pendingPatch = orderPatchTimersRef.current.get(orderId);
      if (pendingPatch?.id) window.clearTimeout(pendingPatch.id);
      // Finish any already-started save before deleting; it must not restore stale UI data.
      if (pendingPatch?.promise) await pendingPatch.promise;
      orderPatchTimersRef.current.delete(orderId);
      const response = await deleteServerOrder({ orderId });
      if (!response.ok) {
        showToastMessage(response.message || "No pudimos eliminar el pedido y sus adjuntos.", "error");
        return;
      }
      if (Array.isArray(response.orderHistory)) {
        setOrderHistory(response.orderHistory.map(normalizeOrderRecord));
        setLiveOrdersUpdatedAt(new Date().toISOString());
      }
      setOrderPatchStateById((previous) => {
        const next = { ...previous };
        delete next[orderId];
        return next;
      });
      setEditorMessage(`Pedido ${target.code} y sus adjuntos eliminados.`);
      setEditorError("");
      showToastMessage(`Pedido ${target.code} y sus adjuntos eliminados.`, "success");
    } catch {
      showToastMessage("No pudimos eliminar el pedido. Inténtalo nuevamente.", "error");
    } finally {
      orderDeletionLocksRef.current.delete(orderId);
      setDeletingOrderIds((previous) => previous.filter((id) => id !== orderId));
    }
  };

  const handleHeroSlideClick = (slide) => {
    if (!slide) return;

    if (slide.targetUrl?.trim()) {
      launchExternalUrl(slide.targetUrl.trim());
      return;
    }

    if (slide.linkedProductId) {
      const product = products.find((entry) => String(entry.id) === String(slide.linkedProductId));
      if (product) {
        openProductDetail(product);
      }
    }
  };

  const checkoutDisabled = Boolean(checkoutBusy || couponBusy || couponBlocksCheckout);
  const mobileStoreHeader = (
    <MobileStoreHeader brandName={storeSettings.brandName} count={totalItems} menuOpen={showMobileNav}
      onHome={() => { if (selectedProduct) closeProductModal(); handleGoHome(); }}
      onMenu={() => { if (selectedProduct) closeProductModal(); setShowMobileNav(previous => !previous); }}
      onBack={() => {
        if (typeof window !== "undefined" && window.history.state?.[PRODUCT_PAGE_HISTORY_KEY]) {
          leaveHistoryEntries(window.history.state[PRODUCT_DEPTH_HISTORY_KEY]);
          return;
        }
        closeProductModal({ returnToCart: true });
      }}
      onAccount={() => {
        if (currentUser) openProfileModal("datos");
        else openUserAuth({ mode: "login" });
      }}
      onCart={() => {
        if (selectedProduct && editingCartItemKey) closeProductModal({ returnToCart: true });
        else openCartPage();
      }} />
  );
  const maintenanceActive = storeSettings.maintenanceSettings.enabled && !isAdmin;
  const adminWorkspaceActive = Boolean(showAdminPanel && isAdmin);
  const routeNotFound = catalogReady
    && !KNOWN_DIRECT_ROUTES.has(normalizedPathname)
    && !adminRouteActive
    && (!productRouteSlug || (catalogLoaded && !routedProduct));

  const returnHomeFromRoute = () => {
    if (typeof window !== "undefined") {
      window.history.pushState({}, document.title, "/");
    }
    setPathname("/");
  };

  const legalPage = legalRouteTab ? (
    <ErrorBoundary onReset={closeLegalDocument}>
      <Suspense fallback={<main id="legal-content" className="legal-page container" style={{ minHeight: "80vh" }} aria-busy="true" />}>
        <LegalPage
          tab={legalRouteTab}
          onTabChange={openLegalDocument}
          onBack={closeLegalDocument}
          onOpenOrders={openOrdersPage}
          brandName={storeSettings.brandName || "Adriego Store"}
          contactSettings={publicContactSettings}
        />
      </Suspense>
    </ErrorBoundary>
  ) : null;

  if (normalizedPathname === "/error-preview") {
    return (
      <>
        <PortraitOrientationGuard brandName={storeSettings.brandName} />
        <ErrorBoundary onReset={returnHomeFromRoute}>
          <ErrorPreviewThrower />
        </ErrorBoundary>
      </>
    );
  }

  if (routeNotFound) {
    return (
      <>
        <PortraitOrientationGuard brandName={storeSettings.brandName} />
        <RouteNotFound onReturnHome={returnHomeFromRoute} />
      </>
    );
  }

  // Shared link to a garment while the store does not answer: the garment opens
  // by itself as soon as the catalog arrives.
  if (productRouteSlug && !catalogLoaded && catalogError) {
    return (
      <>
        <PortraitOrientationGuard brandName={storeSettings.brandName} />
        <RouteNotFound
          title="Aún no podemos mostrar esta prenda"
          message="No hay conexión con la tienda. Seguimos intentando y se abrirá sola en cuanto vuelva."
          onReturnHome={returnHomeFromRoute}
        />
      </>
    );
  }

  return (
    <>
      <PortraitOrientationGuard brandName={storeSettings.brandName} />
      {selectedProduct && !maintenanceActive && (
        <ErrorBoundary onReset={() => closeProductModal({ returnToCart: true })}>
          <Suspense fallback={null}>
            <ProductModal
              distinctiveLabels={distinctiveLabels}
              mobileHeader={mobileStoreHeader}
              interactionSuspended={showUserAuth || showProfileModal || showProfileQuickMenu}
              product={projectCartStock(selectedProduct, cartStockSnapshot)}
              selection={selectedProduct ? selections[selectedProduct.id] : null}
              recommendations={recommendedProducts.slice(0, 4)}
              onOpenRecommendation={openRecommendedProduct}
              onOpenLegal={openLegalDocument}
              contactSettings={publicContactSettings}
              onClose={() => closeProductModal({ returnToCart: true })}
              onChange={handleSelection}
              cartEditMode={Boolean(editingCartItemKey)}
              cartEditQuantity={cart.find(item => item.key === editingCartItemKey)?.quantity || 1}
              onAddToCart={(product, animationMeta, selectionOverride) => {
                const wasEditingCartItem = Boolean(editingCartItemKey);
                const updated = addToCart(product, animationMeta, selectionOverride);
                if (wasEditingCartItem && updated) {
                  closeProductModal({ returnToCart: true });
                }
              }}
              isAdmin={isAdmin}
              onEditProduct={(product) => {
                startEditingProduct(product);
                setSelectedProduct(null);
              }}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {flyToCartFx && (
          <img
            key={flyToCartFx.id}
            aria-hidden="true"
            src={flyToCartFx.image}
            alt=""
            className="fly-to-cart-thumb"
            style={{
              left: flyToCartFx.startX,
              top: flyToCartFx.startY,
              "--fly-x": `${flyToCartFx.endX - flyToCartFx.startX}px`,
              "--fly-y": `${flyToCartFx.endY - flyToCartFx.startY}px`,
            }}
          />
      )}

      <div className="confetti-root" aria-hidden="true">
        {confettiBursts.map((burst) => (
          <ConfettiBurst key={burst.id} id={burst.id} tone={burst.tone} />
        ))}
      </div>

      {(showCartSummary || cart.length > 0) && !maintenanceActive && (
        <ErrorBoundary onReset={closeCartPage}>
          <Suspense fallback={null}>
            <CartSummaryModal
              key={`cart-summary-${showCartSummary ? "open" : "closed"}-${currentUser?.id || "guest"}`}
              open={showCartSummary}
              onClose={closeCartPage}
              cart={cart}
              subtotal={subtotal}
              discountAmount={discountAmount}
              finalTotal={finalTotal}
              totalItems={totalItems}
              onUpdateQuantity={updateQuantity}
              onRemoveItem={removeItem}
              onOpenItem={openProductFromCartItem}
              onEditItem={startEditingCartItem}
              products={products}
              catalogLoaded={catalogLoaded}
              onCheckout={handleCheckoutViaWhatsApp}
              onSaveCheckoutAddress={saveCheckoutAddressToBook}
              checkoutDisabled={checkoutDisabled}
              requiresLogin={!currentUser?.email}
              couponDraftCode={couponInputCode}
              onCouponDraftChange={setCouponInputCode}
              onApplyCoupon={applyCouponFromInput}
              onRemoveCoupon={clearActiveCoupon}
              couponState={activeCouponCode ? appliedCouponState : null}
              hasActiveCoupon={Boolean(activeCouponCode)}
              couponBusy={couponBusy}
              checkoutBusy={checkoutBusy}
              onCheckAvailability={verifyCheckoutAvailability}
              onBrowseCatalog={browseCatalogFromModal}
              currentUser={currentUser}
              savedAddresses={currentUserAddressBook}
              contactSettings={publicContactSettings}
              storeSettings={storeSettings}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {showFavoritesPanel && !maintenanceActive && (
        <ErrorBoundary onReset={closeFavoritesPage}>
          <Suspense fallback={null}>
            <FavoritesModal
              open={showFavoritesPanel}
              onClose={closeFavoritesPage}
              favorites={favorites}
              products={products}
              loadState={catalogLoaded ? "ready" : catalogError ? "unanswered" : "loading"}
              onOpenProduct={(product) => openProductDetail(product)}
              onToggleFavorite={toggleFavorite}
              onBrowseCatalog={browseCatalogFromModal}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {showProfileQuickMenu && (
        <ErrorBoundary onReset={() => setShowProfileQuickMenu(false)}>
          <Suspense fallback={null}>
            <ProfileQuickMenu
              open={showProfileQuickMenu}
              position={profileQuickMenuPosition}
              onClose={() => setShowProfileQuickMenu(false)}
              onOpenSection={openProfileActionFromMenu}
              onOpenOrders={openOrdersFromProfileMenu}
              onLogout={() => { void handleUserLogout(); }}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      <ErrorBoundary onReset={() => { setShowUserAuth(false); setShowProfileModal(false); }}>
        <Suspense fallback={null}>
          {showUserAuth && (
            <UserAuthSheet
              open={showUserAuth}
              mode={authMode}
              form={authForm}
              validation={authValidation}
              canSubmit={authValidation.canSubmit}
              error={authError}
              busy={authBusy}
              passwordVisible={authPasswordVisible}
              resetEmailLocked={authResetEmailLocked}
              onClose={closeUserAuth}
              onModeChange={(nextMode) => {
                setAuthMode(nextMode);
                setAuthResetEmailLocked(false);
                setAuthError("");
                setAuthBusy(false);
                setAuthPasswordVisible(false);
                setAuthForm((previous) => ({ ...previous, password: "", confirmPassword: "", resetToken: nextMode === "reset" ? previous.resetToken : "" }));
              }}
              onFieldChange={handleAuthFieldChange}
              onTogglePasswordVisibility={() => setAuthPasswordVisible((previous) => !previous)}
              onSubmit={handleUserAuthSubmit}
            />
          )}

          {showProfileModal && (
            <ProfileModal
              open={showProfileModal}
              onClose={() => {
                setShowProfileModal(false);
                setProfileFeedback(null);
                setPasswordFeedback(null);
                resetAddressBookEditor();
              }}
              activeSection={profileModalSection}
              profileDraft={profileDraft}
              onFieldChange={handleProfileFieldChange}
              onSaveProfile={handleSaveProfile}
              addressBookDraft={addressBookDraft}
              addressBookEditingId={addressBookEditingId}
              onAddressBookDraftChange={handleAddressBookDraftFieldChange}
              onResetAddressBookDraft={resetAddressBookEditor}
              onSaveAddressBookEntry={handleSaveAddressBookEntry}
              onEditAddressBookEntry={handleEditAddressBookEntry}
              onDeleteAddressBookEntry={handleDeleteAddressBookEntry}
              onSelectAddressBookEntry={handleSelectAddressBookEntry}
              profileFeedback={profileFeedback}
              passwordDraft={passwordDraft}
              onPasswordFieldChange={handlePasswordFieldChange}
              onChangePassword={handleChangePassword}
              passwordFeedback={passwordFeedback}
            />
          )}
        </Suspense>
      </ErrorBoundary>

      {!adminRouteActive && !maintenanceActive && orderSuccessModal.open && orderSuccessModal.order && (
        <ErrorBoundary
          onReset={() => setOrderSuccessModal(
            normalizePendingWhatsAppConfirmation(
              readStorage(STORAGE_KEYS.pendingWhatsAppConfirmation, null),
            ) || createEmptyPendingWhatsAppConfirmation()
          )}
        >
          <Suspense fallback={null}>
            <OrderSuccessRedirectModal
              open={orderSuccessModal.open}
              order={orderSuccessModal.order}
              whatsappUrl={orderSuccessModal.whatsappUrl}
              whatsappOpened={orderSuccessModal.whatsappOpened}
              isMobile={isMobileViewport}
              onConfirmSent={handleConfirmOrderSuccessWhatsAppSent}
              onDismiss={handleDismissTransferOrderSuccess}
              onWhatsAppOpened={handleMarkOrderSuccessWhatsAppOpened}
              onLaunchWhatsApp={handleLaunchOrderSuccessWhatsApp}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {showOrdersModal && (
        <ErrorBoundary onReset={closeOrdersPage}>
          <Suspense fallback={null}>
            <OrdersModal
              open={showOrdersModal}
              onClose={closeOrdersPage}
              orders={customerOrders}
              loadState={userSessionReady || guestOrderId ? ordersLoadState : ordersUnanswered ? "unanswered" : "loading"}
              onRetry={() => refreshOrdersFromServer({ silent: true, force: true, preferCache: false })}
              contactSettings={publicContactSettings}
              onSearchChange={setUserOrderSearch}
              searchValue={userOrderSearch}
              onCopyOrderCode={handleCopyOrderCode}
              onOpenOrderWhatsApp={handleOpenOrderWhatsApp}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {showAdminPanel && isAdmin && (
        <ErrorBoundary onReset={requestCloseAdminPanel}>
          <Suspense fallback={null}>
            <ExternalAdminPanelModal
              open={showAdminPanel && isAdmin}
              onClose={requestCloseAdminPanel}
              adminTab={adminTab}
              setAdminTab={requestAdminTabChange}
              editorMessage={editorMessage}
              editorError={editorError}
              realtimeSyncStatus={realtimeSyncStatus}
              retryRealtimeSync={() => setRealtimeSyncRetryKey((current) => current + 1)}
              adminProductCount={adminProductCount}
              adminColorVariantCount={adminColorVariantCount}
              adminPhotoCount={adminPhotoCount}
              adminOutOfStockCount={adminOutOfStockCount}
              adminLowStockCount={adminLowStockCount}
              adminPendingOrders={adminPendingOrders}
              adminRegisteredUsers={adminRegisteredUsers}
              adminOrdersToday={adminOrdersToday}
              adminRevenueTotal={adminRevenueTotal}
              adminAverageOrderTotal={adminAverageOrderTotal}
              adminCatalogQuery={adminCatalogQuery}
              setAdminCatalogQuery={setAdminCatalogQuery}
              onSaveOffers={saveOffersFromAdmin}
              onImportCatalog={importCatalogProducts}
              onCreatePhotoDraft={createProductFromPhotoBatch}
              onAdjustInventory={adjustInventory}
              physicalStockEvents={physicalStockEvents}
              offersSaving={offerSaveBusy}
              adminCatalogProducts={adminCatalogProducts}
              products={products}
              startEditingProduct={startEditingProduct}
              duplicateProduct={duplicateProductForAdmin}
              handleDeleteProduct={handleDeleteProduct}
              bulkDeleteCatalogProducts={bulkDeleteCatalogProducts}
              bulkSetCatalogFeatured={bulkSetCatalogFeatured}
              bulkSetCatalogVisibility={bulkSetCatalogVisibility}
              toggleProductPublicVisibility={toggleProductPublicVisibility}
              toggleProductFeatured={toggleProductFeatured}
              changeCatalogPrincipalColor={changeCatalogPrincipalColor}
              productForm={productForm}
              productSaveBusy={productSaveBusy}
              productDraftRecovery={productDraftRecovery}
              productDraftSavedAt={productDraftSavedAt}
              productDraftSaveError={productDraftSaveError}
              hasUnsavedProductChanges={hasUnsavedProductChanges}
              restoreProductDraft={restoreProductDraft}
              discardProductDraft={discardProductDraft}
              resetEditor={resetEditor}
              handleProductFieldChange={handleProductFieldChange}
              setContactDraft={setContactDraft}
              contactDraft={contactDraft}
              contactSettings={contactSettings}
              saveContactConfiguration={saveContactConfiguration}
              contactSaveBusy={contactSaveBusy}
              bankQrUploadBusy={bankQrUploadBusy}
              contactSyncFeedback={contactSyncFeedback}
              addColorVariant={addColorVariant}
              handleColorFieldChange={handleColorFieldChange}
              removeColorVariant={removeColorVariant}
              handleColorFilesUpload={handleColorFilesUpload}
              onMigrateLegacyImages={migrateLegacyColorImages}
              onMigrateAllLegacyImages={migrateAllLegacyImages}
              catalogImageUploadStateByColor={catalogImageUploadStateByColor}
              cancelCatalogImageUpload={cancelCatalogImageUpload}
              addImageField={addImageField}
              handleColorImageChange={handleColorImageChange}
              moveImageField={moveImageField}
              removeImageField={removeImageField}
              saveProduct={saveProduct}
              couponSaveBusy={couponSaveBusy}
              setStoreDraft={setStoreDraft}
              storeDraft={storeDraft}
              storeSettings={storeSettings}
              onSaveBrandSeo={saveBrandSeoConfiguration}
              maintenanceEnabled={storeSettings.maintenanceSettings.enabled}
              maintenanceSaveBusy={maintenanceSaveBusy}
              onSaveMaintenance={saveMaintenanceConfiguration}
              handleStoreSlideImageUpload={handleStoreSlideImageUpload}
              handleOuterwearFinderImageUpload={handleOuterwearFinderImageUpload}
              handleBankImageUpload={handleBankImageUpload}
              saveStoreConfiguration={saveStoreConfiguration}
              storeSaveBusy={storeSaveBusy}
              addHeroSlide={addHeroSlide}
              removeHeroSlide={removeHeroSlide}
              previewColor={previewColor}
              setPreviewColor={setPreviewColor}
              previewImageIndex={previewImageIndex}
              setPreviewImageIndex={setPreviewImageIndex}
              filteredOrderHistory={filteredOrderHistory}
              orderSearch={orderSearch}
              setOrderSearch={setOrderSearch}
              orderStatusFilter={orderStatusFilter}
              setOrderStatusFilter={setOrderStatusFilter}
              orderDeliveryFilter={orderDeliveryFilter}
              setOrderDeliveryFilter={setOrderDeliveryFilter}
              orderDateFilter={orderDateFilter}
              setOrderDateFilter={setOrderDateFilter}
              orderCustomerFilter={orderCustomerFilter}
              setOrderCustomerFilter={setOrderCustomerFilter}
              clearAdminOrderFilters={clearAdminOrderFilters}
              adminOrderCustomerOptions={adminOrderCustomerOptions}
              updateOrderStatus={updateOrderStatus}
              bulkUpdateOrderStatus={bulkUpdateOrderStatus}
              bulkDeleteOrders={bulkDeleteOrders}
              updateOrderGuide={updateOrderGuide}
              updateOrderCourier={updateOrderCourier}
              updateOrderInternalNote={updateOrderInternalNote}
              orderPatchStateById={orderPatchStateById}
              retryOrderPatch={retryOrderPatch}
              updateOrderPaymentProof={updateOrderPaymentProof}
              clearOrderPaymentProof={clearOrderPaymentProof}
              handleOrderProofUpload={handleOrderProofUpload}
              deleteOrder={deleteOrder}
              deletingOrderIds={deletingOrderIds}
              liveOrdersEnabled={liveOrdersEnabled}
              setLiveOrdersEnabled={setLiveOrdersEnabled}
              liveOrdersRefreshing={liveOrdersRefreshing}
              liveOrdersUpdatedAt={liveOrdersUpdatedAt}
              orderLiveAlert={orderLiveAlert}
              clearOrderLiveAlert={() => setOrderLiveAlert(null)}
              refreshOrdersFromServer={refreshOrdersFromServer}
              onCopyOrderCode={handleCopyOrderCode}
              productTypeOptions={productTypeOptions}
              customProductTypeInput={customProductTypeInput}
              setCustomProductTypeInput={setCustomProductTypeInput}
              addManagedProductType={addManagedProductType}
              filterTagOptions={filterTagOptions}
              customFilterTagInput={customFilterTagInput}
              setCustomFilterTagInput={setCustomFilterTagInput}
              addManagedFilterTag={addManagedFilterTag}
              appendFilterTagToForm={appendFilterTagToForm}
              removeFilterTagFromForm={removeFilterTagFromForm}
              addSizeRow={addSizeRow}
              addSizeToAllColors={addSizeToAllColors}
              removeSizeFromAllColors={removeSizeFromAllColors}
              handleSizeRowChange={handleSizeRowChange}
              removeSizeRow={removeSizeRow}
              productTypeRecords={productTypeRecords}
              filterTagRecords={filterTagRecords}
              handleManagedProductTypeDraftChange={handleManagedProductTypeDraftChange}
              saveManagedProductType={saveManagedProductType}
              deleteManagedProductType={deleteManagedProductType}
              toggleManagedProductTypeActive={toggleManagedProductTypeActive}
              bulkSetManagedProductTypesActive={bulkSetManagedProductTypesActive}
              bulkDeleteManagedProductTypes={bulkDeleteManagedProductTypes}
              handleManagedFilterTagDraftChange={handleManagedFilterTagDraftChange}
              saveManagedFilterTag={saveManagedFilterTag}
              deleteManagedFilterTag={deleteManagedFilterTag}
              toggleManagedFilterTagActive={toggleManagedFilterTagActive}
              bulkSetManagedFilterTagsActive={bulkSetManagedFilterTagsActive}
              bulkDeleteManagedFilterTags={bulkDeleteManagedFilterTags}
              coupons={coupons}
              couponDraft={couponDraft}
              couponEditorMessage={couponEditorMessage}
              couponEditorError={couponEditorError}
              handleCouponDraftFieldChange={handleCouponDraftFieldChange}
              toggleCouponDraftProduct={toggleCouponDraftProduct}
              toggleCouponDraftProductType={toggleCouponDraftProductType}
              saveCoupon={saveCoupon}
              resetCouponDraft={resetCouponDraft}
              startEditingCoupon={startEditingCoupon}
              toggleCouponActive={toggleCouponActive}
              deleteCoupon={deleteCoupon}
              securityMetrics={securityMetrics}
              securityMetricsBusy={securityMetricsBusy}
              securityMetricsResetBusy={securityMetricsResetBusy}
              securityMetricsError={securityMetricsError}
              securityMetricsUpdatedAt={securityMetricsUpdatedAt}
              refreshSecurityMetrics={refreshSecurityMetrics}
              resetSecurityMetricsData={resetSecurityMetricsData}
              adminUsers={adminUsers}
              adminUsersBusy={adminUsersBusy}
              adminUsersError={adminUsersError}
              adminUsersSearch={adminUsersSearch}
              setAdminUsersSearch={setAdminUsersSearch}
              refreshAdminUsers={refreshAdminUsers}
              saveAdminUser={saveAdminUser}
              removeAdminUser={removeAdminUser}
              sendAdminUserResetLink={sendAdminUserResetLink}
              copyAdminUserResetLink={copyAdminUserResetLink}
              requestDestructiveConfirmation={requestDestructiveConfirmation}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {destructiveConfirmation && <Suspense fallback={null}><ConfirmModal
        open={Boolean(destructiveConfirmation)}
        title={destructiveConfirmation?.title || "¿Confirmar acción?"}
        description={destructiveConfirmation?.description || "Esta acción no se puede deshacer."}
        confirmLabel={destructiveConfirmation?.confirmLabel || "Eliminar"}
        cancelLabel={destructiveConfirmation?.cancelLabel || "Cancelar"}
        secondaryLabel={destructiveConfirmation?.secondaryLabel || ""}
        confirmTone={destructiveConfirmation?.confirmTone || "danger"}
        onCancel={() => settleDestructiveConfirmation(false)}
        onSecondary={() => settleDestructiveConfirmation(destructiveConfirmation?.secondaryValue || "secondary")}
        onConfirm={() => settleDestructiveConfirmation(true)}
      >
        {destructiveConfirmation?.content}
      </ConfirmModal></Suspense>}

      {catalogConflict && <Suspense fallback={null}><ConfirmModal
        open={Boolean(catalogConflict)}
        title="Hay una versión más reciente del catálogo"
        description="Otra sesión administrativa guardó cambios antes que tú. Ninguna versión se reemplazará hasta que elijas qué hacer."
        confirmLabel="Cargar versión del servidor"
        cancelLabel="Seguir revisando"
        secondaryLabel={catalogConflictBusy ? "Guardando…" : "Guardar mis cambios"}
        confirmTone="primary"
        onCancel={() => void resolveCatalogConflict("review")}
        onSecondary={() => void resolveCatalogConflict("local")}
        onConfirm={() => void resolveCatalogConflict("server")}
      >
        <p className="confirm-modal-note">
          “Cargar versión del servidor” descarta únicamente los cambios locales pendientes. “Guardar mis cambios” reemplaza la versión del servidor, pero volverá a detenerse si alguien guarda nuevamente mientras decides.
        </p>
      </ConfirmModal></Suspense>}

      {isAdmin && !showAdminPanel && orderLiveAlert && (
        <aside className="global-admin-order-alert" role="status" aria-live="polite">
          <div className="global-admin-order-alert-copy">
            <p className="order-live-alert-kicker">Alerta admin</p>
            <h4 className="order-live-alert-title">
              {orderLiveAlert.totalNew > 1 ? `${orderLiveAlert.totalNew} pedidos nuevos` : "Nuevo pedido recibido"}
            </h4>
            <p className="order-live-alert-copy">
              {orderLiveAlert.orderCode
                ? `Pedido ${orderLiveAlert.orderCode} - ${orderLiveAlert.customerName} - ${currency(orderLiveAlert.total)}`
                : "Hay nuevos pedidos pendientes de revision inmediata."}
            </p>
            <p className="helper-text">Detectado: {formatAdminTimestamp(orderLiveAlert.detectedAt || orderLiveAlert.createdAt)}</p>
          </div>
          <div className="global-admin-order-alert-actions">
            <button
              className="btn btn-primary"
              type="button"
              onClick={() => {
                void requestAdminTabChange("pedidos");
                setShowAdminPanel(true);
              }}
            >
              Ver pedidos
            </button>
            <button className="btn btn-outline" type="button" onClick={() => setOrderLiveAlert(null)}>
              Ocultar
            </button>
          </div>
        </aside>
      )}

      <StoreNotification
        notification={toast}
        onDismiss={dismissToast}
        onOpenCart={openCartPage}
        cartOpen={showCartSummary}
        durationMs={TOAST_DURATION_MS}
      />
      <div className="storefront-shell" onClickCapture={legalRouteTab ? handlePolicyPageAnchor : undefined} aria-hidden={adminWorkspaceActive ? "true" : undefined} inert={adminWorkspaceActive ? true : undefined}>

      {maintenanceActive && legalPage ? legalPage : maintenanceActive ? (
        <MaintenancePage settings={storeSettings.maintenanceSettings} brandName={storeSettings.brandName} whatsappUrl={publicContactSettings.whatsappLink} onOpenOrders={openOrdersPage} onOpenLegal={openLegalDocument} />
      ) : (<>
      {isAdmin && storeSettings.maintenanceSettings.enabled && <aside className="maintenance-admin-banner" role="status">Mantenimiento activo para clientes. Estás viendo la tienda como administrador.</aside>}
      <a className="skip-link" href={legalPage ? "#legal-content" : "#main-content"}>{legalPage ? "Saltar al contenido" : "Saltar al catálogo"}</a>

      <header className="topbar">
        <div className="container nav">
          <div className="nav-brand">
            <button
              type="button"
              className="brand-wordmark-btn"
              onClick={handleGoHome}
              aria-label={`Volver al inicio - ${storeSettings.brandName || "Adriego Store"}`}
            >
              {storeSettings.brandLabel.toLowerCase() !== storeSettings.brandName.toLowerCase() && (
                <p className="brand-label">{storeSettings.brandLabel}</p>
              )}
              <span className="brand-wordmark">{storeSettings.brandName}</span>
            </button>
            <div className="mobile-header-tools" role="group" aria-label="Accesos rápidos">
              <button type="button" className="icon-quick-btn" onClick={openCatalogSearch} aria-label="Buscar prendas">
                <Search size={18} />
              </button>
              <button
                type="button"
                className="icon-quick-btn"
                onClick={(event) => {
                  if (currentUser) {
                    openProfileQuickMenu(event);
                    return;
                  }
                  openUserAuth({ mode: "login" });
                }}
                aria-label={currentUser ? "Mi perfil" : "Ingresar"}
              >
                <UserRound size={18} />
              </button>
              <button
                type="button"
                className="icon-btn nav-menu-toggle"
                onClick={() => setShowMobileNav((previous) => !previous)}
                aria-label={showMobileNav ? "Cerrar menú" : "Abrir menú"}
                aria-expanded={showMobileNav}
              >
                <Menu size={18} />
              </button>
            </div>
          </div>

          <nav className="nav-links">
            <a href="#destacados" onClick={() => setShowMobileNav(false)}>Destacados</a>
            <a href="#coleccion" onClick={() => { document.getElementById("coleccion")?.scrollIntoView({ behavior: "smooth", block: "start" }); setShowMobileNav(false); }}>Colección</a>
            <a href="#coleccion" onClick={() => { setCategory(OFFER_TAB_VALUE); document.getElementById("coleccion")?.scrollIntoView({ behavior: "smooth", block: "start" }); setShowMobileNav(false); }}>Ofertas</a>
            <a href="#contacto" onClick={() => setShowMobileNav(false)}>Contacto</a>
          </nav>

          <div className="nav-actions">
            <div className="nav-icon-actions" role="group" aria-label="Acciones rápidas">
              <button type="button" className="icon-quick-btn" onClick={openCatalogSearch} aria-label="Buscar prendas" title="Buscar prendas">
                <Search size={19} />
              </button>
              <button
                type="button"
                className="icon-quick-btn"
                onClick={(event) => {
                  if (currentUser) {
                    openProfileQuickMenu(event);
                    return;
                  }
                  openUserAuth({ mode: "login" });
                }}
                aria-label={currentUser ? "Mi perfil" : "Ingresar"}
                title={currentUser ? "Mi perfil" : "Ingresar"}
              >
                <UserRound size={19} />
              </button>
              <button type="button" className="icon-quick-btn icon-quick-btn-badge" onClick={openFavoritesPage} aria-label="Favoritos" title="Favoritos">
                <Heart size={19} />
                {favorites.length > 0 && <span className="icon-quick-badge">{Math.min(favorites.length, 99)}</span>}
              </button>
              <button type="button" ref={desktopCartAnchorRef} className="icon-quick-btn icon-quick-btn-badge" onClick={openCartPage} aria-label="Carrito" title="Carrito">
                <ShoppingBag size={19} />
                {totalItems > 0 && <span className="icon-quick-badge">{Math.min(totalItems, 99)}</span>}
              </button>
            </div>

            {!currentUser && !isAdmin && <button type="button" className="btn btn-outline nav-account-inline" onClick={openOrdersPage}>Mis pedidos</button>}
            {currentUser && !isAdmin && (
              <>
                <button className="btn btn-outline nav-account-inline" style={{ padding: "10px 14px" }} onClick={openOrdersPage}>
                  <Package size={14} />
                  Mis pedidos
                </button>
                <button className="btn btn-outline nav-account-inline" style={{ padding: "10px 14px" }} onClick={() => handleUserLogout()}>
                  <X size={14} />
                  Salir
                </button>
              </>
            )}

            {isAdmin && (
              <>
                <button className="btn btn-soft nav-admin-btn" style={{ padding: "10px 14px" }} onClick={() => openAdminPanel()}>
                  <ShieldCheck size={14} />
                  Panel admin
                </button>
                <button className="btn btn-outline nav-admin-btn" style={{ padding: "10px 14px" }} onClick={() => handleAdminLogout()}>
                  <X size={14} />
                  Cerrar sesión
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {showMobileNav && (
          <div
            className="mobile-nav-backdrop"
            onClick={() => setShowMobileNav(false)}
          >
            <nav
              className="mobile-nav-panel"
              aria-label="Menú principal"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="mobile-nav-head">
                <button
                  type="button"
                  className="brand-wordmark-btn"
                  onClick={handleGoHome}
                  aria-label={`Volver al inicio - ${storeSettings.brandName || "Adriego Store"}`}
                >
                  <strong>{storeSettings.brandName}</strong>
                </button>
                <button type="button" className="icon-btn mobile-nav-close-btn" onClick={() => setShowMobileNav(false)} aria-label="Cerrar menú">
                  <X size={16} />
                </button>
              </div>
              <p className="mobile-nav-subhead">
                {currentUser?.name ? `Hola, ${currentUser.name}` : "Explora la tienda y encuentra tus favoritos"}
              </p>
              <div className="mobile-nav-section mobile-nav-section-primary">
                <p className="mobile-nav-section-label">Explorar</p>
                <div className="mobile-nav-links">
                  <a href="#coleccion" onClick={() => { document.getElementById("coleccion")?.scrollIntoView({ behavior: "smooth", block: "start" }); setShowMobileNav(false); }}>
                    <span>Colección</span>
                    <ChevronRight size={15} />
                  </a>
                  <a href="#destacados" onClick={() => setShowMobileNav(false)}>
                    <span>Destacados</span>
                    <ChevronRight size={15} />
                  </a>
                  <a href="#coleccion" onClick={() => { setCategory(OFFER_TAB_VALUE); document.getElementById("coleccion")?.scrollIntoView({ behavior: "smooth", block: "start" }); setShowMobileNav(false); }}>
                    <span>Ofertas</span>
                    <ChevronRight size={15} />
                  </a>
                </div>
              </div>
              <div className="mobile-nav-section mobile-nav-section-support">
                <p className="mobile-nav-section-label">Ayuda y cuenta</p>
                <div className="mobile-nav-links mobile-nav-links-secondary">
                  <a href="#contacto" onClick={() => setShowMobileNav(false)}>
                    <span>Contacto</span>
                    <ChevronRight size={15} />
                  </a>
                  {!isAdmin && (
                    <button type="button" onClick={openOrdersPage} aria-label={currentUser ? "Consultar mis pedidos" : "Consultar pedidos sin cuenta"}>
                      <span>Mis pedidos</span>
                      <ChevronRight size={15} />
                    </button>
                  )}
                </div>
              </div>
              <div className="mobile-nav-actions">
                <div className="mobile-nav-account-grid">
                  {currentUser ? (
                    <>
                      <button className="btn btn-outline" onClick={(event) => { setShowMobileNav(false); openProfileQuickMenu(event); }}>
                        <UserRound size={14} />
                        Mi perfil
                      </button>
                      <button className="btn btn-outline mobile-nav-logout-btn" onClick={() => handleUserLogout({ closeMobileNav: true })}>
                        <X size={14} />
                        Cerrar sesión
                      </button>
                    </>
                  ) : !isAdmin ? (
                    <button className="btn btn-primary" onClick={() => { setShowMobileNav(false); openUserAuth({ mode: "login" }); }}>
                      <UserRound size={15} />
                      Ingresar / crear cuenta
                    </button>
                  ) : null}
                </div>
                <div className="mobile-nav-admin-grid">
                  {isAdmin && (
                    <>
                      <button
                        className="btn btn-soft"
                        onClick={() => {
                          setShowMobileNav(false);
                          openAdminPanel({ closeMobileNav: true });
                        }}
                      >
                        <ShieldCheck size={14} />
                        Panel admin
                      </button>
                      <button
                        className="btn btn-outline"
                        onClick={() => {
                          handleAdminLogout({ closeMobileNav: true });
                        }}
                      >
                        <X size={14} />
                        Cerrar sesión admin
                      </button>
                    </>
                  )}
                </div>
              </div>
            </nav>
          </div>
      )}

      <nav className="mobile-bottom-nav" aria-label="Navegación rápida móvil">
        <button
          type="button"
          className={`mobile-bottom-item ${!legalRouteTab && mobileQuickActive === "inicio" ? "active" : ""}`}
          onClick={() => {
            setShowMobileNav(false);
            setActiveMobileSection("inicio");
            scrollToSection("inicio");
          }}
          aria-label="Ir a inicio"
        >
          <House size={17} />
          <span>Inicio</span>
        </button>
        <button
          type="button"
          className={`mobile-bottom-item ${!legalRouteTab && mobileQuickActive === "catalogo" ? "active" : ""}`}
          onClick={() => {
            setShowMobileNav(false);
            setActiveMobileSection("catalogo");
            scrollToSection("coleccion");
          }}
          aria-label="Ir al catálogo"
        >
          <LayoutGrid size={17} />
          <span>Catálogo</span>
        </button>
        <button
          type="button"
          className={`mobile-bottom-item mobile-bottom-item-badge ${mobileQuickActive === "favoritos" ? "active" : ""}`}
          onClick={() => {
            openFavoritesPage();
          }}
          aria-label="Abrir favoritos"
        >
          <Heart size={17} />
          <span>Favoritos</span>
          {favorites.length > 0 && <span className="mobile-bottom-badge">{Math.min(favorites.length, 99)}</span>}
        </button>
        <button
          type="button"
          className={`mobile-bottom-item mobile-bottom-item-badge ${mobileQuickActive === "carrito" ? "active" : ""}`}
          ref={mobileCartAnchorRef}
          onClick={() => {
            openCartPage();
          }}
          aria-label="Abrir carrito"
        >
          <ShoppingBag size={17} />
          <span>Carrito</span>
          {totalItems > 0 && <span className="mobile-bottom-badge">{Math.min(totalItems, 99)}</span>}
        </button>
      </nav>

      {legalPage}
      <div className="storefront-home" hidden={Boolean(legalPage)}>
      <section id="inicio" className="hero" onFocusCapture={() => setHeroHasFocus(true)} onBlurCapture={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setHeroHasFocus(false); }}>
        <div className="container hero-grid hero-shell">
          <div className="hero-copy-panel">
            <span className="badge badge-dark hero-badge">{storeSettings.heroBadgeText}</span>
            <h1 className="section-title hero-title" style={{ fontSize: "clamp(34px, 6vw, 64px)", marginTop: 18 }}>{activeHeroSlide?.title || "Nueva colección"}</h1>
            <p className="muted hero-copy" style={{ fontSize: 18, lineHeight: 1.8, maxWidth: 620 }}>
              {activeHeroSlide?.subtitle || "Mira los modelos, colores y tallas disponibles."}
            </p>
            <div className="hero-actions" style={{ marginTop: 20 }}>
              <a href="#coleccion" className="btn btn-primary">{storeSettings.primaryCtaText}</a>
              <a
                href="#coleccion"
                className="btn btn-outline"
                onClick={() => setCategory(OFFER_TAB_VALUE)}
                aria-label="Ver ofertas especiales de la colección"
              >
                Ver ofertas
              </a>
            </div>
          </div>

          <div className="hero-media-panel">
            <HeroSlideElement
              type={heroSlideHasAction ? "button" : undefined}
              className={`hero-slide-button ${heroSlideHasAction ? "is-clickable" : "is-static"}`}
              {...heroSwipeHandlers}
              onClick={heroSlideHasAction ? () => handleHeroSlideClick(activeHeroSlide) : undefined}
              aria-label={heroSlideHasAction ? "Abrir contenido de la portada" : undefined}
            >
              <div className="hero-img-wrap">
                <ImageLoadingIndicator pending={heroImagePending} />
                <img
                    key={activeHeroSlide?.image || heroIndex}
                    src={activeHeroSlide?.image || FALLBACK_IMAGE}
                    srcSet={getResponsiveImageSources(activeHeroSlide?.image || FALLBACK_IMAGE, [480, 768, 960, 1280])}
                    sizes="(max-width: 900px) 100vw, 54vw"
                    alt={activeHeroSlide?.title || "Imagen de portada"}
                    loading="eager"
                    fetchPriority="high"
                    decoding="async"
                    className="hero-img"
                    onLoad={markHeroImageReady}
                    onError={(event) => {
                      if (event.currentTarget.getAttribute("src") === FALLBACK_IMAGE) markHeroImageReady();
                      else applyImageFallback(event.currentTarget, FALLBACK_IMAGE);
                    }}
                />
              </div>
            </HeroSlideElement>

            {heroSlides.length > 1 && (
              <div className="hero-slide-indicators" aria-label="Imágenes de portada">
                {heroSlides.map((slide, index) => (
                  <button
                    key={slide.id || index}
                    type="button"
                    className={`hero-slide-dot ${index === heroIndex ? "active" : ""}`}
                    aria-label={`Ir a la imagen ${index + 1}`}
                    aria-current={index === heroIndex ? "true" : undefined}
                    onClick={() => setHeroIndex(index)}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      <ExternalFeaturedProductMarquee
        products={featuredProducts}
        paused={shouldPauseHeroAutoplay}
        catalogReady={catalogReady}
        onOpenDetail={openProductDetail}
      />

      <main id="main-content" className="container catalog-main" style={{ paddingBottom: 48 }} tabIndex={-1}>
        <div style={{ display: "grid", gap: 40 }}>
          <section id="coleccion" className="section-shell catalog-section">
            <div className="catalog-shell">
              <div className="catalog-head">
                <h2 className="catalog-title">Colección completa</h2>
              </div>

              <div className="catalog-primary-row">
                <div className="collection-audience-wrap" aria-label="Filtrar por colección">
                  <div className="collection-audience-tabs" role="tablist" aria-label="Colecciones por audiencia">
                    {collectionAudienceTabs.map((item) => {
                      const isActive = category === item.value;
                      return (
                        <button
                          key={item.value}
                          type="button"
                          role="tab"
                          id={`collection-tab-${item.value}`}
                          aria-controls="catalog-results"
                          aria-selected={isActive}
                          tabIndex={isActive ? 0 : -1}
                          className={`collection-audience-tab ${isActive ? "active" : ""}`}
                          title={item.isOffer ? catalogOfferText : undefined}
                          onClick={() => setCategory(item.value)}
                          onKeyDown={(event) => {
                            if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
                            event.preventDefault();
                            const index = collectionAudienceTabs.findIndex(tab => tab.value === item.value);
                            const nextIndex = event.key === "Home" ? 0 : event.key === "End" ? collectionAudienceTabs.length - 1
                              : (index + (event.key === "ArrowRight" ? 1 : -1) + collectionAudienceTabs.length) % collectionAudienceTabs.length;
                            const next = collectionAudienceTabs[nextIndex];
                            setCategory(next.value);
                            document.getElementById(`collection-tab-${next.value}`)?.focus({ preventScroll: true });
                          }}
                        >
                          <span className="collection-audience-label">{item.label}</span>
                          {isActive && (
                            <span
                              className="collection-audience-indicator"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="catalog-offer-search">
                  <div className="filter-field catalog-search-field">
                    <Search size={15} className="filter-icon" />
                    <input
                      ref={catalogSearchInputRef}
                      className="input"
                      placeholder="Buscar prendas"
                      aria-label="Buscar prendas"
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                    />
                  </div>
                </div>
              </div>

              <div className="filter-toolbar compact-toolbar catalog-filter-toolbar">
                <div className="filter-field filter-field-type">
                  <CustomDropdown
                    options={[
                      { value: "Todos", label: "Todos los tipos", triggerLabel: "Tipo" },
                      ...productTypeOptions.map((item) => ({ value: item, label: item })),
                    ]}
                    value={productTypeFilter}
                    onChange={setProductTypeFilter}
                    icon={Filter}
                    placeholder="Tipo de prenda"
                    ariaLabel="Filtrar por tipo"
                  />
                </div>
                <div className="filter-field filter-field-size">
                  <CustomDropdown
                    options={[
                      { value: "", label: "Todas las tallas", triggerLabel: "Talla" },
                      ...availableCatalogSizes.map((size) => ({ value: size, label: `Talla ${size}`, triggerLabel: size })),
                    ]}
                    value={sizeFilter}
                    onChange={setSizeFilter}
                    icon={Filter}
                    placeholder="Talla"
                    ariaLabel={sizeFilter ? `Filtrar por talla: ${sizeFilter}` : "Filtrar por talla"}
                  />
                </div>
                <div className="filter-field filter-field-sort">
                  <CustomDropdown
                    options={[
                      { value: "destacados", label: "Destacados", triggerLabel: "Orden" },
                      { value: "nuevos", label: "Nuevos" },
                      { value: "precio-asc", label: "Precio: menor a mayor", triggerLabel: "Precio ↑" },
                      { value: "precio-desc", label: "Precio: mayor a menor", triggerLabel: "Precio ↓" },
                    ]}
                    value={sortBy}
                    onChange={setSortBy}
                    icon={Filter}
                    placeholder="Ordenar por"
                    ariaLabel="Ordenar catálogo"
                  />
                </div>
              </div>

              <div className="catalog-feedback-row">
                <div className="catalog-feedback-stats">
                  <p className="helper-text catalog-feedback-text">
                    {filteredProducts.length} {filteredProducts.length === 1 ? "prenda encontrada" : "prendas encontradas"}.
                  </p>
                  {catalogReady && filteredProducts.length > 0 && (
                    <p id="catalog-page-status" className="visually-hidden" role="status" aria-live="polite" aria-atomic="true">
                      Página {safeCatalogPage} de {totalCatalogPages} · prendas {catalogRangeStart}-{catalogRangeEnd} · {catalogPageSize} por página
                    </p>
                  )}
                </div>
                {activeFilterPills.length > 0 && (
                  <button
                    type="button"
                    className="btn btn-outline catalog-clear-btn"
                    onClick={() => {
                      setSearch("");
                      setCategory("Todos");
                      setProductTypeFilter("Todos");
                      setSizeFilter("");
                      setSortBy("destacados");
                    }}
                  >
                    Limpiar filtros
                  </button>
                )}
              </div>

              {activeFilterPills.length > 0 && (
                <div className="filter-chip-scroll catalog-active-filters" aria-label="Filtros activos">
                  {activeFilterPills.map((pill) => (
                    <button key={pill.key} type="button" className="badge badge-light active-filter-pill" onClick={pill.onClear}>
                      {pill.label}
                      <X size={12} />
                    </button>
                  ))}
                </div>
              )}

              {catalogError && <div className="catalog-connection-notice" role="alert">
                <p>{catalogError}</p>
                <button className="btn btn-outline" type="button" disabled={catalogRetryBusy} onClick={async () => {
                  setCatalogRetryBusy(true);
                  try {
                    const result = await getCatalogState({ admin: adminRouteActive, force: true, preferCache: false });
                    if (result?.ok && Array.isArray(result.data?.products)) {
                      applyCatalogStateFromServer(result.data);
                      setCatalogError("");
                    } else setCatalogError("No pudimos actualizar el catálogo. Revisa tu conexión y vuelve a intentarlo.");
                  } catch {
                    setCatalogError("No pudimos actualizar el catálogo. Revisa tu conexión y vuelve a intentarlo.");
                  } finally { setCatalogRetryBusy(false); }
                }}>{catalogRetryBusy ? "Actualizando…" : "Volver a intentar"}</button>
              </div>}
              <div id="catalog-results" role="tabpanel" aria-labelledby={`collection-tab-${category}`} className="products-grid catalog-products-grid" tabIndex={-1} aria-label="Prendas del catálogo" aria-describedby={catalogReady && filteredProducts.length > 0 ? "catalog-page-status" : undefined}>
                {!catalogReady ? (
                  Array.from({ length: 8 }, (_, index) => <ExternalCatalogSkeletonCard key={`catalog-skeleton-${index}`} />)
                ) : filteredProducts.length === 0 ? (
                  <div className="empty-admin-note" style={{ gridColumn: "1 / -1" }}>{catalogError ? "El catálogo no está disponible por ahora." : products.length === 0 ? "Aún no hay prendas publicadas. Vuelve pronto para descubrir la colección." : "No encontramos productos con los filtros actuales. Prueba quitando un filtro o buscando otra palabra."}</div>
                ) : paginatedProducts.map((product) => (
                  <ExternalMemoCatalogProductCard
                    distinctiveLabels={distinctiveLabels}
                    key={product.id}
                    product={product}
                    selection={selections[product.id]}
                    sizeFilter={sizeFilter}
                    onChange={handleSelection}
                    onOpenDetail={openProductDetail}
                    onAddToCart={addToCart}
                    onToggleFavorite={toggleFavorite}
                    isFavorite={favorites.includes(product.id)}
                    isAdmin={isAdmin}
                    onEdit={startEditingProduct}
                    onDelete={handleDeleteProduct}
                  />
                ))}
              </div>

              {catalogReady && filteredProducts.length > 0 && (
                <ExternalCatalogPagination
                  currentPage={safeCatalogPage}
                  totalPages={totalCatalogPages}
                  pageWindow={catalogPageWindow}
                  onPageChange={changeCatalogPage}
                />
              )}
            </div>
          </section>

          <OuterwearFinder
            settings={storeSettings.outerwearFinder}
            ready={catalogReady}
            onApplySelection={handleOuterwearFinderSelection}
            onBrowseAll={handleOuterwearFinderBrowseAll}
          />

        </div>
      </main>

      {recentlyViewedProducts.length > 0 && (
        <section className="viewed-section section-shell" aria-labelledby="recently-viewed-title">
          <div className="container">
            <div className="viewed-header">
              <h2 id="recently-viewed-title">Visto recientemente</h2>
              <button type="button" className="viewed-clear" onClick={handleClearRecentlyViewed} aria-label="Limpiar historial de productos vistos recientemente">
                Limpiar historial
              </button>
            </div>
            <div className="viewed-rail" role="region" aria-label="Prendas vistas recientemente">
              {recentlyViewedProducts.map((product) => (
                <button
                  key={product.id}
                  type="button"
                  className="viewed-card"
                  onClick={() => openProductDetail(product, null, { source: "recently_viewed" })}
                >
                  <span className="viewed-photo">
                    <img
                      src={getCurrentImageForProduct(product, selections[product.id]?.color)}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      onError={(event) => {
                        if (event.currentTarget.src !== FALLBACK_IMAGE) event.currentTarget.src = FALLBACK_IMAGE;
                      }}
                    />
                  </span>
                  <span className="viewed-name">{product.name}</span>
                  <span className="viewed-price">
                    <strong>{currency(product.price)}</strong>
                    {product.oldPrice > product.price ? <del>{currency(product.oldPrice)}</del> : null}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </section>
      )}
      </div>

      {/* The policies have their own help and index: here the footer only closes the page. */}
      {legalPage ? (
        <footer className="footer-minimal container">
          <p>© {new Date().getFullYear()} {storeSettings.brandName || "Adriego Store"}</p>
        </footer>
      ) : (
      <footer
        id="contacto"
        className="footer section-shell"
      >
        <div className="container">
          <div className="footer-card">
            <div className={`footer-grid${publicContactSettings.address || publicContactSettings.mapsLink ? "" : " footer-grid-single"}`}>
              <div className="footer-copy">
                <h2>{storeSettings.footerTitle}</h2>
                <p>{storeSettings.footerText}</p>
                <div className="social-row">
                  {publicContactSettings.whatsappLink && (
                    <a className="social-link" href={publicContactSettings.whatsappLink} target="_blank" rel="noopener noreferrer">
                      <span className="social-link-icon"><BrandSocialIcon icon="whatsapp" label="WhatsApp" /></span>
                      <span>WhatsApp</span>
                    </a>
                  )}
                  {publicContactSettings.emailLink && (
                    <a className="social-link" href={publicContactSettings.emailLink}>
                      <span className="social-link-icon"><Mail size={15} /></span>
                      <span>Correo</span>
                    </a>
                  )}
                  {publicContactSettings.instagram && (
                    <a className="social-link" href={publicContactSettings.instagram} target="_blank" rel="noopener noreferrer">
                      <span className="social-link-icon"><BrandSocialIcon icon="instagram" label="Instagram" /></span>
                      <span>Instagram</span>
                    </a>
                  )}
                  {publicContactSettings.facebook && (
                    <a className="social-link" href={publicContactSettings.facebook} target="_blank" rel="noopener noreferrer">
                      <span className="social-link-icon"><BrandSocialIcon icon="facebook" label="Facebook" /></span>
                      <span>Facebook</span>
                    </a>
                  )}
                  {publicContactSettings.tiktok && (
                    <a className="social-link" href={publicContactSettings.tiktok} target="_blank" rel="noopener noreferrer">
                      <span className="social-link-icon"><BrandSocialIcon icon="tiktok" label="TikTok" /></span>
                      <span>TikTok</span>
                    </a>
                  )}
                </div>
              </div>

              {(publicContactSettings.address || publicContactSettings.mapsLink) && (
                <div className={`contact-map-card${publicContactSettings.mapsEmbedUrl ? "" : " contact-map-card-nomap"}`}>
                  {publicContactSettings.mapsEmbedUrl && (
                    <div className="contact-map-embed">
                      <GoogleMapPreview src={publicContactSettings.mapsEmbedUrl} enabled={catalogReady} />
                    </div>
                  )}
                  <div className="contact-map-info">
                    <span className="contact-location-icon" aria-hidden="true"><MapPin size={20} /></span>
                    <div className="contact-location-copy">
                      <strong>{publicContactSettings.address ? "Visítanos" : "Encuéntranos"}</strong>
                      <p>{publicContactSettings.address || "Consulta nuestra ubicación en Google Maps."}</p>
                    </div>
                    {publicContactSettings.mapsLink && (
                      <a className="contact-location-link" href={publicContactSettings.mapsLink} target="_blank" rel="noopener noreferrer">
                        Abrir mapa
                        <ChevronRight size={17} />
                      </a>
                    )}
                  </div>
                </div>
              )}
            </div>
            <button
              type="button"
              className="footer-brand-signature-btn"
              onClick={handleGoHome}
              aria-label={`Volver al inicio - ${storeSettings.brandName || "Adriego Store"}`}
            >
              <p className="footer-brand-signature" aria-label="Adriego Store">
                <span>ADRIEGO</span>
                <small>STORE</small>
              </p>
            </button>
          </div>

          <div className="footer-subbar">
            <nav className="footer-legal-links" aria-label="Políticas de la tienda">
              <a href="/legal/cambios" className="footer-legal-btn" onClick={(event) => { event.preventDefault(); openLegalDocument("exchanges"); }}>Cambios</a>
              <a href="/legal/terminos" className="footer-legal-btn" onClick={(event) => { event.preventDefault(); openLegalDocument("terms"); }}>Términos</a>
              <a href="/legal/privacidad" className="footer-legal-btn" onClick={(event) => { event.preventDefault(); openLegalDocument("privacy"); }}>Privacidad</a>
              <a href="/legal/cookies" className="footer-legal-btn" onClick={(event) => { event.preventDefault(); openLegalDocument("cookies"); }}>Cookies</a>
            </nav>
            <p className="footer-copyright">
              © {new Date().getFullYear()} {storeSettings.brandName || "Adriego Store"}. Todos los derechos reservados.
            </p>
          </div>
        </div>
      </footer>
      )}
      </>)}
      </div>
    </>
  );
}
