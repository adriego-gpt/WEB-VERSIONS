import crypto from "node:crypto";
import { normalizeSeoSettings } from "../../src/domain/store/seoSettings.js";
import { normalizeMaintenanceSettings } from "../../src/domain/store/maintenance.js";
import { alignImageViews } from "../../src/domain/products/imageViews.js";
import { PRODUCT_FORM_LIMITS } from "../../src/constants/product.js";
import { normalizeCouponList } from "../../src/services/couponService.js";
import { normalizeCardFeePercent } from "../../src/domain/orders/payment.js";
import { normalizeBankAccounts } from "../../src/domain/contact/paymentSettings.js";
import { getProductColorSwatch, normalizeProductColorHex } from "../../src/utils/productColor.js";
import { isProofLink } from "./orderProofs.js";
import {
  isValidEmail,
  normalizeImageSource,
  normalizeLine,
  normalizeOptionLabel,
  normalizePhone,
  normalizeSafeUrl,
  sanitizeParagraph,
} from "./security.js";

const FALLBACK_IMAGE = "https://images.unsplash.com/photo-1529139574466-a303027c1d8b?auto=format&fit=crop&w=1200&q=80";
const MAX_PRODUCTS = 250;
const MAX_HERO_SLIDES = 6;
const MAX_IMAGES_PER_COLOR = PRODUCT_FORM_LIMITS.maxImagesPerColor;
const DEFAULT_POST_PURCHASE_TEMPLATE = "Hola {cliente}, tu pedido {codigo} quedó registrado por {total}. Te ayudamos a finalizar pago y envío por aquí.";
const DEFAULT_ABANDONED_CART_TEMPLATE = "Hola {cliente}, tienes {items} producto(s) pendientes por {total}. Si quieres, te ayudo a cerrarlo ahora mismo.";
const DEFAULT_HERO_BADGE_TEXT = "La mejor coleccion premium, a un solo clic";

function clampNumber(value, minimum, maximum, fallback) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(maximum, Math.max(minimum, parsed));
}

function sanitizeArray(value, maxItems = 100) {
  return Array.isArray(value) ? value.slice(0, maxItems) : [];
}

function sanitizeStringArray(value, maxItems = 12, maxLength = 40) {
  // Deduplicate before limiting: variants repeat each color once per size.
  const unique = new Set();
  for (const entry of Array.isArray(value) ? value : []) {
    if (unique.size >= maxItems) break;
    const label = normalizeOptionLabel(entry).slice(0, maxLength);
    if (label) unique.add(label);
  }
  return [...unique];
}

function summarizeStockBySize(variants = [], sizes = []) {
  return Object.fromEntries(
    sizes.map((size) => [
      size,
      variants
        .filter((variant) => variant.size === size)
        .reduce((total, variant) => total + Math.max(0, Number(variant.stock) || 0), 0),
    ]),
  );
}

function sanitizeVariants(rawVariants = [], rawColors = [], rawSizes = [], rawStockBySize = {}) {
  const colorCandidates = sanitizeStringArray(rawColors, PRODUCT_FORM_LIMITS.maxColors, 30);
  const sizeCandidates = sanitizeStringArray(rawSizes, PRODUCT_FORM_LIMITS.maxSizesPerColor, 20);
  const safeVariants = sanitizeArray(rawVariants, PRODUCT_FORM_LIMITS.maxColors * PRODUCT_FORM_LIMITS.maxSizesPerColor)
    .map((variant) => ({
      uid: String(variant?.uid || crypto.randomUUID()),
      color: normalizeOptionLabel(variant?.color || "").slice(0, 30),
      size: normalizeOptionLabel(variant?.size || "").slice(0, 20),
      stock: Math.max(0, Math.floor(Number(variant?.stock) || 0)),
    }))
    .filter((variant) => variant.color && variant.size);

  if (safeVariants.length) {
    return safeVariants.map((variant) => ({
      ...variant,
      stock: Math.min(999, variant.stock),
    }));
  }

  const fallbackColors = colorCandidates.length ? colorCandidates : ["General"];
  const fallbackSizes = sizeCandidates.length ? sizeCandidates : ["Única"];

  return fallbackColors.flatMap((color) => fallbackSizes.map((size) => ({
    uid: crypto.randomUUID(),
    color,
    size,
    stock: Math.min(999, Math.max(0, Math.floor(Number(rawStockBySize?.[size]) || 0))),
  })));
}

