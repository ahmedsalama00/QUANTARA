// Suite workspaces inside a plant (v2.2). One plant has five workspaces; each one has its own objectives, decision
// models (engine catalogue ids), ready scenarios and starting points. Same engine underneath, different questions.
import type { Bi } from "@/lib/api/types";
import type { IconName } from "@/components/Icon";

export type SuiteModel = { id: string; name: Bi; question: Bi };
export type Suite = {
  id: string; icon: IconName; name: Bi; tagline: Bi;
  objectives: Bi[];                  // what this workspace optimises
  models: SuiteModel[];              // engine catalogue models shown in this workspace (run with editable example input)
  scenarios: Bi[];                   // what-if families typical for this workspace
  start: { href: string; label: Bi; icon: IconName }[]; // where to begin inside the plant
  core?: boolean;                    // uses the core plan (assistant / guided / review / runs)
};

export const SUITES: Suite[] = [
  { id: "manufacturing", icon: "factory", core: true, name: { en: "Manufacturing", ar: "التصنيع" },
    tagline: { en: "What to make, on which line, with which materials — this period.", ar: "ننتج إيه، على أنهي خط، بأنهي خامات — الفترة دي." },
    objectives: [{ en: "Maximize profit", ar: "تعظيم الربح" }, { en: "Minimize total cost", ar: "تقليل التكلفة الإجمالية" }, { en: "Maximize output", ar: "تعظيم الإنتاج" }, { en: "Meet all demand within budget", ar: "تلبية كل الطلب داخل الميزانية" }],
    models: [{ id: "production", name: { en: "Period plan (core)", ar: "خطة الفترة (الأساسية)" }, question: { en: "Make · buy · ship under every plant limit", ar: "ننتج · نشتري · نشحن داخل كل حدود المصنع" } },
      { id: "lot_sizing", name: { en: "Multi-period lot sizing", ar: "دفعات الإنتاج متعددة الفترات" }, question: { en: "How much per week with setups and inventory?", ar: "كام كل أسبوع مع التجهيز والمخزون؟" } },
      { id: "blending", name: { en: "Blending / recipe", ar: "الخلط / الوصفة" }, question: { en: "Cheapest mix that meets quality limits", ar: "أرخص خلطة تحقق حدود الجودة" } },
      { id: "cutting_stock", name: { en: "Cutting stock", ar: "تقطيع الخامات" }, question: { en: "Fewest bars / rolls for the order book", ar: "أقل عدد قضبان أو لفات لأوامر التشغيل" } },
      { id: "scheduling_rules", name: { en: "Job sequencing", ar: "ترتيب أوامر التشغيل" }, question: { en: "Which order minimises lateness?", ar: "أنهي ترتيب يقلل التأخير؟" } },
      { id: "johnson", name: { en: "Two-stage flow shop", ar: "خطان متتاليان" }, question: { en: "Order that minimises makespan", ar: "الترتيب اللي يقلل زمن الإنهاء" } },
      { id: "make_or_buy", name: { en: "Make or buy", ar: "تصنيع أم شراء" }, question: { en: "Which items to make vs purchase?", ar: "أنهي أصناف نصنعها وأنهي نشتريها؟" } }],
    scenarios: [{ en: "Machine down / extra shift / maintenance", ar: "توقف ماكينة / وردية إضافية / صيانة" }, { en: "Budget ladder", ar: "سلم الميزانية" }, { en: "Material inflation and supply shortage", ar: "غلاء الخامات ونقص التوريد" }, { en: "Demand and price shifts", ar: "تغير الطلب والأسعار" }],
    start: [{ href: "/assistant", label: { en: "Describe the plant", ar: "احكي عن المصنع" }, icon: "target" }, { href: "/guided", label: { en: "Guided setup", ar: "الإعداد الموجّه" }, icon: "compass" }, { href: "/scenarios/library", label: { en: "What-if library", ar: "مكتبة السيناريوهات" }, icon: "bulb" }] },
  { id: "supply-chain", icon: "box", name: { en: "Supply Chain", ar: "سلاسل الإمداد" },
    tagline: { en: "How much to buy, from whom, and how much to hold.", ar: "نشتري كام، من مين، ونحتفظ بكام." },
    objectives: [{ en: "Minimize purchasing + holding cost", ar: "تقليل تكلفة الشراء والتخزين" }, { en: "Hit a service level with the least stock", ar: "تحقيق مستوى الخدمة بأقل مخزون" }, { en: "Choose make vs buy per item", ar: "تحديد التصنيع أو الشراء لكل صنف" }],
    models: [{ id: "lot_sizing", name: { en: "Master plan (4–13 periods)", ar: "الخطة الرئيسية (4–13 فترة)" }, question: { en: "Production and inventory per period", ar: "الإنتاج والمخزون لكل فترة" } },
      { id: "eoq", name: { en: "Order quantity & reorder point", ar: "كمية الطلب ونقطة إعادة الطلب" }, question: { en: "How much and when to order?", ar: "نطلب كام وإمتى؟" } },
      { id: "safety_stock", name: { en: "Safety stock", ar: "مخزون الأمان" }, question: { en: "Buffer for a target service level", ar: "الاحتياطي لمستوى خدمة مستهدف" } },
      { id: "newsvendor", name: { en: "Single-period stocking", ar: "تخزين فترة واحدة" }, question: { en: "Stock level under uncertain demand", ar: "مستوى المخزون مع طلب غير مؤكد" } },
      { id: "abc", name: { en: "ABC classification", ar: "تصنيف ABC" }, question: { en: "Which SKUs deserve tight control?", ar: "أنهي أصناف تستاهل رقابة مشددة؟" } },
      { id: "make_or_buy", name: { en: "Make or buy", ar: "تصنيع أم شراء" }, question: { en: "Make vs purchase under capacity", ar: "تصنيع أم شراء داخل السعة" } },
      { id: "forecast", name: { en: "Demand forecast", ar: "توقع الطلب" }, question: { en: "Next periods from history", ar: "الفترات الجاية من التاريخ" } }],
    scenarios: [{ en: "Second supplier / supplier under-delivers", ar: "مورد تاني / تقصير المورد" }, { en: "Lead-time and demand variability", ar: "تذبذب زمن التوريد والطلب" }, { en: "Service level 90 → 99 %", ar: "مستوى الخدمة من 90 إلى 99%" }],
    start: [{ href: "/suites/supply-chain#models", label: { en: "Run a model", ar: "شغّل نموذج" }, icon: "wrench" }, { href: "/data/discover", label: { en: "Upload purchasing data", ar: "ارفع بيانات المشتريات" }, icon: "upload" }] },
  { id: "logistics", icon: "truck", name: { en: "Logistics & Distribution", ar: "اللوجستيات والتوزيع" },
    tagline: { en: "Where to ship from, where to open, how to load.", ar: "نشحن منين، نفتح فين، نحمّل إزاي." },
    objectives: [{ en: "Minimize transport cost", ar: "تقليل تكلفة النقل" }, { en: "Choose warehouses / plants to open", ar: "اختيار المخازن أو المصانع اللي تتفتح" }, { en: "Maximize network throughput", ar: "تعظيم تدفق الشبكة" }, { en: "Fewest containers / trucks", ar: "أقل عدد حاويات أو شاحنات" }],
    models: [{ id: "transportation", name: { en: "Transportation / transshipment", ar: "النقل والعبور" }, question: { en: "Source → destination flows at least cost", ar: "تدفقات من المصدر للوجهة بأقل تكلفة" } },
      { id: "facility_location", name: { en: "Facility location", ar: "اختيار المواقع" }, question: { en: "Which sites to open and who they serve", ar: "أنهي مواقع تتفتح وتخدم مين" } },
      { id: "min_cost_flow", name: { en: "Minimum-cost flow", ar: "أقل تكلفة تدفق" }, question: { en: "Cheapest way through the network", ar: "أرخص طريق عبر الشبكة" } },
      { id: "max_flow", name: { en: "Network bottleneck", ar: "عنق زجاجة الشبكة" }, question: { en: "Throughput limit and where it is", ar: "حد التدفق وفين مكانه" } },
      { id: "bin_packing", name: { en: "Container / truck packing", ar: "تعبئة الحاويات والشاحنات" }, question: { en: "Pack items into the fewest containers", ar: "تعبئة الأصناف في أقل حاويات" } },
      { id: "assignment", name: { en: "Assignment", ar: "التخصيص" }, question: { en: "Which vehicle / crew takes which job", ar: "أنهي مركبة أو طاقم ياخد أنهي مهمة" } }],
    scenarios: [{ en: "Transport capacity +50 % per region", ar: "سعة النقل +50% لكل منطقة" }, { en: "Fuel +25 %", ar: "الوقود +25%" }, { en: "Region lost / new depot", ar: "خسارة منطقة / مستودع جديد" }],
    start: [{ href: "/suites/logistics#models", label: { en: "Run a model", ar: "شغّل نموذج" }, icon: "wrench" }, { href: "/scenarios/instant", label: { en: "Instant what-if", ar: "What-if فوري" }, icon: "flask" }] },
  { id: "retail", icon: "cart", name: { en: "Retail", ar: "التجزئة" },
    tagline: { en: "What to stock, how much, and what it is worth.", ar: "نخزّن إيه، كام، وده يساوي إيه." },
    objectives: [{ en: "Maximize expected margin per SKU", ar: "تعظيم الهامش المتوقع لكل صنف" }, { en: "Best assortment under budget / shelf limits", ar: "أفضل تشكيلة داخل الميزانية وحدود الرفوف" }, { en: "Break-even and risk per launch", ar: "نقطة التعادل والمخاطر لكل إطلاق" }],
    models: [{ id: "newsvendor", name: { en: "Stocking under uncertainty", ar: "التخزين مع عدم التأكد" }, question: { en: "Order quantity for a season", ar: "كمية الطلب للموسم" } },
      { id: "knapsack", name: { en: "Assortment / project selection", ar: "اختيار التشكيلة" }, question: { en: "Best subset under one budget", ar: "أفضل مجموعة داخل ميزانية واحدة" } },
      { id: "forecast", name: { en: "Demand forecast", ar: "توقع الطلب" }, question: { en: "Next weeks from sales history", ar: "الأسابيع الجاية من تاريخ المبيعات" } },
      { id: "abc", name: { en: "ABC classification", ar: "تصنيف ABC" }, question: { en: "Which lines drive the value?", ar: "أنهي خطوط بتعمل القيمة؟" } },
      { id: "break_even", name: { en: "Break-even", ar: "نقطة التعادل" }, question: { en: "Volume to cover fixed cost", ar: "الحجم اللي يغطي التكلفة الثابتة" } },
      { id: "monte_carlo", name: { en: "Risk simulation", ar: "محاكاة المخاطر" }, question: { en: "P5 / P95 profit of a plan", ar: "ربح الخطة بين P5 وP95" } }],
    scenarios: [{ en: "Promotion −10 % price", ar: "عرض بخصم 10%" }, { en: "Demand ±20 %", ar: "الطلب ±20%" }, { en: "Budget −30 %", ar: "الميزانية −30%" }],
    start: [{ href: "/suites/retail#models", label: { en: "Run a model", ar: "شغّل نموذج" }, icon: "wrench" }, { href: "/data/discover", label: { en: "Upload sales data", ar: "ارفع بيانات المبيعات" }, icon: "upload" }] },
  { id: "transport", icon: "map", name: { en: "Transport & Delivery", ar: "النقل والتوصيل" },
    tagline: { en: "Which vehicle, which stops, which order, which shift.", ar: "أنهي مركبة، أنهي نقاط، بأي ترتيب، بأنهي وردية." },
    objectives: [{ en: "Minimize distance and vehicles", ar: "تقليل المسافة وعدد المركبات" }, { en: "Cover driver demand per period at least cost", ar: "تغطية احتياج السائقين لكل فترة بأقل تكلفة" }, { en: "Shortest routes between hubs", ar: "أقصر مسارات بين المحاور" }],
    models: [{ id: "vrp", name: { en: "Vehicle routing", ar: "مسارات المركبات" }, question: { en: "Routes per vehicle within capacity", ar: "مسار كل مركبة داخل السعة" } },
      { id: "tsp", name: { en: "Stop order", ar: "ترتيب النقاط" }, question: { en: "Visiting order for one route", ar: "ترتيب الزيارات لمسار واحد" } },
      { id: "shift_covering", name: { en: "Driver shifts", ar: "ورديات السائقين" }, question: { en: "Staff per shift to cover demand", ar: "عدد السائقين لكل وردية" } },
      { id: "shortest_path", name: { en: "Shortest path", ar: "أقصر طريق" }, question: { en: "Cheapest route between two hubs", ar: "أرخص طريق بين محورين" } },
      { id: "assignment", name: { en: "Driver ↔ route assignment", ar: "تخصيص السائقين للمسارات" }, question: { en: "Who drives which route", ar: "مين يسوق أنهي مسار" } }],
    scenarios: [{ en: "Vehicle capacity ±", ar: "سعة المركبة ±" }, { en: "Fuel +25 %", ar: "الوقود +25%" }, { en: "Driver demand peak", ar: "ذروة احتياج السائقين" }],
    start: [{ href: "/suites/transport#models", label: { en: "Run a model", ar: "شغّل نموذج" }, icon: "wrench" }] },
];

export const suiteById = (id: string) => SUITES.find(s => s.id === id);
