// Public-site content (bilingual). Single source so the landing page, pricing page and the in-app plan badge agree.
import type { Bi } from "@/lib/api/types";

export const BRAND = "QUANTARA";
export const TAGLINE: Bi = { en: "Decision intelligence for operations — proven-optimal plans from the data you already have.", ar: "ذكاء قرار للعمليات — خطط مثلى ومثبتة من البيانات اللي عندك فعلاً." };

export const SUITES: { id: string; name: Bi; blurb: Bi; decisions: Bi[]; engines: string[] }[] = [
  { id: "manufacturing", name: { en: "Manufacturing", ar: "التصنيع" },
    blurb: { en: "Weekly production, procurement and distribution plan for any plant: what to make on which line, what to buy, where to ship — within capacity, materials, shared resources and cash.", ar: "خطة الأسبوع لأي مصنع: ننتج إيه على أنهي خط، نشتري إيه، نشحن فين — داخل السعة والخامات والموارد المشتركة والكاش." },
    decisions: [{ en: "Maximize profit / minimize cost / maximize output / meet all demand within budget", ar: "تعظيم الربح / تقليل التكلفة / تعظيم الإنتاج / تغطية الطلب داخل الميزانية" }, { en: "Machine-down and extra-shift what-ifs", ar: "سيناريوهات توقف ماكينة أو وردية إضافية" }, { en: "Industry workspaces: steel & iron, perfume & cosmetics, custom", ar: "مساحات عمل جاهزة: حديد وصلب، عطور ومستحضرات، ومخصص" }],
    engines: ["MILP production–procurement–distribution", "Shared-resource constraints", "Infeasibility diagnosis", "Shadow-price sensitivity"] },
  { id: "supply-chain", name: { en: "Supply Chain", ar: "سلاسل الإمداد" },
    blurb: { en: "Procurement and inventory decisions across suppliers and warehouses: how much to buy, from whom, and how much to hold.", ar: "قرارات الشراء والمخزون عبر الموردين والمخازن: نشتري كام، من مين، ونحتفظ بكام." },
    decisions: [{ en: "Supplier selection with limits, MOQs and discounts", ar: "اختيار الموردين مع الحدود والحد الأدنى والخصومات" }, { en: "Safety stock and service-level targets", ar: "مخزون الأمان ومستوى الخدمة" }, { en: "Multi-period master plan (4–13 weeks)", ar: "خطة رئيسية متعددة الفترات (4–13 أسبوع)" }],
    engines: ["Multi-period MILP", "Capacitated lot sizing", "Inventory policy optimization"] },
  { id: "logistics", name: { en: "Logistics & Distribution", ar: "اللوجستيات والتوزيع" },
    blurb: { en: "Allocate products to regions and trucks at the lowest cost while respecting transport capacity and delivery commitments.", ar: "توزيع المنتجات على المناطق والشاحنات بأقل تكلفة مع احترام سعة النقل والتزامات التسليم." },
    decisions: [{ en: "Region allocation and shipment quantities", ar: "توزيع المناطق وكميات الشحن" }, { en: "Fleet and route planning", ar: "تخطيط الأسطول والمسارات" }, { en: "Depot and cross-dock loading", ar: "تحميل المستودعات ونقاط العبور" }],
    engines: ["Network flow", "Vehicle routing", "Transport capacity constraints"] },
  { id: "retail", name: { en: "Retail", ar: "التجزئة" },
    blurb: { en: "Assortment, replenishment and promotion decisions for stores and e-commerce, driven by demand forecasts.", ar: "قرارات التشكيلة والتجديد والعروض للفروع والتجارة الإلكترونية، مبنية على توقعات الطلب." },
    decisions: [{ en: "Store replenishment under budget and shelf limits", ar: "تجديد الفروع داخل الميزانية وحدود الرفوف" }, { en: "Product-mix and pricing what-ifs", ar: "سيناريوهات المزيج والتسعير" }],
    engines: ["Demand forecasting", "Replenishment MILP", "Pricing & mix optimization"] },
  { id: "transport", name: { en: "Transport & Delivery", ar: "النقل والتوصيل" },
    blurb: { en: "Daily dispatch for delivery fleets and 3PLs: which vehicle, which stops, which order — with time windows and driver shifts.", ar: "جدولة يومية لأساطيل التوصيل وشركات 3PL: أنهي مركبة، أنهي نقاط، بأي ترتيب — مع نوافذ الوقت وورديات السائقين." },
    decisions: [{ en: "Routes with time windows and capacities", ar: "مسارات بنوافذ وقت وسعات" }, { en: "Driver and shift planning", ar: "تخطيط السائقين والورديات" }],
    engines: ["Vehicle routing with time windows", "Shift covering"] },
];