function sanitizeImagesByColor(rawImagesByColor = {}, colors = []) {
  const entries = rawImagesByColor && typeof rawImagesByColor === "object" && !Array.isArray(rawImagesByColor)
    ? Object.entries(rawImagesByColor).slice(0, PRODUCT_FORM_LIMITS.maxColors)
    : [];

  const safeMap = new Map();

  entries.forEach(([rawColor, rawImages]) => {
    const color = normalizeOptionLabel(rawColor).slice(0, 30);
    if (!color) return;
    const safeImages = sanitizeArray(rawImages, MAX_IMAGES_PER_COLOR)
      .map((image) => normalizeImageSource(image))
      .filter(Boolean);
    if (safeImages.length) {
      safeMap.set(color, safeImages);
    }
  });

  // Never advertise a color with an unrelated stock photo when the product has real ones.
  if (!safeMap.size) colors.forEach((color) => safeMap.set(color, [FALLBACK_IMAGE]));

  if (!safeMap.size) {
    safeMap.set("General", [FALLBACK_IMAGE]);
  }

  return Object.fromEntries(safeMap.entries());
}

function sanitizeColorSwatches(rawColorSwatches = {}, colors = []) {
  const entries = rawColorSwatches && typeof rawColorSwatches === "object" && !Array.isArray(rawColorSwatches)
    ? rawColorSwatches
    : {};
  return Object.fromEntries(colors.map((color) => {
    const value = normalizeProductColorHex(entries[color]);
    return [color, getProductColorSwatch(color, value)];
  }));
}

