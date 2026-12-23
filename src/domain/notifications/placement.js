const MAX_WIDTH = 400;
const NOTICE_HEIGHT = 52;

/**
 * Finds the free space for a notice, so it never sits on a face, a field or a
 * button. All measures are viewport pixels (DOMRect-like objects).
 * - `bar`: header of the open sheet or admin panel, with its `barTitle` and
 *   `barEnd` (close button or actions at the right).
 * - `photo`: product or cover photo on screen; `photoOffset` clears its page dots.
 * - `header`: store header; `content`: its inner container.
 */
export function getNotificationPlacement({ width, height, bar, barTitle, barEnd, photo, photoOffset = 16, header, content }) {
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

  if (photo && photo.bottom - photoOffset - NOTICE_HEIGHT > top + 90) {
    // Lower part of the photo, where the garment ends: faces and options stay clear.
    // The minimum keeps it above the bottom bar of the phone.
    return {
      bottom: Math.round(Math.max(phone ? 90 : margin, height - photo.bottom + photoOffset)),
      left: Math.round(photo.left + margin),
      width: Math.round(Math.min(MAX_WIDTH, photo.width - margin * 2)),
      align: phone ? "center" : "start",
    };
  }

  if (phone) return { top, left: margin, width: width - margin * 2, align: "center" };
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
  return getNotificationPlacement({
    ...base,
    photo: productPhoto || find(".hero-img-wrap"),
    photoOffset: productPhoto ? 56 : 16,
  });
}
