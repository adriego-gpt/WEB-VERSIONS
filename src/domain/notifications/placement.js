const MAX_WIDTH = 400;
const NOTICE_HEIGHT = 52;

/**
 * Finds the free space for a notice, so it never sits on a face, a field or a
 * button. All measures are viewport pixels (DOMRect-like objects).
 * - `bar`: header of the open sheet or admin panel, with its `barTitle` and
 *   `barEnd` (close button or actions at the right).
 * - `buy`: quantity and add button of the product page; `note`: the delivery
 *   lines under it; `column`: the scrolling column that holds both.
 * - `photo`: product or cover photo on screen; `photoOffset` clears its page dots.
 * - `header`: store header; `content`: its inner container; `nav`: bottom bar of the phone.
 */
export function getNotificationPlacement({ width, height, bar, barTitle, barEnd, buy, note, column, photo, photoOffset = 16, header, content, nav }) {
  const phone = width <= 760;
  const margin = phone ? 12 : 16;
  const top = Math.round(Math.max(0, header?.bottom || 0) + (phone ? 8 : 12));

  if (bar && barEnd && barEnd.bottom > 0 && barEnd.top < height / 2) {
    // Inside the bar, before its button. Without room it covers only the title.
    const right = barEnd.left - 10;
    const free = barTitle ? right - barTitle.right - margin : 0;
    const overTitle = phone || free < 240;
    const left = overTitle ? bar.left + margin : right - free;
    return {
      top: Math.max(8, Math.round((barEnd.top + barEnd.bottom - NOTICE_HEIGHT) / 2)),
      right: Math.round(width - right),
      width: Math.round(Math.min(MAX_WIDTH, right - left)),
      align: overTitle ? "stretch" : "end",
    };
  }

  if (phone) {
    const below = buy ? buy.bottom + 10 : 0;
    if (buy && buy.top >= top && below + NOTICE_HEIGHT + margin <= height) {
      // The answer appears right under the button that was pressed.
      const area = note || buy;
      return {
        top: Math.round(below),
        left: Math.round(area.left) - 4,
        width: Math.round(area.width) + 8,
        minHeight: Math.max(NOTICE_HEIGHT, Math.round((note?.bottom || 0) - below)),
        align: "inline",
      };
    }
    // Otherwise at the foot of the screen, next to the thumb and far from the
    // faces; above the bottom bar, or above the button when that is what is there.
    const floor = nav?.top ?? (buy && buy.top >= top && buy.top < height ? buy.top : 0);
    return {
      bottom: floor ? Math.round(height - floor) + 8 : "max(16px, env(safe-area-inset-bottom))",
      left: nav ? Math.round(nav.left) : margin,
      width: nav ? Math.round(nav.width) : width - margin * 2,
      align: "foot",
    };
  }

  if (buy && column && photo && buy.left >= photo.right) {
    // Two columns: the answer appears right under the button that was pressed,
    // taking the place of the delivery lines for a moment.
    const below = buy.bottom + 10;
    const visible = buy.top >= column.top && buy.bottom <= column.bottom;
    if (visible && below + NOTICE_HEIGHT <= Math.min(height, column.bottom)) {
      return {
        top: Math.round(below),
        // 4px more on each side, so no letter of those lines shows at the edge.
        left: Math.round(buy.left) - 4,
        width: Math.round(buy.width) + 8,
        minHeight: Math.max(NOTICE_HEIGHT, Math.round((note?.bottom || 0) - below)),
        align: "inline",
      };
    }
  }

  if (photo && photo.bottom - photoOffset - NOTICE_HEIGHT > top + 90) {
    // Lower part of the photo, where the garment ends: faces and options stay clear.
    return {
      bottom: Math.round(Math.max(margin, height - photo.bottom + photoOffset)),
      left: Math.round(photo.left + margin),
      width: Math.round(Math.min(MAX_WIDTH, photo.width - margin * 2)),
      align: "start",
    };
  }

  return {
    top,
    right: Math.round(Math.max(margin, width - (content?.right || width - margin))),
    width: MAX_WIDTH,
    align: "end",
  };
}

const rect = (element) => (element?.getClientRects().length ? element.getBoundingClientRect() : null);
const findSheet = () => [...document.querySelectorAll(".sheet, .orders-page")].filter(rect).at(-1);

/** Names the screen on top, to move the notice only when that screen changes. */
export function getNotificationScreen() {
  const sheet = findSheet();
  if (sheet) return sheet.className;
  if (document.querySelector(".admin-workspace-root")) return "admin";
  return document.querySelector(".modal-left") ? "product" : "store";
}

export function measureNotificationPlacement() {
  const find = (selector, root = document) => rect(root.querySelector(selector));
  const width = document.documentElement.clientWidth;
  const base = {
    width,
    height: window.innerHeight,
    header: find(".topbar"),
    content: find(".topbar .nav"),
  };

  const sheet = findSheet();
  if (sheet) {
    return getNotificationPlacement({
      ...base,
      bar: rect(sheet),
      barTitle: find("h2, h3", sheet),
      barEnd: find('[aria-label^="Cerrar"]', sheet),
    });
  }

  const admin = document.querySelector(".admin-workspace-root");
  if (admin) {
    const menu = find(".admin-nav-toggle", admin);
    return getNotificationPlacement({
      ...base,
      bar: menu ? find(".admin-sidebar-nav", admin) : find(".admin-workspace-topbar", admin),
      barTitle: menu ? null : find(".admin-workspace-topbar > div", admin),
      barEnd: menu || find(".admin-topbar-actions", admin),
    });
  }

  const productPhoto = find(".modal-left");
  // With the photo enlarged, the button is behind it.
  const buy = document.querySelector(".image-preview-backdrop") ? null : find(".modal-right .product-modal-actions");
  return getNotificationPlacement({
    ...base,
    buy,
    note: find(".modal-right .purchase-note"),
    column: find(".modal-right"),
    photo: productPhoto || find(".hero-img-wrap"),
    photoOffset: productPhoto ? 56 : 16,
    // The product page covers the bottom bar.
    nav: productPhoto ? null : find(".mobile-bottom-nav"),
  });
}