function sanitizeProducts(rawProducts = []) {
  return sanitizeArray(rawProducts, MAX_PRODUCTS)
    .map((product) => {
      const name = normalizeLine(product?.name || "").slice(0, 120);
      if (!name) return null;

      const productId = product?.id != null ? String(product.id) : crypto.randomUUID();
      const rawPrice = clampNumber(product?.price, 0, 100000, 0);
      const offerEnabled = Boolean(product?.offerEnabled);
      const offerDiscountMode = product?.offerDiscountMode === "amount" ? "amount" : "percent";
      const rawOfferValue = offerDiscountMode === "amount"
        ? clampNumber(product?.offerDiscountValue ?? product?.offerExtraAmount, 0, 100000, 0)
        : clampNumber(product?.offerDiscountValue ?? product?.offerExtraDiscount, 0, 99, 0);
      const explicitBasePrice = product?.basePrice != null
        ? clampNumber(product?.basePrice, 0, 100000, rawPrice)
        : 0;
      const baseForFallback = Math.max(explicitBasePrice, rawPrice);
      const fallbackOfferPercent = offerDiscountMode === "percent"
        ? rawOfferValue
        : (baseForFallback > 0 ? ((rawOfferValue / baseForFallback) * 100) : 0);
      const fallbackOfferAmount = offerDiscountMode === "amount"
        ? rawOfferValue
        : (baseForFallback * (rawOfferValue / 100));
      const inferredBaseFromPercent = offerEnabled && offerDiscountMode === "percent" && fallbackOfferPercent > 0
        ? rawPrice / Math.max(0.01, (1 - (Math.min(99, fallbackOfferPercent) / 100)))
        : 0;
      const inferredBaseFromAmount = offerEnabled && offerDiscountMode === "amount" && fallbackOfferAmount > 0
        ? rawPrice + fallbackOfferAmount
        : 0;
      const safeBasePrice = clampNumber(
        Math.max(explicitBasePrice, rawPrice, inferredBaseFromPercent, inferredBaseFromAmount),
        0,
        100000,
        rawPrice,
      );

      let safeOfferPercent = clampNumber(product?.offerExtraDiscount, 0, 99, fallbackOfferPercent);
      let safeOfferAmount = clampNumber(product?.offerExtraAmount, 0, 100000, fallbackOfferAmount);

      if (offerDiscountMode === "amount") {
        safeOfferAmount = Math.min(safeBasePrice, safeOfferAmount);
        safeOfferPercent = safeBasePrice > 0 ? Math.min(99, (safeOfferAmount / safeBasePrice) * 100) : 0;
      } else {
        safeOfferPercent = Math.min(99, safeOfferPercent);
        safeOfferAmount = safeBasePrice * (safeOfferPercent / 100);
      }

      const normalizedOfferPercent = Number(safeOfferPercent.toFixed(2));
      const normalizedOfferAmount = Number(safeOfferAmount.toFixed(2));
      const offerDiscountValue = offerDiscountMode === "amount"
        ? normalizedOfferAmount
        : normalizedOfferPercent;
      const effectivePrice = offerEnabled
        ? Math.max(0, Number((safeBasePrice * (1 - (normalizedOfferPercent / 100))).toFixed(2)))
        : safeBasePrice;
      const safeOldPrice = clampNumber(product?.oldPrice ?? safeBasePrice, 0, 100000, safeBasePrice);
      const oldPrice = Math.max(safeOldPrice, safeBasePrice, effectivePrice);

      const variants = sanitizeVariants(product?.variants, product?.colors, product?.sizes, product?.stockBySize);
      const colors = sanitizeStringArray(variants.map((variant) => variant.color), PRODUCT_FORM_LIMITS.maxColors, 30);
      const sizes = sanitizeStringArray(variants.map((variant) => variant.size), PRODUCT_FORM_LIMITS.maxSizesPerColor, 20);
      const imagesByColor = sanitizeImagesByColor(product?.imagesByColor, colors);
      const colorSwatches = sanitizeColorSwatches(product?.colorSwatches, colors);
      const requestedCatalogColor = normalizeOptionLabel(product?.catalogColor || "").slice(0, 30);
      const catalogColor = colors.includes(requestedCatalogColor) ? requestedCatalogColor : colors[0];

      return {
        id: productId,
        sku: normalizeLine(product?.sku || "").toUpperCase().slice(0, 60),
        name,
        basePrice: safeBasePrice,
        price: effectivePrice,
        oldPrice,
        category: normalizeLine(product?.category || "General").slice(0, 40),
        productType: normalizeLine(product?.productType || "General").slice(0, 40),
        description: sanitizeParagraph(product?.description || "").slice(0, 1200),
        imagesByColor,
        imageViewsByColor: Object.fromEntries(Object.entries(imagesByColor).map(([color, images]) => {
          const rawColor = Object.keys(product?.imagesByColor || {}).find((key) => normalizeOptionLabel(key).slice(0, 30) === color);
          return [color, alignImageViews(product?.imagesByColor?.[rawColor], product?.imageViewsByColor?.[rawColor], images, normalizeImageSource)];
        })),
        colorSwatches,
        colors,
        catalogColor,
        sizes,
        variants,
        stockBySize: summarizeStockBySize(variants, sizes),
        filterTags: sanitizeStringArray(product?.filterTags, PRODUCT_FORM_LIMITS.maxFilterTags, 40),
        featured: Boolean(product?.featured),
        rating: clampNumber(product?.rating, 0, 5, 5),
        newArrival: Boolean(product?.newArrival),
        isPublic: product?.isPublic !== false,
        offerEnabled,
        offerDiscountMode,
        offerDiscountValue,
        offerExtraDiscount: normalizedOfferPercent,
        offerExtraAmount: normalizedOfferAmount,
      };
    })
    .filter(Boolean);
}

function sanitizeManagedEntities(rawRecords = [], prefix = "item") {
  return sanitizeArray(rawRecords, 80)
    .map((record) => {
      const name = normalizeOptionLabel(record?.name || record?.label || "").slice(0, 40);
      if (!name) return null;
      const slug = normalizeLine(record?.slug || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 60);

      return {
        id: String(record?.id || `${prefix}-${slug || crypto.randomUUID()}`),
        name,
        slug: slug || name.toLowerCase().replace(/\s+/g, "-"),
        active: record?.active !== false,
      };
    })
    .filter(Boolean);
}

function normalizeMapsEmbedUrl(value = "") {
  const raw = String(value || "").trim();
  if (!raw) return "";
  const srcMatch = raw.match(/src=["']([^"']+)["']/i);
  const candidate = srcMatch ? srcMatch[1].trim() : raw;
  try {
    const parsed = new URL(candidate);
    const isGoogleEmbed = (
      (parsed.hostname === "www.google.com" || parsed.hostname === "google.com" || parsed.hostname === "maps.google.com")
      && (parsed.pathname.startsWith("/maps/embed") || parsed.pathname.startsWith("/maps"))
    );
    if (isGoogleEmbed && (parsed.protocol === "https:" || parsed.protocol === "http:")) {
      return parsed.toString().slice(0, 1000);
    }
  } catch {
    // invalid URL
  }
  return "";
}

