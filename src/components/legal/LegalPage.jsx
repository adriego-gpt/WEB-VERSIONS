import React, { useEffect, useRef } from "react";
import { ChevronLeft } from "lucide-react";
import { normalizeSafeUrl } from "../../utils/url.js";
import { normalizeWhatsAppInternationalNumber } from "../../utils/phone.js";

const tabs = [
  {
    id: "exchanges", path: "/legal/cambios", label: "Cambios", title: "Cambios de prenda", lead: "Qué prendas puedes cambiar, en cuánto tiempo y cómo pedirlo.",
    help: { title: "¿Quieres cambiar una prenda?", text: "Ten a mano tu código de pedido. Lo encuentras en Mis pedidos.", message: "Hola, quiero pedir un cambio de prenda. Mi código de pedido es: ", orders: true },
  },
  {
    id: "terms", path: "/legal/terminos", label: "Términos", title: "Términos de compra", lead: "Precios, pago, entrega y el tiempo que guardamos tus prendas.",
    help: { title: "¿Tienes una duda con tu compra?", text: "Ten a mano tu código de pedido. Lo encuentras en Mis pedidos.", message: "Hola, tengo una duda con mi compra. Mi código de pedido es: ", orders: true },
  },
  {
    id: "privacy", path: "/legal/privacidad", label: "Privacidad", title: "Privacidad", lead: "Qué datos usamos, para qué y cómo pedir que los corrijamos o eliminemos.",
    help: { title: "¿Quieres corregir o eliminar tus datos?", text: "Escríbenos qué dato es y qué necesitas que hagamos.", message: "Hola, tengo una solicitud sobre mis datos personales: " },
  },
  {
    id: "cookies", path: "/legal/cookies", label: "Cookies", title: "Cookies", lead: "Qué guarda la web en tu navegador y cómo controlarlo.",
    help: { title: "¿Te quedó una duda?", text: "Escríbenos y te explicamos qué se guarda en tu navegador.", message: "Hola, tengo una duda sobre las cookies de la tienda: " },
  },
];

function Section({ title, children }) {
  return <section className="legal-section"><h2>{title}</h2><div>{children}</div></section>;
}