export const STEPS: { title: Bi; text: Bi }[] = [
  { title: { en: "Connect or upload", ar: "اربط أو ارفع" }, text: { en: "Start from your Excel/CSV, a scheduled export, our inbound API, or a native ERP connector (Odoo, SAP Business One, Dynamics 365, generic OData).", ar: "ابدأ من ملف Excel/CSV، أو تصدير مجدول، أو الـ API الوارد بتاعنا، أو موصّل ERP أصلي (Odoo، SAP Business One، Dynamics 365، OData عام)." } },
  { title: { en: "Validate and confirm", ar: "راجع وأكّد" }, text: { en: "Every row is validated; every value the model will use is shown with its source. Nothing is assumed for you.", ar: "كل صف بيتراجع؛ كل قيمة هتدخل الموديل معروضة بمصدرها. مفيش حاجة بتتفترض عنك." } },
  { title: { en: "Solve to proven optimality", ar: "حل مثبت الأمثلية" }, text: { en: "The QUANTARA engine solves the mixed-integer model in milliseconds and an independent validator re-checks every constraint.", ar: "محرك QUANTARA بيحل النموذج في أجزاء من الثانية، ومدقّق مستقل بيعيد فحص كل قيد." } },
  { title: { en: "Understand and act", ar: "افهم واتصرّف" }, text: { en: "The assistant explains the plan in your language — what limits it, where the money goes, what to change — and runs dozens of what-if scenarios on request. Plans can be pushed back to the ERP.", ar: "المساعد بيشرح الخطة بلغتك — إيه اللي بيحدّها، الفلوس بتروح فين، تغيّر إيه — وبيشغّل عشرات السيناريوهات. والخطة ممكن ترجع للـ ERP." } },
];

export const INTEGRATIONS: { name: string; kind: string; note: Bi }[] = [
  { name: "Excel / CSV", kind: "file", note: { en: "Upload or scheduled drop folder", ar: "رفع أو فولدر تصدير مجدول" } },
  { name: "Odoo", kind: "erp", note: { en: "JSON-RPC, read + write-back", ar: "JSON-RPC، قراءة وكتابة" } },
  { name: "SAP Business One", kind: "erp", note: { en: "Service Layer, read + write-back", ar: "Service Layer، قراءة وكتابة" } },
  { name: "Microsoft Dynamics 365", kind: "erp", note: { en: "Business Central API v2.0", ar: "Business Central API v2.0" } },
  { name: "Oracle NetSuite · Sage · Epicor", kind: "odata", note: { en: "Generic OData / REST mapping", ar: "ربط OData / REST عام" } },
  { name: "Salesforce · HubSpot · any CRM", kind: "api", note: { en: "Inbound REST API with API keys", ar: "API وارد بمفاتيح" } },
  { name: "Nango · Make · n8n · Zapier", kind: "ipaas", note: { en: "iPaaS push to the inbound API", ar: "منصات الربط تدفع للـ API الوارد" } },
];