function sanitizeContactSettings(rawSettings = {}) {
  const normalizedEmail = normalizeLine(rawSettings?.email || "").slice(0, 120).toLowerCase();
  const rawPaymentSettings = rawSettings?.paymentSettings && typeof rawSettings.paymentSettings === "object"
    ? rawSettings.paymentSettings
    : {};
  const bankAccounts = normalizeBankAccounts(rawPaymentSettings).map((account) => ({
    id: normalizeLine(account.id || crypto.randomUUID()).slice(0, 80),
    bankName: normalizeLine(account.bankName || "").slice(0, 80),
    accountType: normalizeLine(account.accountType || "Ahorros").slice(0, 40) || "Ahorros",
    accountNumber: normalizeLine(account.accountNumber || "").slice(0, 80),
    accountHolder: normalizeLine(account.accountHolder || "").slice(0, 120),
    accountId: normalizeLine(account.accountId || "").slice(0, 40),
    bankLogoImage: normalizeImageSource(account.bankLogoImage || ""),
    bankQrImage: normalizeImageSource(account.bankQrImage || ""),
  }));
  const primaryBankAccount = bankAccounts[0] || {};
  return {
    address: sanitizeParagraph(rawSettings?.address || "").slice(0, 280),
    legalBusinessName: normalizeLine(rawSettings?.legalBusinessName || "").slice(0, 160),
    legalAddress: sanitizeParagraph(rawSettings?.legalAddress || "").slice(0, 280),
    locationNote: sanitizeParagraph(rawSettings?.locationNote || "").slice(0, 320),
    whatsappNumber: normalizePhone(rawSettings?.whatsappNumber || "").slice(0, 20),
    whatsappLink: normalizeSafeUrl(rawSettings?.whatsappLink || ""),
    phone: normalizePhone(rawSettings?.phone || "").slice(0, 20),
    email: isValidEmail(normalizedEmail) ? normalizedEmail : "",
    mapsLink: normalizeSafeUrl(rawSettings?.mapsLink || ""),
    mapsEmbedUrl: normalizeMapsEmbedUrl(rawSettings?.mapsEmbedUrl || ""),
    instagram: normalizeSafeUrl(rawSettings?.instagram || ""),
    facebook: normalizeSafeUrl(rawSettings?.facebook || ""),
    tiktok: normalizeSafeUrl(rawSettings?.tiktok || ""),
    paymentSettings: {
      bankAccounts,
      bankName: primaryBankAccount.bankName || "",
      accountType: primaryBankAccount.accountType || "Ahorros",
      accountNumber: primaryBankAccount.accountNumber || "",
      accountHolder: primaryBankAccount.accountHolder || "",
      accountId: primaryBankAccount.accountId || "",
      bankLogoImage: primaryBankAccount.bankLogoImage || "",
      bankQrImage: primaryBankAccount.bankQrImage || "",
      cardFeePercent: normalizeCardFeePercent(rawPaymentSettings.cardFeePercent),
    },
  };
}