export function LegalPage({ tab = "exchanges", onTabChange, onBack, onOpenOrders, brandName = "Adriego Store", contactSettings = {} }) {
  const pageRef = useRef(null);
  const titleRef = useRef(null);
  const currentDocument = tabs.find((item) => item.id === tab) || tabs[0];
  const currentTab = currentDocument.id;
  // Announce the new page to screen readers; the scroll position is set by the app.
  useEffect(() => { titleRef.current?.focus({ preventScroll: true }); }, [currentTab]);
  // The index stays below the store header, whose height depends on the width and the session.
  useEffect(() => {
    const header = document.querySelector(".topbar");
    if (!header || typeof ResizeObserver === "undefined") return undefined;
    const update = () => pageRef.current?.style.setProperty("--legal-top", `${header.offsetHeight}px`);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(header);
    return () => observer.disconnect();
  }, []);
  const { help } = currentDocument;
  const phone = normalizeWhatsAppInternationalNumber(contactSettings.whatsappNumber || contactSettings.phone || "");
  const whatsapp = phone ? `https://wa.me/${phone}` : normalizeSafeUrl(contactSettings.whatsappLink);
  const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactSettings.email || "") ? contactSettings.email : "";
  const legalAddress = contactSettings.legalAddress || contactSettings.address;
  const helpWhatsapp = phone ? `${whatsapp}?text=${encodeURIComponent(help.message)}` : whatsapp;
  return (
    <main id="legal-content" className="legal-page container" ref={pageRef}>
      <div className="legal-side">
      <button type="button" className="legal-back" onClick={onBack}><ChevronLeft size={17} aria-hidden="true" />Volver</button>
      <nav className="legal-nav" aria-label="Políticas de la tienda">
        {tabs.map(({ id, path, label }) => (
          <a key={id} href={path} aria-current={currentTab === id ? "page" : undefined} onClick={(event) => {
            if (event.ctrlKey || event.metaKey || event.shiftKey) return;
            event.preventDefault();
            onTabChange?.(id);
          }}>{label}</a>
        ))}
      </nav>
      </div>
      <article className="legal-document">
        <h1 ref={titleRef} tabIndex={-1}>{currentDocument.title}</h1>
        <p className="legal-lead">{currentDocument.lead}</p>
        <p className="legal-updated">Actualizado el 22 de diciembre de 2026</p>
        {currentTab === "exchanges" && <>
          <div className="legal-compare">
            <div><span>Precio regular</span><strong>7 días para cambiarla</strong><p>Aceptamos cambios directos de talla o prenda en todo lo que no esté en Ofertas.</p></div>
            <div><span>Ofertas, remates y prendas únicas</span><strong>Venta final</strong><p>Las prendas publicadas en Ofertas, los remates y las piezas únicas no aplican para cambios comerciales ni devoluciones voluntarias.</p></div>
          </div>
          <p className="legal-statement">En {brandName} no ofrecemos devoluciones voluntarias ni reembolsos comerciales de dinero, ni emitimos saldo a favor. Se mantienen las excepciones legales indicadas al final. Revisa la talla, las medidas, el color y la descripción antes de comprar.</p>
          <Section title="1. Condiciones para solicitar un cambio"><ul className="legal-list">
            <li><strong>Plazo comercial</strong><span>Tienes hasta <strong>7 días calendario</strong> desde la recepción o retiro para solicitar el cambio de una prenda a precio regular. Este plazo no reduce los plazos ni derechos exigidos por ley.</span></li>
            <li><strong>Estado de la prenda</strong><span>Debe estar completamente nueva, sin uso, sin lavar y sin alteraciones.</span></li>
            <li><strong>Etiquetas y empaque</strong><span>Conserva las etiquetas originales intactas, los códigos y el empaque original.</span></li>
            <li><strong>Inspección previa</strong><span>Para cambios por preferencia, revisaremos que no existan olores, manchas ni signos de uso. Estas condiciones no excluyen soluciones por defectos o errores del pedido.</span></li>
          </ul></Section>
          <Section title="2. Modalidad del cambio"><p>El cambio comercial aplica únicamente para productos a precio regular y se realiza por:</p><ul className="legal-list">
            <li><strong>Cambio de talla</strong><span>Del mismo modelo adquirido, sujeto a disponibilidad de inventario.</span></li>
            <li><strong>Cambio por otra prenda</strong><span>De igual valor. Si eliges una prenda de mayor precio, cancelas la diferencia. Si es de menor valor, puedes completar con otro artículo; en cambios comerciales no reembolsamos excedentes ni emitimos saldo a favor.</span></li>
          </ul></Section>
          <Section title="3. Gastos de transporte y envío"><p>Los costos de transporte derivados de cambios comerciales de talla o modelo son asumidos por el comprador y se informan previamente. Si el cambio corresponde a un error de despacho o defecto atribuible a la tienda, asumiremos los gastos necesarios de la solución que corresponda.</p></Section>
          <Section title="4. Solicitudes y excepciones legales"><p>Contáctanos con el código de pedido, la prenda y el motivo. Si existe un defecto o recibiste un artículo diferente, adjunta fotografías para ayudarnos a revisarlo.</p><p>Esta política comercial y la condición de venta final no limitan los cambios o devoluciones exigidos por ley ni las soluciones por defectos o errores del pedido. Conforme al artículo 45 de la Ley Orgánica de Defensa del Consumidor de Ecuador, se mantiene el derecho de devolución o cambio dentro del término de quince (15) días posteriores a la recepción, cuando lo permitan la naturaleza de la prenda y su estado. Si legalmente corresponde un reembolso, coordinaremos el medio y plazo; no lo sustituiremos obligatoriamente por otra prenda o saldo de tienda.</p></Section>
        </>}
        {currentTab === "privacy" && <>
          <Section title="Responsable y contacto"><p>{contactSettings.legalBusinessName || brandName} administra los datos de las compras en {brandName}. Utiliza estos canales para consultas y solicitudes sobre tus datos.</p><ul className="legal-list">
            {legalAddress && <li><strong>Domicilio de contacto</strong><span>{legalAddress}</span></li>}
            {contactSettings.phone && <li><strong>Teléfono</strong><span>{contactSettings.phone}</span></li>}
            {email && <li><strong>Correo</strong><span><a href={`mailto:${email}`}>{email}</a></span></li>}
          </ul></Section>
          <Section title="Información y finalidades"><ul className="legal-list">
            <li><strong>Qué recibimos</strong><span>Recibimos directamente tus datos de cuenta y de pedidos: nombre, correo cuando corresponda, teléfono, prendas y datos de entrega. La identificación se solicita para el envío; al pagar por transferencia conservamos el comprobante para validar el pago. Evita incluir información ajena a tu compra en notas o imágenes.</span></li>
            <li><strong>Para qué lo usamos</strong><span>Tratamos datos para gestionar compras, entregar productos, atender consultas y recuperar el acceso. Los servidores pueden registrar IP, errores y datos técnicos para seguridad.</span></li>
            <li><strong>Base legal</strong><span>La compra se gestiona sobre una base contractual; otras finalidades deben contar con una base legal aplicable y se informarán previamente. Sin los datos obligatorios no podremos completar la compra; datos incorrectos pueden impedir la entrega.</span></li>
          </ul></Section>
          <Section title="Proveedores y comunicaciones"><p>No vendemos tus datos personales.</p><ul className="legal-list">
            <li><strong>Operación de la tienda</strong><span>Los servicios de alojamiento, base de datos e imágenes procesan información para operar la tienda. El personal autorizado recibe avisos de pedidos por Telegram y, si se habilita, el servicio de automatización configurado.</span></li>
            <li><strong>Entrega y avisos</strong><span>El courier recibe los datos necesarios de entrega; la recuperación de contraseña puede utilizar un proveedor de correo. Estos proveedores pueden comunicar estados de pago o entrega.</span></li>
            <li><strong>Medición de visitas</strong><span>Cuando está configurado, Umami mide visitas, navegación y eventos comerciales agregados. Enviamos las rutas sin parámetros ni fragmentos y excluimos nombres, correo, teléfono, dirección, comprobantes, texto de búsqueda y códigos de pedido.</span></li>
            <li><strong>Servicios externos</strong><span>WhatsApp, Google Maps, Umami y los enlaces de pago tienen sus propias políticas. Las imágenes externas reciben datos técnicos al cargar. Algunos proveedores pueden procesar datos fuera de Ecuador y deben aplicarse las garantías exigibles.</span></li>
          </ul></Section>
          <Section title="Conservación y seguridad"><ul className="legal-list">
            <li><strong>Cuenta</strong><span>Los datos de cuenta se conservan durante su uso y hasta resolver una solicitud de eliminación, salvo obligaciones legales. Cerrar sesión o borrar el navegador no elimina registros del servidor; las copias en servicios externos tienen sus propios procesos de eliminación.</span></li>
            <li><strong>Pedidos y comprobantes</strong><span>Los pedidos y comprobantes se conservan durante su gestión, reclamos y periodos exigidos por obligaciones aplicables. Puedes solicitar el plazo de tu caso o la eliminación cuando proceda.</span></li>
            <li><strong>Contraseñas y pagos</strong><span>Las contraseñas se guardan mediante un resumen criptográfico con sal y las sesiones usan cookies protegidas. No pedimos datos de tarjeta dentro de la tienda. Los comprobantes pueden contener datos bancarios: adjunta solo lo necesario.</span></li>
          </ul></Section>
          <Section title="Tus derechos"><ul className="legal-list">
            <li><strong>Qué puedes pedir</strong><span>Puedes solicitar acceso, rectificación, actualización, eliminación, oposición, limitación y portabilidad cuando correspondan, y revocar un consentimiento sin afectar tratamientos anteriores lícitos.</span></li>
            <li><strong>Cómo pedirlo</strong><span>Escribe indicando tu solicitud; verificaremos tu identidad de forma proporcional.</span></li>
            <li><strong>Reclamos</strong><span>Puedes reclamar ante la <a href="https://spdp.gob.ec/" target="_blank" rel="noopener noreferrer">Superintendencia de Protección de Datos Personales</a>. No realizamos decisiones con efectos legales basadas únicamente en perfiles automatizados.</span></li>
          </ul></Section>
        </>}
        {currentTab === "terms" && <>
          <Section title="1. Aceptación de los términos"><p>Al realizar un pedido en <strong>{brandName}</strong>, el usuario declara haber leído y aceptado los presentes términos y condiciones de compra. Puedes comprar con o sin cuenta; conserva el código de tu pedido para consultarlo en “Mis pedidos”. Estas condiciones no implican renunciar a los derechos reconocidos por la normativa ecuatoriana.</p></Section>
          <Section title="2. Precios y disponibilidad"><p>Todos los precios de la tienda están expresados en dólares estadounidenses (USD) y muestran las ofertas vigentes. Antes de confirmar verás el descuento, el envío y cualquier comisión aplicable. La disponibilidad está sujeta a las existencias de cada talla y color.</p></Section>
          <Section title="3. Procesamiento y despacho de pedidos"><p>Los pedidos se preparan y despachan una vez confirmado el pago. Las transferencias se validan mediante comprobante y los pagos con tarjeta se coordinan mediante un enlace externo. No ingreses ni envíes números de tarjeta, claves bancarias o códigos de seguridad por esta web o por chat.</p><p>Los tiempos de entrega son estimaciones coordinadas con empresas de courier nacionales. Si eliges retiro, acude al punto indicado cuando tu pedido esté listo. Te comunicaremos las incidencias relevantes.</p></Section>
          <Section title="4. Reserva de stock"><p>Al confirmar los datos de entrega, las prendas se reservan durante <strong>5 minutos</strong> antes de mostrar las opciones de pago. Recargar la página no reinicia ese plazo. Envía el pedido y, si pagas por transferencia, su comprobante antes de que termine el tiempo; al vencer, el stock vuelve a estar disponible y debes comprobarlo nuevamente antes de pagar.</p><p>Una vez registrado, el pedido queda pendiente de revisión: no equivale a un pago confirmado. Si la reserva vence y ya transferiste, no vuelvas a pagar; conserva el comprobante y contacta a la tienda para resolverlo.</p></Section>
          <Section title="5. Atención y mantenimiento"><p>Durante el mantenimiento se suspenden nuevos pedidos, pero puedes consultar los ya registrados y utilizar nuestros canales de atención. Para cambios o reclamos, indica tu código de pedido. Las actualizaciones de estas condiciones no modifican retroactivamente las condiciones acordadas de una compra.</p></Section>
        </>}
        {currentTab === "cookies" && <>
          <Section title="Cookies necesarias"><p>Las cookies mantienen el acceso y protegen las solicitudes. Utilizamos cookies técnicas para cuentas, compras y pedidos; las sesiones están firmadas y no contienen tu contraseña.</p><dl className="legal-cookie-list"><dt>Sesión de cliente</dt><dd>Mantiene el acceso a tu cuenta. Duración configurada: 72 horas por defecto.</dd><dt>Pedidos sin cuenta</dt><dd>Permite consultarlos desde el mismo navegador durante 30 días desde su creación o renovación. Borrarla puede hacerte perder ese acceso y necesitar asistencia.</dd><dt>Seguridad de formularios</dt><dd>Protege solicitudes contra falsificaciones. Dura 12 horas y puede renovarse al usar la web.</dd><dt>Sesión de administrador</dt><dd>Solo para el panel. Dura 6 horas por defecto y puede renovarse durante su uso.</dd></dl></Section>
          <Section title="Almacenamiento del navegador"><p>Usamos almacenamiento local para carrito, favoritos, prendas vistas y confirmaciones pendientes de WhatsApp; estos datos permanecen hasta que los elimines o borres los datos del sitio. Guardamos temporalmente datos públicos durante la sesión para agilizar la carga y un identificador de reserva de stock, sin datos de pago, que vence a los 5 minutos. Los borradores administrativos se guardan al usar el panel.</p></Section>
          <Section title="Servicios externos y medición"><p>Cuando se configura el identificador de Umami, usamos este servicio para contar páginas vistas, rendimiento y eventos comerciales agregados. Umami no utiliza cookies de analítica en esta integración; excluimos parámetros de búsqueda y fragmentos de las URL, respetamos la preferencia “Do Not Track” del navegador y no identificamos sesiones con datos de clientes. Si el identificador no está configurado, el tracker no se carga.</p><p>El mapa de la página principal se carga automáticamente al acercarte a su sección, sin pulsar un botón. En el carrito y los pedidos, el mapa integrado se carga solo cuando eliges verlo. Google puede utilizar cookies y tratar datos técnicos conforme a su <a href="https://policies.google.com/privacy?hl=es" target="_blank" rel="noopener noreferrer">política de privacidad</a>. Al abrir WhatsApp, Umami o un enlace de pago también intervienen sus proveedores.</p></Section>
          <Section title="Cómo gestionarlas"><p>Consulta, bloquea o elimina cookies y almacenamiento en los ajustes de privacidad del navegador. Bloquear cookies necesarias puede impedir iniciar sesión, comprar o consultar pedidos sin cuenta. Borrar datos locales no elimina la cuenta ni los pedidos del servidor; solicita esa eliminación mediante nuestros canales.</p></Section>
        </>}
        <section className="legal-help" aria-labelledby="legal-help-title">
          <h2 id="legal-help-title">{help.title}</h2>
          <p>{help.text}</p>
          <div className="legal-help-actions">
            {helpWhatsapp && <a className="btn btn-primary" href={helpWhatsapp} target="_blank" rel="noopener noreferrer">Escribir por WhatsApp</a>}
            {help.orders && onOpenOrders && <button type="button" className="btn btn-outline" onClick={onOpenOrders}>Mis pedidos</button>}
          </div>
          {email && <p className="legal-help-mail">También por correo: <a href={`mailto:${email}`}>{email}</a></p>}
        </section>
      </article>
    </main>
  );
}
export default LegalPage;