export const PLANS: { id: string; name: string; price: Bi; unit: Bi; for: Bi; features: Bi[]; cta: Bi; highlight?: boolean }[] = [
  { id: "starter", name: "Starter", price: { en: "$119", ar: "119 دولار" }, unit: { en: "per plant / month", ar: "لكل مصنع / شهر" }, for: { en: "Startups and single-line factories", ar: "الشركات الناشئة والمصانع ذات الخط الواحد" },
    features: [{ en: "1 plant · up to 3 lines · 1 user", ar: "مصنع واحد · حتى 3 خطوط · مستخدم واحد" }, { en: "All five workspaces, 4 core decision types", ar: "مساحات العمل الخمس، 4 أنواع قرار أساسية" }, { en: "Excel / CSV import with data discovery", ar: "استيراد Excel / CSV مع اكتشاف البيانات" }, { en: "AI assistant + explanation of every run", ar: "المساعد الذكي + شرح كل تشغيل" }, { en: "Email support", ar: "دعم بالبريد" }], cta: { en: "Start free", ar: "ابدأ مجاناً" } },
  { id: "growth", name: "Growth", price: { en: "$390", ar: "390 دولار" }, unit: { en: "per plant / month", ar: "لكل مصنع / شهر" }, for: { en: "Growing plants with a planner", ar: "المصانع النامية اللي عندها مخطط" }, highlight: true,
    features: [{ en: "Unlimited lines · 5 users", ar: "خطوط غير محدودة · 5 مستخدمين" }, { en: "32 decision models + 50-scenario what-if library", ar: "32 نموذج قرار + مكتبة 50 سيناريو" }, { en: "Inbound API + drop-folder connectors", ar: "API وارد + موصّلات فولدر التصدير" }, { en: "Generic OData / REST connector", ar: "موصّل OData / REST عام" }, { en: "Chat support", ar: "دعم بالشات" }], cta: { en: "Start 14-day trial", ar: "ابدأ تجربة 14 يوم" } },
  { id: "enterprise", name: "Enterprise", price: { en: "$1,600", ar: "1,600 دولار" }, unit: { en: "per plant / month · or on-premise licence", ar: "لكل مصنع / شهر · أو رخصة داخل مركز بياناتك" }, for: { en: "Multi-plant groups and data-residency customers", ar: "المجموعات متعددة المصانع والعملاء اللي محتاجين البيانات محلياً" },
    features: [{ en: "Everything in Growth, unlimited users", ar: "كل ما في Growth، مستخدمين غير محدودين" }, { en: "Native ERP connectors (Odoo, SAP B1, Dynamics 365) with plan write-back", ar: "موصّلات ERP أصلية (Odoo، SAP B1، Dynamics 365) مع إرجاع الخطة" }, { en: "Cloud or on-premise from the same images", ar: "سحابة أو داخل مركز بياناتك من نفس النسخة" }, { en: "Dedicated engineer, SLA, quarterly model review", ar: "مهندس مخصص، SLA، مراجعة ربع سنوية للنموذج" }, { en: "About 20 % below the enterprise alternative, all-in", ar: "أقل بحوالي 20% من البديل المؤسسي، شامل كل شيء" }], cta: { en: "Talk to us", ar: "كلمنا" } },
];

// Price anchor: the enterprise alternative in this market quotes a minimum project of about USD 25,000 per year plus
// implementation (Clutch profile, Dec 2026). Enterprise at $1,600 x 12 = $19,200, about 23 % below it, with no implementation fee.
export const PRICE_ANCHOR: Bi = { en: "Enterprise is priced about 20 % below the enterprise alternative (minimum project ≈ USD 25,000 / year plus implementation) — with no implementation fee and a plan from your own Excel on day one.", ar: "Enterprise أقل بحوالي 20% من البديل المؤسسي (حد أدنى للمشروع ≈ 25,000 دولار سنوياً + تنفيذ) — بدون رسوم تنفيذ وبخطة من ملف الإكسل بتاعك من أول يوم." };

export const SECURITY: Bi[] = [
  { en: "Deterministic engine: the AI never invents numbers and never decides — it extracts and explains", ar: "محرك حتمي: الذكاء الاصطناعي ما بيخترعش أرقام وما بيقررش — بيستخرج ويشرح" },
  { en: "Cloud (managed) or on-premise from the same images; your data can stay in your data centre", ar: "سحابة مُدارة أو on-premise من نفس النسخة؛ بياناتك ممكن تفضل في مركز بياناتك" },
  { en: "API keys per connector, token auth, audit log of every sync and plan push", ar: "مفاتيح API لكل موصّل، مصادقة بالرمز، سجل تدقيق لكل مزامنة وإرسال خطة" },
  { en: "Row-level validation: nothing is half-saved; one bad row rejects the table", ar: "تحقق على مستوى الصف: مفيش حاجة بتتحفظ نص نص؛ صف غلط بيرفض الجدول" },
  { en: "Runtime settings (AI key, plan, organisation) are stored server-side and editable from the Settings page", ar: "الإعدادات (مفتاح الذكاء الاصطناعي، الخطة، المؤسسة) محفوظة على الخادم وقابلة للتعديل من صفحة الإعدادات" },
];