function sanitizeStoreSettings(rawSettings = {}) {
  const automationSource = rawSettings?.automationSettings && typeof rawSettings.automationSettings === "object"
    ? rawSettings.automationSettings
    : {};
  const heroSlides = sanitizeArray(rawSettings?.heroSlides, MAX_HERO_SLIDES).map((slide) => ({
    id: String(slide?.id || crypto.randomUUID()),
    title: normalizeLine(slide?.title || "").slice(0, 80),
    subtitle: sanitizeParagraph(slide?.subtitle || "").slice(0, 240),
    image: normalizeSafeUrl(slide?.image || "") || FALLBACK_IMAGE,
    linkedProductId: slide?.linkedProductId != null ? String(slide.linkedProductId) : "",
    targetUrl: normalizeSafeUrl(slide?.targetUrl || ""),
  }));
  const outerwearSource = rawSettings?.outerwearFinder && typeof rawSettings.outerwearFinder === "object"
    ? rawSettings.outerwearFinder
    : {};
  const outerwearDefaults = [
    { id: "peluche", label: "Acolchado con peluche", description: "Con capucha de peluche, para los días más fríos", query: "peluche" },
    { id: "reversible", label: "Gabardina reversible", description: "Se usa por los dos lados", query: "reversible gabardina" },
    { id: "ligera", label: "Chompa ligera", description: "Más liviana, para todos los días", query: "chompa" },
  ];
  const outerwearOptions = sanitizeArray(outerwearSource.options, 3);
  const normalizeOuterwearText = (value, fallback, limit, paragraph = false) => {
    const normalized = paragraph ? sanitizeParagraph(value || fallback) : normalizeLine(value || fallback);
    return normalized.slice(0, limit) || fallback;
  };
  const rawOuterwearImage = String(outerwearSource.image || "").trim();
  const safeOuterwearImage = /^\/(?!\/)/.test(rawOuterwearImage) && !/[\\\s\p{Cc}]/u.test(rawOuterwearImage)
    ? rawOuterwearImage
    : normalizeImageSource(rawOuterwearImage);

  const rawHeroBadgeText = normalizeLine(rawSettings?.heroBadgeText || "").slice(0, 100);
  const heroBadgeText = /premium\s+listo\s+para\s+vender/i.test(rawHeroBadgeText)
    ? DEFAULT_HERO_BADGE_TEXT
    : rawHeroBadgeText;

  return {
    brandLabel: normalizeLine(rawSettings?.brandLabel || "").slice(0, 80),
    brandName: normalizeLine(rawSettings?.brandName || "").slice(0, 80),
    seoSettings: normalizeSeoSettings(rawSettings?.seoSettings),
    heroBadgeText,
    primaryCtaText: normalizeLine(rawSettings?.primaryCtaText || "").slice(0, 40),
    offerLabel: normalizeLine(rawSettings?.offerLabel || "").slice(0, 40),
    offerPercentage: clampNumber(rawSettings?.offerPercentage, 0, 99, 0),
    offerText: normalizeLine(rawSettings?.offerText || "").slice(0, 120),
    saleTitle: normalizeLine(rawSettings?.saleTitle || "").slice(0, 120),
    saleDescription: sanitizeParagraph(rawSettings?.saleDescription || "").slice(0, 320),
    footerTitle: normalizeLine(rawSettings?.footerTitle || "").slice(0, 120),
    footerText: sanitizeParagraph(rawSettings?.footerText || "").slice(0, 320),
    outerwearFinder: {
      title: normalizeOuterwearText(outerwearSource.title, "¿Qué abrigo buscas?", 100),
      description: normalizeOuterwearText(outerwearSource.description, "Elige un estilo y te mostramos lo que hay en la tienda.", 240, true),
      image: safeOuterwearImage || "/editorial/outerwear-finder.png",
      imageAlt: normalizeOuterwearText(outerwearSource.imageAlt, "Tres modelos luciendo una gabardina, un acolchado con peluche y una chompa ligera", 180),
      primaryCta: normalizeOuterwearText(outerwearSource.primaryCta, "Ver estas prendas", 60),
      secondaryCta: normalizeOuterwearText(outerwearSource.secondaryCta, "Ver catálogo completo", 60),
      options: outerwearDefaults.map((fallback, index) => {
        const option = outerwearOptions.find((entry) => entry?.id === fallback.id) || outerwearOptions[index] || {};
        return {
          id: fallback.id,
          label: normalizeOuterwearText(option.label, fallback.label, 70),
          description: normalizeOuterwearText(option.description, fallback.description, 120),
          query: normalizeOuterwearText(option.query, fallback.query, 80),
        };
      }),
    },
    maintenanceSettings: normalizeMaintenanceSettings(rawSettings?.maintenanceSettings),
    automationSettings: {
      postPurchaseEnabled: automationSource.postPurchaseEnabled !== false,
      postPurchaseTemplate: sanitizeParagraph(automationSource.postPurchaseTemplate || DEFAULT_POST_PURCHASE_TEMPLATE).slice(0, 600) || DEFAULT_POST_PURCHASE_TEMPLATE,
      abandonedCartEnabled: automationSource.abandonedCartEnabled !== false,
      abandonedCartDelayMinutes: Math.floor(clampNumber(automationSource.abandonedCartDelayMinutes, 5, 1440, 45)),
      abandonedCartTemplate: sanitizeParagraph(automationSource.abandonedCartTemplate || DEFAULT_ABANDONED_CART_TEMPLATE).slice(0, 600) || DEFAULT_ABANDONED_CART_TEMPLATE,
    },
    shippingSettings: (() => {
      const src = rawSettings?.shippingSettings && typeof rawSettings.shippingSettings === "object" ? rawSettings.shippingSettings : {};
      return {
        shippingEnabled: src.shippingEnabled !== false,
        freeShippingThreshold: clampNumber(src.freeShippingThreshold, 0, 10000, 50),
        localShippingCost: clampNumber(src.localShippingCost, 0, 500, 3.5),
        nationalShippingCost: clampNumber(src.nationalShippingCost, 0, 500, 5.5),
        localShippingCity: normalizeLine(src.localShippingCity || "Quito").slice(0, 60) || "Quito",
      };
    })(),
    heroSlides,
  };
}

function sanitizeOrderPatch(rawPatch = {}) {
  const allowedStatuses = new Set(["Pendiente", "Confirmado", "Preparando", "Enviado", "Listo para retiro", "Entregado", "Cancelado"]);
  const next = {};

  if (rawPatch?.status != null) {
    const safeStatus = normalizeLine(rawPatch.status);
    if (allowedStatuses.has(safeStatus)) {
      next.status = safeStatus;
    }
  }

  if (rawPatch?.guideNumber != null) {
    const rawGuide = normalizeLine(rawPatch.guideNumber).slice(0, 80);
    if (rawGuide.includes(":") && !rawPatch?.courierName) {
      const parts = rawGuide.split(":");
      const extractedCourier = parts[0].trim().slice(0, 80);
      const extractedGuide = parts.slice(1).join(":").trim().slice(0, 80);
      if (extractedGuide) {
        next.courierName = extractedCourier;
        next.guideNumber = extractedGuide;
      } else {
        next.guideNumber = rawGuide;
      }
    } else {
      next.guideNumber = rawGuide;
    }
  }

  if (rawPatch?.courierName != null) {
    next.courierName = normalizeLine(rawPatch.courierName).slice(0, 80);
  }

  if (rawPatch?.paymentProof != null && !isProofLink(rawPatch.paymentProof)) {
    next.paymentProof = normalizeImageSource(rawPatch.paymentProof);
  }

  if (rawPatch?.internalNote != null) {
    next.internalNote = sanitizeParagraph(rawPatch.internalNote).slice(0, 600);
  }

  return next;
}

function sanitizeAdminCatalogPayload(rawData = {}) {
  return {
    products: sanitizeProducts(rawData?.products),
    coupons: normalizeCouponList(rawData?.coupons),
    contactSettings: sanitizeContactSettings(rawData?.contactSettings),
    storeSettings: sanitizeStoreSettings(rawData?.storeSettings),
    productTypeRecords: sanitizeManagedEntities(rawData?.productTypeRecords, "product-type"),
    filterTagRecords: sanitizeManagedEntities(rawData?.filterTagRecords, "filter-tag"),
  };
}

function sanitizePhysicalStockEvents(rawEvents = []) {
  return sanitizeArray(rawEvents, 80).map((event) => {
    const quantity = Math.min(999, Math.max(0, Math.floor(Number(event?.quantity) || 0)));
    const rawDelta = Number(event?.delta);
    const delta = Number.isInteger(rawDelta)
      ? Math.min(999, Math.max(-999, rawDelta))
      : -quantity;
    return {
      id: normalizeLine(event?.id || crypto.randomUUID()).slice(0, 100),
      productId: normalizeLine(event?.productId || "").slice(0, 100),
      productName: normalizeLine(event?.productName || "Producto").slice(0, 120),
      color: normalizeOptionLabel(event?.color || "").slice(0, 30),
      size: normalizeOptionLabel(event?.size || "").slice(0, 20),
      delta,
      previousStock: Math.min(999, Math.max(0, Math.floor(Number(event?.previousStock) || 0))),
      nextStock: Math.min(999, Math.max(0, Math.floor(Number(event?.nextStock) || 0))),
      reason: normalizeLine(event?.reason || (event?.source === "admin" ? "Ajuste manual" : "Venta física por Telegram")).slice(0, 120),
      source: event?.source === "admin" ? "admin" : "telegram",
      status: event?.status === "reverted" ? "reverted" : "active",
      createdAt: normalizeLine(event?.createdAt || "").slice(0, 40),
      revertedAt: normalizeLine(event?.revertedAt || "").slice(0, 40),
    };
  }).filter((event) => event.id && event.productName && event.createdAt);
}

export {
  sanitizeAdminCatalogPayload,
  sanitizeContactSettings,
  sanitizeManagedEntities,
  sanitizeOrderPatch,
  sanitizePhysicalStockEvents,
  sanitizeProducts,
  sanitizeStoreSettings,
};





